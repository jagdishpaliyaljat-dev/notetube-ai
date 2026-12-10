import { supabase, supabaseConfigured } from './supabase'
import { DEMO_VIDEO, demoNotes } from '@/data/demo'
import { AppError, type Attempt, type GenerateOptions, type Job, type NoteRecord, type Quota, type VideoMeta, type AppStats } from './types'
import { clamp, parseTimeParam, uid } from './format'
import { parseYouTubeUrl } from './youtube'

export const isMockMode = import.meta.env.VITE_USE_MOCKS === '1' || !supabaseConfigured

const LS = {
  notes: 'nt.mock.notes',
  jobs: 'nt.mock.jobs',
  attempts: 'nt.mock.attempts',
  usage: 'nt.mock.usage',
  seeded: 'nt.mock.seeded.v1'
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full / private mode */
  }
}

function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function seed(): void {
  if (localStorage.getItem(LS.seeded)) return
  const note: NoteRecord = {
    id: 'mock_seed_photosynthesis',
    videoId: DEMO_VIDEO.videoId,
    data: { ...demoNotes('hinglish', 'detailed', 10), createdAt: new Date(Date.now() - 2 * 86400000).toISOString() },
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    origin: 'local'
  }
  write(LS.notes, [note])
  localStorage.setItem(LS.seeded, '1')
}

function mockNotes(): NoteRecord[] {
  seed()
  return read<NoteRecord[]>(LS.notes, [])
}

function usage(): { day: string; count: number } {
  const today = dayKey()
  const u = read<{ day: string; count: number }>(LS.usage, { day: today, count: 0 })
  return u.day === today ? u : { day: today, count: 0 }
}

function bumpUsage(): void {
  const u = usage()
  write(LS.usage, { day: u.day, count: u.count + 1 })
}

const MOCK_LIMIT = 3

