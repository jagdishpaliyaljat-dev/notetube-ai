/** POST /generate-start { videoId, url, options } → { jobId } or { notesId }. */

import { AppError } from '../_shared/errors.ts';
import { authed, str } from '../_shared/handler.ts';
import { ensureVideoMeta, findActiveJob, findExistingNotes } from '../_shared/pipeline.ts';
import { admin, dbError } from '../_shared/supabase.ts';
import type { GenerateOptions, NotesLang, NotesStyle } from '../_shared/types.ts';
import { parseVideoId } from '../_shared/youtube.ts';

const LANGS: NotesLang[] = ['hi', 'en', 'hinglish'];
const STYLES: NotesStyle[] = ['detailed', 'short'];
const COUNTS: GenerateOptions['mcqCount'][] = [10, 20, 30];

function readOptions(raw: unknown): GenerateOptions {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const language = String(obj.language ?? 'hinglish') as NotesLang;
  const style = String(obj.style ?? 'detailed') as NotesStyle;
  const mcqCount = Number(obj.mcqCount ?? 10) as GenerateOptions['mcqCount'];
  if (!LANGS.includes(language)) throw new AppError('INVALID_URL', 'Unsupported notes language');
  if (!STYLES.includes(style)) throw new AppError('INVALID_URL', 'Unsupported notes style');
  if (!COUNTS.includes(mcqCount)) throw new AppError('INVALID_URL', 'MCQ count must be 10, 20 or 30');
  return { language, style, mcqCount };
}

Deno.serve(
  authed(async ({ body, user }) => {
    const rawId = str(body.videoId, 100);
    const parsed = parseVideoId(rawId || str(body.url, 2_000));
    const options = readOptions(body.options);

    // Validate the video before spending quota or creating a job.
    const meta = await ensureVideoMeta(parsed.videoId);

    const existing = await findExistingNotes(user.id, parsed.videoId, options.language, options.style, options.mcqCount);
    if (existing) return { notesId: existing };

    const active = await findActiveJob(user.id, parsed.videoId, options.language, options.style, options.mcqCount);
    if (active) return { jobId: active };

    const quota = await admin().rpc('consume_generation_quota_for', { p_user_id: user.id });
    if (quota.error) throw dbError(quota.error);

    const url = str(body.url, 2_000) || `https://www.youtube.com/watch?v=${parsed.videoId}`;
    const insert = await admin()
      .from('jobs')
      .insert({
        user_id: user.id,
        video_id: parsed.videoId,
        url,
        language: options.language,
        style: options.style,
        mcq_count: options.mcqCount,
        status: 'queued',
        stage: 'transcript',
        progress: 0,
        total_chunks: 1,
        done_chunks: 0,
        title: meta.title,
        channel: meta.channel,
        thumbnail: meta.thumbnail,
        duration_sec: meta.durationSec || null
      })
      .select('id')
      .single();

    if (insert.error || !insert.data) {
      const refund = await admin().rpc('refund_generation_quota_for', { p_user_id: user.id });
      if (refund.error) console.error('quota refund failed', refund.error.message);
      throw dbError(insert.error, 'Could not create the generation job');
    }

    return { jobId: String(insert.data.id) };
  })
);
