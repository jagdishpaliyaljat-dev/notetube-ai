/**
 * Generation pipeline.
 *
 * One invocation handles one unit of work:
 *   transcript → plan chunks → one notes chunk → summary → MCQs → notes row
 *
 * Each function invocation is short enough for the Edge Function timeout, and
 * every step is persisted so a killed invocation can be resumed by the next
 * client tick or the cron worker.
 */

import {
  configuredMcqModel,
  generateText,
  geminiAvailable,
  geminiTranscript,
  parseJsonLoose
} from './ai.ts';
import { chunkTranscript, type Chunk } from './chunk.ts';
import { AppError, toAppError, type ErrorCode } from './errors.ts';
import { NOTES_SYSTEM, mcqPrompt, notesChunkPrompt, summaryPrompt } from './prompts.ts';
import {
  assertNotes,
  buildNotes,
  mergeSections,
  normalizeMcqs,
  normalizeOverviewSummary,
  normalizeSections
} from './schema.ts';
import { admin } from './supabase.ts';
import type { JobApi, JobRow, NotesData, NotesLang, NotesStyle, Section, Segment, VideoMeta } from './types.ts';
import { fetchCaptionTranscript, fetchVideoInfo } from './youtube.ts';

const JOB_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const LOCK_STALE_MS = 180_000;
const MAX_ATTEMPTS = 3;
const CHUNK_SECONDS_ESTIMATE = 20;

const TERMINAL_CODES = new Set<ErrorCode>([
  'INVALID_URL',
  'NOT_YOUTUBE',
  'PRIVATE_VIDEO',
  'LIVE_STREAM',
  'UNAVAILABLE',
  'NO_TRANSCRIPT',
  'QUOTA_EXCEEDED',
  'AUTH_REQUIRED'
]);

type DbRow = Record<string, unknown>;

/* ------------------------------------------------------------------------- */
/*  Video metadata + transcript cache                                        */
/* ------------------------------------------------------------------------- */

export async function loadVideo(videoId: string): Promise<DbRow | null> {
  const { data, error } = await admin().from('videos').select('*').eq('video_id', videoId).maybeSingle();
  if (error) throw new AppError('UNKNOWN', error.message);
  return (data as DbRow | null) ?? null;
}