interface MockJob extends Job {
  startedAt: number
  totalMs: number
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function computeJob(job: MockJob): MockJob {
  if (job.status === 'cancelled' || job.status === 'error') return job
  if (job.status === 'done') return job
  const elapsed = Date.now() - job.startedAt
  const p = clamp(elapsed / job.totalMs, 0, 1)
  let stage: Job['stage'] = 'transcript'
  let doneChunks = 0
  if (p < 0.12) {
    stage = 'transcript'
  } else if (p < 0.72) {
    stage = 'notes'
    const q = (p - 0.12) / 0.6
    doneChunks = clamp(Math.ceil(q * job.totalChunks), 0, job.totalChunks)
  } else if (p < 0.86) {
    stage = 'summary'
    doneChunks = job.totalChunks
  } else if (p < 0.95) {
    stage = 'mcqs'
    doneChunks = job.totalChunks
  } else if (p < 1) {
    stage = 'pdf'
    doneChunks = job.totalChunks
  } else {
    stage = 'done'
    doneChunks = job.totalChunks
  }
  const next: MockJob = {
    ...job,
    stage,
    doneChunks,
    progress: Math.round(p * 100),
    etaSec: p >= 1 ? 0 : Math.max(1, Math.ceil((job.totalMs - elapsed) / 1000)),
    status: p >= 1 ? 'done' : 'running'
  }
  if (p >= 1 && !next.notesId) {
    const existing = mockNotes().find(
      (n) =>
        n.videoId === job.videoId &&
        n.data.language === job.options.language &&
        n.data.style === job.options.style &&
        n.data.mcqs.length >= job.options.mcqCount
    )
    if (existing) {
      next.notesId = existing.id
    } else {
      const id = `mock_${job.videoId}_${job.options.language}_${job.options.style}_${job.options.mcqCount}`
      const data = { ...demoNotes(job.options.language, job.options.style, job.options.mcqCount) }
      data.title = DEMO_VIDEO.title[job.options.language] ?? job.title
      const record: NoteRecord = {
        id,
        videoId: job.videoId,
        data,
        createdAt: new Date().toISOString(),
        origin: 'local'
      }
      write(LS.notes, [record, ...mockNotes()])
      next.notesId = id
    }
  }
  return next
}

async function mocks<T>(fn: () => T, ms = 220): Promise<T> {
  await delay(ms)
  return fn()
}

/* ------------------------------------------------------------------ */
/*  Mock implementation                                                */
/* ------------------------------------------------------------------ */

const mockApi = {
  async getMeta(rawUrl: string): Promise<VideoMeta> {
    return mocks(() => {
      const parsed = parseYouTubeUrl(rawUrl)
      if (!parsed) {
        if (/youtu/i.test(rawUrl)) throw new AppError('INVALID_URL')
        throw new AppError('NOT_YOUTUBE')
      }
      if (/private/i.test(rawUrl)) throw new AppError('PRIVATE_VIDEO')
      if (/live/i.test(rawUrl)) throw new AppError('LIVE_STREAM')
      if (/unavailable|removed/i.test(rawUrl)) throw new AppError('UNAVAILABLE')
      return {
        videoId: parsed.videoId,
        url: `https://www.youtube.com/watch?v=${parsed.videoId}`,
        title: DEMO_VIDEO.title.en,
        channel: DEMO_VIDEO.channel,
        thumbnail: DEMO_VIDEO.thumbnail,
        durationSec: DEMO_VIDEO.durationSec,
        isLive: false,
        captions: !/nocaps|captionless/i.test(rawUrl),
        startAt: parsed.start ?? parseTimeParam(new URL(rawUrl, 'https://x.test').searchParams.get('t'))
      }
    }, 420)
  },

  async startGeneration(input: { videoId: string; url: string; options: GenerateOptions }): Promise<{ jobId?: string; notesId?: string }> {
    return mocks(() => {
      const cached = mockNotes().find(
        (n) =>
          n.videoId === input.videoId &&
          n.data.language === input.options.language &&
          n.data.style === input.options.style &&
          n.data.mcqs.length >= input.options.mcqCount
      )
      if (cached) return { notesId: cached.id }
      const u = usage()
      if (u.count >= MOCK_LIMIT) throw new AppError('QUOTA_EXCEEDED')
      bumpUsage()
      const id = `job_${uid('m').slice(2)}`
      const totalChunks = Math.max(1, Math.ceil(DEMO_VIDEO.durationSec / 480))
      const job: MockJob = {
        id,
        videoId: input.videoId,
        title: DEMO_VIDEO.title.en,
        channel: DEMO_VIDEO.channel,
        thumbnail: DEMO_VIDEO.thumbnail,
        durationSec: DEMO_VIDEO.durationSec,
        options: input.options,
        status: 'running',
        stage: 'transcript',
        progress: 0,
        doneChunks: 0,
        totalChunks,
        etaSec: 15,
        createdAt: new Date().toISOString(),
        startedAt: Date.now(),
        totalMs: 11000 + totalChunks * 1300,
        transcriptSource: 'mock'
      }
      write(LS.jobs, [job, ...read<MockJob[]>(LS.jobs, []).filter((j) => j.id !== id)].slice(0, 20))
      return { jobId: id }
    }, 650)
  },

  async getJob(jobId: string): Promise<Job> {
    return mocks(() => {
      const jobs = read<MockJob[]>(LS.jobs, [])
      const job = jobs.find((j) => j.id === jobId)
      if (!job) throw new AppError('UNKNOWN', 'Job not found')
      const next = computeJob(job)
      const idx = jobs.findIndex((j) => j.id === jobId)
      jobs[idx] = next
      write(LS.jobs, jobs)
      return next as Job
    }, 120)
  },

  async tickJob(jobId: string): Promise<Job> {
    return mockApi.getJob(jobId)
  },

  async cancelJob(jobId: string): Promise<Job> {
    return mocks(() => {
      const jobs = read<MockJob[]>(LS.jobs, [])
      const idx = jobs.findIndex((j) => j.id === jobId)
      if (idx < 0) throw new AppError('UNKNOWN')
      if (jobs[idx].status !== 'done') jobs[idx] = { ...jobs[idx], status: 'cancelled', etaSec: null }
      write(LS.jobs, jobs)
      return jobs[idx] as Job
    }, 150)
  },

  async getNotes(id: string): Promise<NoteRecord> {
    return mocks(() => {
      const note = mockNotes().find((n) => n.id === id)
      if (!note) throw new AppError('UNKNOWN', 'Notes not found')
      return note
    }, 150)
  },

  async listNotes(): Promise<NoteRecord[]> {
    return mocks(() => [...mockNotes()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 180)
  },

  async deleteNote(id: string): Promise<void> {
    return mocks(() => {
      write(LS.notes, mockNotes().filter((n) => n.id !== id))
    }, 150)
  },

  async saveAttempt(attempt: Attempt): Promise<Attempt> {
    return mocks(() => {
      const withId: Attempt = { ...attempt, id: attempt.id ?? uid('att') }
      write(LS.attempts, [withId, ...read<Attempt[]>(LS.attempts, [])])
      return withId
    }, 120)
  },

  async listAttempts(): Promise<Attempt[]> {
    return mocks(() => read<Attempt[]>(LS.attempts, []), 100)
  },

  async getAttempt(id: string): Promise<Attempt> {
    return mocks(() => {
      const a = read<Attempt[]>(LS.attempts, []).find((x) => x.id === id)
      if (!a) throw new AppError('UNKNOWN', 'Attempt not found')
      return a
    }, 100)
  },

  async getQuota(): Promise<Quota> {
    return mocks(() => {
      const u = usage()
      return { limit: MOCK_LIMIT, used: u.count, remaining: Math.max(0, MOCK_LIMIT - u.count) }
    }, 80)
  },

  async generatePdf(_notesId: string): Promise<{ url: string | null; usePrint?: boolean }> {
    return mocks(() => ({ url: null, usePrint: true }), 600)
  },

  async getStats(): Promise<AppStats> {
    return mocks(() => {
      const notes = mockNotes()
      const attempts = read<Attempt[]>(LS.attempts, [])
      const totals = attempts.reduce(
        (acc, a) => ({ correct: acc.correct + a.score, total: acc.total + a.total }),
        { correct: 0, total: 0 }
      )
      return {
        notes: notes.length,
        attempts: attempts.length,
        avgAccuracy: totals.total ? Math.round((totals.correct / totals.total) * 100) : null
      }
    }, 100)
  }
}

/* ------------------------------------------------------------------ */
/*  Real Supabase implementation                                       */
/* ------------------------------------------------------------------ */

const CODE_RE = /INVALID_URL|NOT_YOUTUBE|PRIVATE_VIDEO|LIVE_STREAM|UNAVAILABLE|NO_TRANSCRIPT|QUOTA_EXCEEDED|RATE_LIMITED|AI_FAILED|PDF_FAILED|AUTH_REQUIRED/

async function callFn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new AppError('AUTH_REQUIRED', 'Supabase is not configured')
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    const context = (error as { context?: Response }).context
    let payload: { code?: string; message?: string } | null = null
    try {
      payload = context ? await context.json() : null
    } catch {
      payload = null
    }
    const msg = payload?.message || error.message || 'Function error'
    const code = payload?.code || CODE_RE.exec(msg)?.[0]
    if (code) throw new AppError(code as AppError['code'], msg)
    if (/401|jwt|auth/i.test(msg)) throw new AppError('AUTH_REQUIRED', msg)
    throw new AppError('NETWORK', msg)
  }
  const envelope = data as { ok?: boolean; data?: T; code?: string; message?: string } | null
  if (envelope && typeof envelope === 'object' && 'ok' in envelope) {
    if (!envelope.ok) throw new AppError((envelope.code as AppError['code']) || 'UNKNOWN', envelope.message)
    return envelope.data as T
  }
  return data as T
}

async function userId(): Promise<string> {
  if (!supabase) throw new AppError('AUTH_REQUIRED')
  const { data } = await supabase.auth.getUser()
  if (!data.user) throw new AppError('AUTH_REQUIRED')
  return data.user.id
}

const realApi = {
  async getMeta(url: string): Promise<VideoMeta> {
    return callFn<VideoMeta>('yt-meta', { url })
  },

  async startGeneration(input: { videoId: string; url: string; options: GenerateOptions }): Promise<{ jobId?: string; notesId?: string }> {
    return callFn<{ jobId?: string; notesId?: string }>('generate-start', {
      videoId: input.videoId,
      url: input.url,
      options: input.options
    })
  },

  async getJob(jobId: string): Promise<Job> {
    return callFn<Job>('generate-status', { jobId })
  },

  async tickJob(jobId: string): Promise<Job> {
    return callFn<Job>('generate-tick', { jobId })
  },

  async cancelJob(jobId: string): Promise<Job> {
    return callFn<Job>('generate-cancel', { jobId })
  },

  async getNotes(id: string): Promise<NoteRecord> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const { data, error } = await supabase
      .from('notes')
      .select('id, video_id, content, created_at, updated_at')
      .eq('id', id)
      .maybeSingle()
    if (error) throw new AppError('UNKNOWN', error.message)
    if (!data) throw new AppError('UNKNOWN', 'Notes not found')
    return {
      id: data.id,
      videoId: data.video_id,
      data: data.content,
      createdAt: data.created_at,
      updatedAt: data.updated_at ?? undefined,
      origin: 'cloud'
    }
  },

  async listNotes(): Promise<NoteRecord[]> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const { data, error } = await supabase
      .from('notes')
      .select('id, video_id, content, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) throw new AppError('UNKNOWN', error.message)
    return (data ?? []).map((row) => ({
      id: row.id,
      videoId: row.video_id,
      data: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? undefined,
      origin: 'cloud' as const
    }))
  },

  async deleteNote(id: string): Promise<void> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const { error } = await supabase.from('notes').delete().eq('id', id)
    if (error) throw new AppError('UNKNOWN', error.message)
  },

  async saveAttempt(attempt: Attempt): Promise<Attempt> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const id = await userId()
    const { data, error } = await supabase
      .from('attempts')
      .insert({
        user_id: id,
        notes_id: attempt.notesId,
        score: attempt.score,
        total: attempt.total,
        answers: attempt.answers,
        wrong_questions: attempt.wrong,
        question_indices: attempt.questionIndices ?? null,
        duration_sec: attempt.durationSec
      })
      .select('id, created_at')
      .single()
    if (error) throw new AppError('UNKNOWN', error.message)
    return { ...attempt, id: data.id, createdAt: data.created_at }
  },

  async listAttempts(): Promise<Attempt[]> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const { data, error } = await supabase
      .from('attempts')
      .select('id, notes_id, score, total, answers, wrong_questions, question_indices, duration_sec, created_at')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) throw new AppError('UNKNOWN', error.message)
    return (data ?? []).map((row) => ({
      id: row.id,
      notesId: row.notes_id,
      score: row.score,
      total: row.total,
      answers: row.answers ?? [],
      wrong: row.wrong_questions ?? [],
      questionIndices: row.question_indices ?? undefined,
      durationSec: row.duration_sec ?? 0,
      createdAt: row.created_at
    }))
  },

  async getAttempt(id: string): Promise<Attempt> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const { data, error } = await supabase
      .from('attempts')
      .select('id, notes_id, score, total, answers, wrong_questions, question_indices, duration_sec, created_at')
      .eq('id', id)
      .maybeSingle()
    if (error) throw new AppError('UNKNOWN', error.message)
    if (!data) throw new AppError('UNKNOWN', 'Attempt not found')
    return {
      id: data.id,
      notesId: data.notes_id,
      score: data.score,
      total: data.total,
      answers: data.answers ?? [],
      wrong: data.wrong_questions ?? [],
      durationSec: data.duration_sec ?? 0,
      createdAt: data.created_at
    }
  },

  async getQuota(): Promise<Quota> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const { data, error } = await supabase.rpc('get_generation_quota')
    if (error) throw new AppError('UNKNOWN', error.message)
    const row = Array.isArray(data) ? data[0] : data
    return {
      limit: Number(row?.limit ?? 3),
      used: Number(row?.used ?? 0),
      remaining: Number(row?.remaining ?? 3)
    }
  },

  async generatePdf(notesId: string): Promise<{ url: string | null; usePrint?: boolean }> {
    return callFn<{ url: string | null; usePrint?: boolean }>('pdf', { notesId })
  },

  async getStats(): Promise<AppStats> {
    if (!supabase) throw new AppError('AUTH_REQUIRED')
    const [notesRes, attemptsRes] = await Promise.all([
      supabase.from('notes').select('id', { count: 'exact', head: true }),
      supabase.from('attempts').select('score, total')
    ])
    const rows = attemptsRes.data ?? []
    const totals = rows.reduce(
      (acc, a) => ({ correct: acc.correct + Number(a.score), total: acc.total + Number(a.total) }),
      { correct: 0, total: 0 }
    )
    return {
      notes: notesRes.count ?? 0,
      attempts: rows.length,
      avgAccuracy: totals.total ? Math.round((totals.correct / totals.total) * 100) : null
    }
  }
}

export const api = isMockMode ? mockApi : realApi
export { MOCK_LIMIT }

/** Wipes only NoteTube's demo keys; used by the reset button in Profile. */
export function resetMockData(): void {
  if (!isMockMode) return
  for (const key of Object.values(LS)) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
  }
  try {
    // Keep the library empty after a reset instead of re-seeding the demo note.
    localStorage.setItem(LS.notes, '[]')
    localStorage.setItem(LS.seeded, '1')
  } catch {
    /* ignore */
  }
}