function cachedMeta(row: DbRow | null): VideoMeta | null {
  if (!row) return null;
  const videoId = String(row.video_id ?? '');
  if (!videoId || !row.title) return null;
  return {
    videoId,
    title: String(row.title),
    channel: String(row.channel ?? ''),
    thumbnail: String(row.thumbnail ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
    durationSec: Number(row.duration_sec ?? 0),
    isLive: Boolean(row.is_live),
    captions: row.captions_available === null ? null : Boolean(row.captions_available)
  };
}

function metaAge(row: DbRow): number {
  const stamp = Date.parse(String(row.meta_fetched_at ?? row.created_at ?? ''));
  return Number.isFinite(stamp) ? Date.now() - stamp : Number.POSITIVE_INFINITY;
}

/** Metadata only: used by yt-meta and generate-start (no transcript fetch). */
export async function ensureVideoMeta(videoId: string): Promise<VideoMeta> {
  const row = await loadVideo(videoId);
  if (row && metaAge(row) < 7 * 24 * 60 * 60 * 1000) {
    const meta = cachedMeta(row);
    if (meta) {
      if (meta.isLive) throw new AppError('LIVE_STREAM', 'Live streams are not supported');
      return meta;
    }
  }

  let info: Awaited<ReturnType<typeof fetchVideoInfo>>;
  try {
    info = await fetchVideoInfo(videoId);
  } catch (err) {
    const meta = cachedMeta(row);
    if (meta && !(err instanceof AppError && err.code === 'LIVE_STREAM')) return meta;
    throw err;
  }

  const { error } = await admin().from('videos').upsert(
    {
      video_id: videoId,
      title: info.title,
      channel: info.channel,
      thumbnail: info.thumbnail,
      duration_sec: info.durationSec || null,
      is_live: false,
      captions_available: info.captions,
      meta_fetched_at: new Date().toISOString()
    },
    { onConflict: 'video_id' }
  );
  if (error) console.error('videos metadata upsert failed', error.message);

  const meta: VideoMeta = {
    videoId,
    title: info.title,
    channel: info.channel,
    thumbnail: info.thumbnail,
    durationSec: info.durationSec,
    isLive: false,
    captions: info.captions
  };
  return meta;
}

function segmentsFromRow(row: DbRow | null): Segment[] {
  if (!row || !Array.isArray(row.transcript)) return [];
  const out: Segment[] = [];
  for (const raw of row.transcript as unknown[]) {
    if (!raw || typeof raw !== 'object') continue;
    const seg = raw as DbRow;
    const text = String(seg.text ?? '').replace(/\s+/g, ' ').trim();
    const start = Number(seg.start);
    const end = Number(seg.end);
    if (!text || !Number.isFinite(start)) continue;
    out.push({ start: Math.max(0, start), end: Math.max(start + 1, Number.isFinite(end) ? end : start + 3), text });
  }
  return out.sort((a, b) => a.start - b.start);
}

export interface VideoSource {
  meta: VideoMeta;
  segments: Segment[];
  source: 'captions' | 'gemini';
  lang: string;
}

/** Ensure transcript exists: cached → YouTube captions → Gemini transcript layer. */
export async function ensureTranscript(videoId: string): Promise<VideoSource> {
  const row = await loadVideo(videoId);
  const segments = segmentsFromRow(row);
  const meta = await ensureVideoMeta(videoId);
  const cachedSource = row?.transcript_source === 'captions' || row?.transcript_source === 'gemini'
    ? row.transcript_source
    : 'captions';

  if (segments.length >= 3) {
    return { meta, segments, source: cachedSource, lang: String(row?.transcript_lang ?? '') };
  }

  // Captions first — cheap and exact.
  let info: Awaited<ReturnType<typeof fetchVideoInfo>> | null = null;
  try {
    info = await fetchVideoInfo(videoId);
  } catch (err) {
    console.error('caption lookup failed', err instanceof Error ? err.message : err);
  }

  if (info) {
    if (info.durationSec && !meta.durationSec) meta.durationSec = info.durationSec;
    const captions = await fetchCaptionTranscript(info.tracks).catch(() => null);
    if (captions) {
      await saveTranscript(videoId, captions.segments, 'captions', captions.lang);
      return { meta, segments: captions.segments, source: 'captions', lang: captions.lang };
    }
  }

  if (!geminiAvailable()) {
    throw new AppError('NO_TRANSCRIPT', 'This video has no captions and the Gemini fallback is not configured');
  }

  try {
    const { segments: aiSegments } = await geminiTranscript(`https://www.youtube.com/watch?v=${videoId}`);
    const extended = meta.durationSec ? aiSegments.filter((s) => s.start <= meta.durationSec + 30) : aiSegments;
    const lang = detectScript(extended) === 'hi' ? 'hi' : 'en';
    await saveTranscript(videoId, extended, 'gemini', lang);
    return { meta, segments: extended, source: 'gemini', lang };
  } catch (err) {
    console.error('Gemini transcript failed', err instanceof Error ? err.message : err);
    if (err instanceof AppError && (err.code === 'RATE_LIMITED' || err.code === 'AUTH_REQUIRED')) throw err;
    throw new AppError('NO_TRANSCRIPT', 'Captions are unavailable and the AI could not transcribe this video');
  }
}

async function saveTranscript(
  videoId: string,
  segments: Segment[],
  source: 'captions' | 'gemini',
  lang: string
): Promise<void> {
  const seconds = Math.ceil(segments[segments.length - 1]?.end ?? 0);
  const { error } = await admin()
    .from('videos')
    .update({
      transcript: segments,
      transcript_source: source,
      transcript_lang: lang,
      transcript_fetched_at: new Date().toISOString(),
      duration_sec: seconds || undefined
    })
    .eq('video_id', videoId);
  if (error) throw new AppError('UNKNOWN', `Could not save transcript: ${error.message}`);
}

function detectScript(segments: Segment[]): 'hi' | 'en' {
  const sample = segments.slice(0, 60).map((s) => s.text).join(' ').slice(0, 6000);
  const devanagari = (sample.match(/[\u0900-\u097f]/g) ?? []).length;
  const latin = (sample.match(/[a-z]/gi) ?? []).length;
  return devanagari > latin * 0.3 ? 'hi' : 'en';
}

/* ------------------------------------------------------------------------- */
/*  Cached notes reuse                                                       */
/* ------------------------------------------------------------------------- */

export async function findExistingNotes(
  userId: string,
  videoId: string,
  language: NotesLang,
  style: NotesStyle,
  mcqCount: number
): Promise<string | null> {
  const existing = await admin()
    .from('notes')
    .select('id')
    .eq('user_id', userId)
    .eq('video_id', videoId)
    .eq('language', language)
    .eq('style', style)
    .eq('mcq_count', mcqCount)
    .maybeSingle();
  if (existing.data?.id) return String(existing.data.id);

  const cached = await admin()
    .from('notes_cache')
    .select('content')
    .eq('video_id', videoId)
    .eq('language', language)
    .eq('style', style)
    .eq('mcq_count', mcqCount)
    .maybeSingle();
  if (!cached.data?.content) return null;

  const inserted = await admin()
    .from('notes')
    .insert({
      user_id: userId,
      video_id: videoId,
      language,
      style,
      mcq_count: mcqCount,
      content: cached.data.content
    })
    .select('id')
    .single();
  if (inserted.error) return null;
  return String(inserted.data.id);
}

/* ------------------------------------------------------------------------- */
/*  Job helpers                                                              */
/* ------------------------------------------------------------------------- */

export async function loadJob(jobId: string): Promise<JobRow | null> {
  const { data, error } = await admin().from('jobs').select('*').eq('id', jobId).maybeSingle();
  if (error) throw new AppError('UNKNOWN', error.message);
  return (data as JobRow | null) ?? null;
}

export async function findActiveJob(
  userId: string,
  videoId: string,
  language: NotesLang,
  style: NotesStyle,
  mcqCount: number
): Promise<string | null> {
  const { data } = await admin()
    .from('jobs')
    .select('id, created_at')
    .eq('user_id', userId)
    .eq('video_id', videoId)
    .eq('language', language)
    .eq('style', style)
    .eq('mcq_count', mcqCount)
    .in('status', ['queued', 'running'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data?.id) return null;
  const age = Date.now() - Date.parse(String(data.created_at));
  return age < JOB_MAX_AGE_MS ? String(data.id) : null;
}

export function jobToApi(row: JobRow): JobApi {
  const isError = row.status === 'error';
  return {
    id: row.id,
    videoId: row.video_id,
    title: row.title || 'YouTube video',
    channel: row.channel ?? undefined,
    thumbnail: row.thumbnail || `https://i.ytimg.com/vi/${row.video_id}/hqdefault.jpg`,
    durationSec: row.duration_sec ?? 0,
    options: {
      language: row.language,
      style: row.style,
      mcqCount: row.mcq_count as 10 | 20 | 30
    },
    status: row.status,
    stage: row.stage,
    progress: row.progress,
    doneChunks: row.done_chunks,
    totalChunks: row.total_chunks,
    etaSec: row.eta_sec,
    errorCode: isError ? row.error_code ?? 'UNKNOWN' : undefined,
    errorMessage: isError ? row.error_message ?? undefined : undefined,
    notesId: row.notes_id ?? undefined,
    transcriptSource: row.transcript_source ?? undefined,
    createdAt: row.created_at
  };
}

async function updateJob(jobId: string, patch: Record<string, unknown>): Promise<JobRow> {
  const { data, error } = await admin().from('jobs').update(patch).eq('id', jobId).select('*').single();
  if (error) throw new AppError('UNKNOWN', error.message);
  return data as JobRow;
}

async function release(jobId: string, patch: Record<string, unknown>): Promise<JobRow> {
  return updateJob(jobId, { ...patch, locked_at: null });
}

async function claim(jobId: string): Promise<JobRow | null> {
  const stale = new Date(Date.now() - LOCK_STALE_MS).toISOString();
  const { data, error } = await admin()
    .from('jobs')
    .update({ status: 'running', locked_at: new Date().toISOString() })
    .eq('id', jobId)
    .in('status', ['queued', 'running'])
    .or(`locked_at.is.null,locked_at.lt.${stale}`)
    .select('*')
    .maybeSingle();
  if (error) throw new AppError('UNKNOWN', error.message);
  return (data as JobRow | null) ?? null;
}

async function refundOnce(job: JobRow): Promise<void> {
  if (job.quota_refunded) return;

  // A note may have been saved before a final status update died. A produced
  // note means the generation succeeded, so it must keep its quota charge.
  const existing = await admin()
    .from('notes')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', job.user_id)
    .eq('video_id', job.video_id)
    .eq('language', job.language)
    .eq('style', job.style)
    .eq('mcq_count', job.mcq_count);
  if (existing.error) {
    console.error('quota refund check failed', existing.error.message);
    return;
  }
  if ((existing.count ?? 0) > 0) return;

  const { error } = await admin().rpc('refund_generation_quota_for', { p_user_id: job.user_id });
  if (error) console.error('quota refund failed', error.message);
}

async function failJob(job: JobRow, code: string, message: string, attempts = job.attempts): Promise<JobApi> {
  await refundOnce(job);
  const updated = await updateJob(job.id, {
    status: 'error',
    stage: job.stage,
    error_code: code,
    error_message: message.slice(0, 500),
    quota_refunded: true,
    attempts,
    locked_at: null,
    eta_sec: null
  });
  return jobToApi(updated);
}

function isTerminalJob(row: JobRow): boolean {
  return row.status === 'done' || row.status === 'error' || row.status === 'cancelled';
}

/* ------------------------------------------------------------------------- */
/*  Stages                                                                   */
/* ------------------------------------------------------------------------- */

async function stageTranscript(job: JobRow): Promise<JobApi> {
  const source = await ensureTranscript(job.video_id);
  if (source.segments.length < 3) {
    throw new AppError('NO_TRANSCRIPT', 'This video has no usable speech transcript');
  }

  const duration = source.meta.durationSec || Math.ceil(source.segments[source.segments.length - 1].end);
  const chunks = chunkTranscript(source.segments, duration);
  if (!chunks.length) throw new AppError('NO_TRANSCRIPT', 'This video has no usable speech transcript');

  await admin().from('job_chunks').delete().eq('job_id', job.id);
  const rows = chunks.map((chunk: Chunk) => ({
    job_id: job.id,
    idx: chunk.idx,
    start_sec: chunk.startSec,
    end_sec: chunk.endSec,
    status: 'pending',
    attempts: 0
  }));
  const insert = await admin().from('job_chunks').insert(rows);
  if (insert.error) throw new AppError('UNKNOWN', `Could not plan chunks: ${insert.error.message}`);

  const eta = chunks.length * CHUNK_SECONDS_ESTIMATE + 25;
  const updated = await release(job.id, {
    status: 'running',
    stage: 'notes',
    progress: 8,
    total_chunks: chunks.length,
    done_chunks: 0,
    title: source.meta.title || job.title,
    channel: source.meta.channel || job.channel,
    thumbnail: source.meta.thumbnail || job.thumbnail,
    duration_sec: duration,
    transcript_source: source.source,
    eta_sec: eta,
    attempts: 0,
    error_code: null,
    error_message: null
  });
  return jobToApi(updated);
}

async function nextChunk(jobId: string): Promise<DbRow | null> {
  const stale = new Date(Date.now() - LOCK_STALE_MS).toISOString();
  await admin()
    .from('job_chunks')
    .update({ status: 'pending' })
    .eq('job_id', jobId)
    .eq('status', 'running')
    .lt('updated_at', stale);

  const { data, error } = await admin()
    .from('job_chunks')
    .select('*')
    .eq('job_id', jobId)
    .in('status', ['pending', 'error'])
    .lt('attempts', MAX_ATTEMPTS)
    .order('idx', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new AppError('UNKNOWN', error.message);
  return (data as DbRow | null) ?? null;
}

async function stageNotes(job: JobRow): Promise<JobApi> {
  const chunk = await nextChunk(job.id);

  if (!chunk) {
    const counts = await admin()
      .from('job_chunks')
      .select('status', { count: 'exact', head: true })
      .eq('job_id', job.id)
      .eq('status', 'done');
    const done = counts.count ?? 0;

    if (done >= job.total_chunks && done > 0) {
      const updated = await release(job.id, { stage: 'summary', progress: 74, attempts: 0, eta_sec: 25 });
      return jobToApi(updated);
    }

    const failed = await admin()
      .from('job_chunks')
      .select('idx, error_message')
      .eq('job_id', job.id)
      .eq('status', 'error')
      .limit(1)
      .maybeSingle();
    if (failed.data) {
      throw new AppError('AI_FAILED', `A part of this video could not be processed (${failed.data.idx + 1})`);
    }
    // Another worker is mid-chunk; let the client retry.
    const refreshed = await loadJob(job.id);
    return jobToApi(refreshed ?? job);
  }

  const chunkId = String(chunk.id);
  await admin()
    .from('job_chunks')
    .update({ status: 'running', attempts: Number(chunk.attempts) + 1 })
    .eq('id', chunkId);

  try {
    const prompt = notesChunkPrompt({
      language: job.language,
      style: job.style,
      videoTitle: job.title || '',
      channel: job.channel || '',
      chunkStart: Number(chunk.start_sec),
      chunkEnd: Number(chunk.end_sec),
      chunkIndex: Number(chunk.idx),
      chunkCount: job.total_chunks,
      transcript: await chunkText(job.video_id, Number(chunk.idx), job)
    });

    const text = await generateText({
      system: NOTES_SYSTEM,
      prompt,
      temperature: 0.35,
      maxTokens: 8192,
      json: true,
      timeoutMs: 95_000
    });
    const parsed = parseJsonLoose<Record<string, unknown>>(text);
    const { sections, revision } = normalizeSections(parsed, {
      durationSec: job.duration_sec ?? 0,
      fallbackStart: Number(chunk.start_sec),
      maxPoints: job.style === 'short' ? 8 : 24
    });
    if (!sections.length) throw new AppError('AI_FAILED', 'AI returned an empty notes section');

    await admin()
      .from('job_chunks')
      .update({ status: 'done', output: { sections, revision }, error_message: null })
      .eq('id', chunkId);
  } catch (err) {
    const app = toAppError(err);
    await admin()
      .from('job_chunks')
      .update({ status: 'error', error_message: app.message.slice(0, 400) })
      .eq('id', chunkId);
    throw app;
  }

  const doneRes = await admin()
    .from('job_chunks')
    .select('id', { count: 'exact', head: true })
    .eq('job_id', job.id)
    .eq('status', 'done');
  const done = doneRes.count ?? 1;
  const total = Math.max(1, job.total_chunks);
  const progress = Math.min(72, 10 + Math.round((62 * done) / total));

  if (done >= total) {
    const updated = await release(job.id, {
      stage: 'summary',
      progress: 74,
      done_chunks: done,
      attempts: 0,
      eta_sec: 30
    });
    return jobToApi(updated);
  }

  const updated = await release(job.id, {
    progress,
    done_chunks: done,
    attempts: 0,
    eta_sec: Math.max(5, (total - done) * CHUNK_SECONDS_ESTIMATE),
    error_code: null,
    error_message: null
  });
  return jobToApi(updated);
}

/**
 * Chunks only store section output; the transcript lives in `videos`.
 * Rebuild the prompt slice from the cached transcript on demand.
 */
async function chunkText(videoId: string, idx: number, job: JobRow): Promise<string> {
  const row = await loadVideo(videoId);
  const segments = segmentsFromRow(row);
  if (!segments.length) throw new AppError('NO_TRANSCRIPT', 'Transcript disappeared from the cache');
  const duration = Number(row?.duration_sec ?? 0) || segments[segments.length - 1].end;
  const chunk = chunkTranscript(segments, duration).find((c) => c.idx === idx);
  if (!chunk) throw new AppError('AI_FAILED', `Transcript part ${idx + 1} is missing for "${job.title ?? ''}"`);
  return chunk.text;
}

async function stageSummary(job: JobRow): Promise<JobApi> {
  const { data, error } = await admin()
    .from('job_chunks')
    .select('idx, output')
    .eq('job_id', job.id)
    .eq('status', 'done')
    .order('idx');
  if (error) throw new AppError('UNKNOWN', error.message);

  const sections: Section[] = [];
  const revision: string[] = [];
  for (const row of (data ?? []) as DbRow[]) {
    const output = (row.output ?? {}) as Record<string, unknown>;
    if (Array.isArray(output.sections)) {
      for (const raw of output.sections) {
        const normalized = normalizeSections({ sections: [raw] }, {
          durationSec: job.duration_sec ?? 0,
          fallbackStart: 0,
          maxPoints: 40
        });
        sections.push(...normalized.sections);
      }
    }
    if (Array.isArray(output.revision)) {
      revision.push(...(output.revision as unknown[]).map((x) => String(x)).filter(Boolean));
    }
  }
  const merged = mergeSections(sections);
  if (!merged.length) throw new AppError('AI_FAILED', 'No sections survived processing');

  let overview = '';
  let summary: string[] = [];
  try {
    const text = await generateText({
      system: NOTES_SYSTEM,
      prompt: summaryPrompt({
        language: job.language,
        style: job.style,
        videoTitle: job.title ?? '',
        durationSec: job.duration_sec ?? 0,
        sections: merged.map((s) => ({
          heading: s.heading,
          startTime: s.startTime,
          points: s.points,
          questions: s.questions
        })),
        revision
      }),
      temperature: 0.3,
      maxTokens: 4096,
      json: true,
      timeoutMs: 80_000
    });
    const raw = parseJsonLoose<Record<string, unknown>>(text);
    const normalized = normalizeOverviewSummary(raw, {
      title: job.title ?? '',
      sections: merged,
      revision,
      language: job.language
    });
    overview = normalized.overview;
    summary = normalized.summary;
  } catch (err) {
    console.error('summary stage fallback', err instanceof Error ? err.message : err);
    const fallback = normalizeOverviewSummary({}, {
      title: job.title ?? '',
      sections: merged,
      revision,
      language: job.language
    });
    overview = fallback.overview;
    summary = fallback.summary;
  }

  const updated = await release(job.id, {
    result: { sections: merged, overview, summary, revision: revision.slice(0, 100) },
    stage: 'mcqs',
    progress: 80,
    attempts: 0,
    eta_sec: 20,
    error_code: null,
    error_message: null
  });
  return jobToApi(updated);
}

async function stageMcqs(job: JobRow): Promise<JobApi> {
  const result = (job.result ?? {}) as Record<string, unknown>;
  let sections = Array.isArray(result.sections) ? (result.sections as Section[]) : [];
  let overview = String(result.overview ?? '');
  let summary = Array.isArray(result.summary) ? (result.summary as string[]) : [];

  if (!sections.length) {
    // Recover an interrupted job from chunk outputs.
    const refreshed = await stageSummary(job);
    if (refreshed.status === 'error') return refreshed;
    const stored = await loadJob(job.id);
    const freshResult = (stored?.result ?? {}) as Record<string, unknown>;
    sections = Array.isArray(freshResult.sections) ? (freshResult.sections as Section[]) : [];
    overview = String(freshResult.overview ?? '');
    summary = Array.isArray(freshResult.summary) ? (freshResult.summary as string[]) : [];
  }
  if (!sections.length) throw new AppError('AI_FAILED', 'Notes are missing before MCQ generation');

  const text = await generateText({
    prompt: mcqPrompt({
      language: job.language,
      count: job.mcq_count,
      videoTitle: job.title ?? '',
      durationSec: job.duration_sec ?? 0,
      sections: sections.map((s) => ({
        heading: s.heading,
        startTime: s.startTime,
        points: s.points,
        questions: s.questions,
        definitions: s.definitions,
        formulas: s.formulas
      }))
    }),
    model: configuredMcqModel() || undefined,
    temperature: 0.4,
    maxTokens: 7000,
    json: true,
    timeoutMs: 95_000
  });
  const parsed = parseJsonLoose<Record<string, unknown>>(text);
  const mcqs = normalizeMcqs(parsed, {
    count: job.mcq_count,
    durationSec: job.duration_sec ?? 0
  });
  // The prompt asks for an exact count, but invalid/duplicate items are dropped by
  // normalization. Require at least 80% so a 30-question request never becomes a
  // 5-question practice set; the UI displays the actual count.
  const minMcqs = Math.max(5, Math.ceil(job.mcq_count * 0.8));
  if (mcqs.length < minMcqs) {
    throw new AppError('AI_FAILED', `AI produced only ${mcqs.length} of ${job.mcq_count} usable MCQs`);
  }

  const notes: NotesData = buildNotes({
    videoId: job.video_id,
    title: job.title ?? 'YouTube video',
    channel: job.channel ?? undefined,
    thumbnail: job.thumbnail ?? undefined,
    durationSec: job.duration_sec ?? 0,
    language: job.language,
    style: job.style,
    sections,
    overview,
    summary,
    mcqs,
    transcriptSource: job.transcript_source === 'gemini' ? 'gemini' : 'captions'
  });
  assertNotes(notes);

  const insert = await admin()
    .from('notes')
    .upsert(
      {
        user_id: job.user_id,
        video_id: job.video_id,
        language: job.language,
        style: job.style,
        mcq_count: job.mcq_count,
        content: notes
      },
      { onConflict: 'user_id,video_id,language,style,mcq_count' }
    )
    .select('id')
    .single();
  if (insert.error) throw new AppError('UNKNOWN', `Could not save notes: ${insert.error.message}`);

  const notesId = String(insert.data.id);
  await admin()
    .from('notes_cache')
    .upsert(
      {
        video_id: job.video_id,
        language: job.language,
        style: job.style,
        mcq_count: job.mcq_count,
        content: notes
      },
      { onConflict: 'video_id,language,style,mcq_count' }
    )
    .then(({ error }) => {
      if (error) console.error('notes cache upsert failed', error.message);
    });

  const updated = await updateJob(job.id, {
    status: 'done',
    stage: 'done',
    progress: 100,
    notes_id: notesId,
    eta_sec: 0,
    attempts: 0,
    locked_at: null,
    error_code: null,
    error_message: null
  });
  return jobToApi(updated);
}

/* ------------------------------------------------------------------------- */
/*  Public entry point                                                       */
/* ------------------------------------------------------------------------- */

export async function runTick(jobId: string): Promise<JobApi> {
  const job = await loadJob(jobId);
  if (!job) throw new AppError('UNKNOWN', 'Job not found');
  if (isTerminalJob(job)) return jobToApi(job);

  if (Date.now() - Date.parse(job.created_at) > JOB_MAX_AGE_MS) {
    return failJob(job, 'AI_FAILED', 'This generation took too long — please start again');
  }

  const claimed = await claim(job.id);
  if (!claimed) {
    const fresh = await loadJob(job.id);
    if (!fresh) throw new AppError('UNKNOWN', 'Job not found');
    return jobToApi(fresh);
  }

  try {
    let next: JobApi;
    switch (claimed.stage) {
      case 'transcript':
        next = await stageTranscript(claimed);
        break;
      case 'notes':
        next = await stageNotes(claimed);
        break;
      case 'summary':
        next = await stageSummary(claimed);
        break;
      case 'mcqs':
        next = await stageMcqs(claimed);
        break;
      default:
        next = jobToApi(await release(claimed.id, { stage: 'transcript' }));
    }
    return next;
  } catch (err) {
    const app = toAppError(err);
    console.error(`job ${job.id} stage ${claimed.stage} failed:`, app.code, app.message);

    const retryable = !TERMINAL_CODES.has(app.code);
    const attempts = Number(claimed.attempts ?? 0) + 1;
    if (retryable && attempts < MAX_ATTEMPTS && claimed.status !== 'cancelled') {
      await release(claimed.id, {
        status: 'running',
        attempts,
        eta_sec: Math.max(10, claimed.eta_sec ?? 20),
        error_message: app.message.slice(0, 400)
      });
      const fresh = await loadJob(claimed.id);
      return jobToApi(fresh ?? { ...claimed, attempts });
    }
    return failJob(claimed, app.code, app.message, attempts);
  }
}

/** Cancel a job; refunds quota only if no notes were produced. */
export async function cancelJob(jobId: string, userId: string): Promise<JobApi> {
  const job = await loadJob(jobId);
  if (!job || job.user_id !== userId) throw new AppError('UNKNOWN', 'Job not found');
  if (job.status === 'done') return jobToApi(job);
  if (job.status === 'cancelled') return jobToApi(job);

  await refundOnce(job);
  const updated = await updateJob(job.id, {
    status: 'cancelled',
    stage: job.stage,
    quota_refunded: true,
    eta_sec: null,
    locked_at: null
  });
  return jobToApi(updated);
}

/** Jobs a background worker should tick (client may have closed the tab). */
export async function listRunnableJobs(limit = 3): Promise<JobRow[]> {
  // Only pick jobs that no foreground tick or other worker is likely running.
  const stale = new Date(Date.now() - LOCK_STALE_MS).toISOString();
  const { data, error } = await admin()
    .from('jobs')
    .select('*')
    .in('status', ['queued', 'running'])
    .lt('updated_at', stale)
    .order('updated_at', { ascending: true })
    .limit(limit);
  if (error) throw new AppError('UNKNOWN', error.message);
  return (data ?? []) as JobRow[];
}
