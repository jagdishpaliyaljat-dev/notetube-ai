/**
 * Local-only data engine.
 *
 * Notes, attempts, jobs and usage live in IndexedDB (localStorage fallback).
 * When the device has a Gemini key, generation runs in this browser tab and
 * talks straight to Google. Without a key the app stays in demo mode.
 */

import { DEMO_VIDEO, demoNotes } from '@/data/demo'
import { generateNotes } from './gemini'
import { kvClearAll, kvGet, kvSet, migrateLegacyMockData } from './localdb'
import { bundledLimitReached, currentApiKey, currentModel, hasApiKey, hasUserKey, useSettings } from './settings'
import {
  AppError,
  toAppError,
  type AppStats,
  type Attempt,
  type GenerateOptions,
  type Job,
  type NoteRecord,
  type PlaylistItem,
  type PlaylistMeta,
  type VideoMeta
} from './types'
import { clamp, uid } from './format'
import { parseYouTubePlaylistUrl, parseYouTubeUrl } from './youtube'
import { loadYouTubeApi } from '@/components/VideoPlayer'

const KEYS = {
  notes: 'notes',
  jobs: 'jobs',
  attempts: 'attempts',
  usage: 'usage',
  seeded: 'seeded'
} as const

interface StoredJob extends Job {
  startedAt: number
  mode: 'demo' | 'live'
  totalMs?: number
}

const activeJobs = new Map<string, AbortController>()
let initPromise: Promise<void> | null = null

function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await migrateLegacyMockData()
      const seeded = await kvGet<boolean>(KEYS.seeded, false)
      if (seeded) return
      const notes = await kvGet<NoteRecord[]>(KEYS.notes, [])
      if (!notes.length) {
        const note: NoteRecord = {
          id: 'mock_seed_photosynthesis',
          videoId: DEMO_VIDEO.videoId,
          data: {
            ...demoNotes('hinglish', 'detailed', 10),
            createdAt: new Date(Date.now() - 2 * 86400000).toISOString()
          },
          createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
          origin: 'local'
        }
        await kvSet(KEYS.notes, [note])
      }
      await kvSet(KEYS.seeded, true)
    })()
  }
  return initPromise
}

async function allNotes(): Promise<NoteRecord[]> {
  return kvGet<NoteRecord[]>(KEYS.notes, [])
}

async function saveNotes(notes: NoteRecord[]): Promise<void> {
  await kvSet(KEYS.notes, notes)
}

async function allJobs(): Promise<StoredJob[]> {
  return kvGet<StoredJob[]>(KEYS.jobs, [])
}

async function persistJob(job: StoredJob): Promise<void> {
  const jobs = await allJobs()
  const idx = jobs.findIndex((j) => j.id === job.id)
  if (idx >= 0) jobs[idx] = job
  else jobs.unshift(job)
  await kvSet(KEYS.jobs, jobs.slice(0, 30))
}

async function readJob(jobId: string): Promise<StoredJob> {
  const job = (await allJobs()).find((j) => j.id === jobId)
  if (!job) throw new AppError('UNKNOWN', 'Job not found')
  return job
}

async function usage(): Promise<{ day: string; count: number }> {
  const today = dayKey()
  const value = await kvGet<{ day: string; count: number }>(KEYS.usage, { day: today, count: 0 })
  return value.day === today ? value : { day: today, count: 0 }
}

async function bumpUsage(): Promise<void> {
  const value = await usage()
  await kvSet(KEYS.usage, { day: value.day, count: value.count + 1 })
}

function demoMeta(videoId: string, startAt?: number): VideoMeta {
  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title: DEMO_VIDEO.title.en,
    channel: DEMO_VIDEO.channel,
    thumbnail: DEMO_VIDEO.thumbnail,
    durationSec: DEMO_VIDEO.durationSec,
    isLive: false,
    captions: true,
    startAt
  }
}

interface OEmbed {
  title?: string
  author_name?: string
  thumbnail_url?: string
}

async function fetchMeta(rawUrl: string): Promise<VideoMeta> {
  const parsed = parseYouTubeUrl(rawUrl)
  if (!parsed) {
    throw new AppError(/youtu\.?be/i.test(rawUrl) ? 'INVALID_URL' : 'NOT_YOUTUBE')
  }

  // Demo mode always previews the sample lecture, so the sample notes make sense.
  if (!hasApiKey()) return demoMeta(parsed.videoId, parsed.start)

  const watch = `https://www.youtube.com/watch?v=${parsed.videoId}`
  const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(watch)}&format=json`

  let data: OEmbed | null = null
  try {
    const res = await fetch(oembed)
    if (res.status === 404 || res.status === 401 || res.status === 403) {
      throw new AppError('UNAVAILABLE')
    }
    if (res.ok) data = (await res.json()) as OEmbed
  } catch (err) {
    if (err instanceof AppError) throw err
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new AppError('NETWORK', 'You are offline')
    }
    // oEmbed can be blocked by CORS on some WebViews. The video can still be
    // generated, so keep going with a placeholder title.
    data = null
  }

  return {
    videoId: parsed.videoId,
    url: watch,
    title: (data?.title ?? '').trim() || 'YouTube video',
    channel: (data?.author_name ?? '').trim(),
    thumbnail: `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`,
    durationSec: 0,
    isLive: false,
    captions: null,
    startAt: parsed.start
  }
}

async function fetchPlaylistVideoIds(playlistId: string): Promise<string[]> {
  if (typeof document === 'undefined') return []
  const YT = await loadYouTubeApi()
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;'
  document.body.appendChild(host)

  return new Promise<string[]>((resolve, reject) => {
    let settled = false
    let player: YTPlayer | null = null
    const cleanup = () => {
      try {
        player?.destroy()
      } catch {
        /* ignore */
      }
      host.remove()
    }
    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      reject(new AppError('UNAVAILABLE', 'Could not load playlist'))
    }, 10_000)

    const finish = (ids: string[]) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      cleanup()
      resolve(ids)
    }

    try {
      player = new YT.Player(host, {
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          listType: 'playlist',
          list: playlistId,
          origin: window.location.origin
        },
        events: {
          onReady: (e) => {
            const ids = e.target.getPlaylist?.()
            if (Array.isArray(ids) && ids.length) finish(ids)
          },
          onStateChange: (e) => {
            const ids = e.target.getPlaylist?.()
            if (Array.isArray(ids) && ids.length) finish(ids)
          },
          onError: () => {
            if (!settled) {
              settled = true
              window.clearTimeout(timer)
              cleanup()
              reject(new AppError('UNAVAILABLE', 'Playlist is private or unavailable'))
            }
          }
        }
      })
    } catch {
      window.clearTimeout(timer)
      cleanup()
      reject(new AppError('UNAVAILABLE', 'Could not load playlist'))
    }
  })
}

async function fetchPlaylist(rawUrl: string): Promise<PlaylistMeta> {
  const parsed = parseYouTubePlaylistUrl(rawUrl)
  if (!parsed) throw new AppError('INVALID_URL')

  if (!hasApiKey()) {
    return {
      playlistId: parsed.playlistId,
      title: 'Demo Study Playlist',
      channel: DEMO_VIDEO.channel,
      items: [
        {
          videoId: DEMO_VIDEO.videoId,
          title: DEMO_VIDEO.title.en,
          channel: DEMO_VIDEO.channel,
          thumbnail: DEMO_VIDEO.thumbnail,
          index: 1
        }
      ]
    }
  }

  let playlistTitle = 'YouTube Playlist'
  let playlistChannel = ''
  try {
    const plUrl = `https://www.youtube.com/playlist?list=${parsed.playlistId}`
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(plUrl)}&format=json`)
    if (res.ok) {
      const data = (await res.json()) as OEmbed
      if (data.title?.trim()) playlistTitle = data.title.trim()
      if (data.author_name?.trim()) playlistChannel = data.author_name.trim()
    }
  } catch {
    /* ignore oEmbed failure */
  }

  const ids = await fetchPlaylistVideoIds(parsed.playlistId)
  if (!ids.length) throw new AppError('UNAVAILABLE', 'Playlist has no playable videos')

  const slice = ids.slice(0, 30)
  const items: PlaylistItem[] = await Promise.all(
    slice.map(async (videoId, idx) => {
      let title = `Lecture ${idx + 1}`
      let channel = playlistChannel
      try {
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
        )
        if (res.ok) {
          const data = (await res.json()) as OEmbed
          if (data.title?.trim()) title = data.title.trim()
          if (data.author_name?.trim()) channel = data.author_name.trim()
        }
      } catch {
        /* ignore */
      }
      return {
        videoId,
        title,
        channel,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        index: idx + 1
      }
    })
  )

  return {
    playlistId: parsed.playlistId,
    title: playlistTitle,
    channel: playlistChannel || undefined,
    items
  }
}

async function findCached(videoId: string, options: GenerateOptions): Promise<NoteRecord | undefined> {
  const notes = await allNotes()
  return notes.find(
    (note) =>
      note.videoId === videoId &&
      note.data.language === options.language &&
      note.data.style === options.style &&
      (options.mcqCount === 'auto'
        ? note.id.endsWith('_auto')
        : note.data.mcqs.length >= options.mcqCount)
  )
}

/* ------------------------------------------------------------------ */
/*  Demo job (no API key)                                              */
/* ------------------------------------------------------------------ */

function computeDemoJob(job: StoredJob): StoredJob {
  if (job.status === 'cancelled' || job.status === 'error' || job.status === 'done') return job
  const elapsed = Date.now() - job.startedAt
  const totalMs = Math.max(1, job.totalMs ?? 3400)
  const p = clamp(elapsed / totalMs, 0, 1)
  const stage: Job['stage'] = p < 0.12 ? 'transcript' : p < 0.7 ? 'notes' : p < 0.86 ? 'summary' : p < 0.96 ? 'mcqs' : p < 1 ? 'pdf' : 'done'
  const next: StoredJob = {
    ...job,
    stage,
    doneChunks: stage === 'transcript' ? 0 : 1,
    progress: Math.round(p * 100),
    etaSec: p >= 1 ? 0 : Math.max(1, Math.ceil((totalMs - elapsed) / 1000)),
    status: p >= 1 ? 'done' : 'running',
    transcriptSource: 'mock'
  }
  if (p >= 1) next.notesId = `mock_${job.videoId}_${job.options.language}_${job.options.style}_${job.options.mcqCount}`
  return next
}

async function finishDemoJob(job: StoredJob): Promise<StoredJob> {
  if (job.status !== 'done' || !job.notesId) return job
  const notes = await allNotes()
  if (!notes.some((n) => n.id === job.notesId)) {
    const data = { ...demoNotes(job.options.language, job.options.style, job.options.mcqCount) }
    data.title = DEMO_VIDEO.title[job.options.language] ?? job.title
    data.thumbnail = DEMO_VIDEO.thumbnail
    data.durationSec = DEMO_VIDEO.durationSec
    const record: NoteRecord = {
      id: job.notesId,
      videoId: job.videoId,
      data,
      createdAt: new Date().toISOString(),
      origin: 'local'
    }
    await saveNotes([record, ...notes])
    await bumpUsage()
  }
  return job
}

async function startDemoJob(meta: VideoMeta, options: GenerateOptions): Promise<{ jobId: string }> {
  const id = `job_${uid('d')}`
  const job: StoredJob = {
    id,
    videoId: meta.videoId,
    title: meta.title,
    channel: meta.channel,
    thumbnail: meta.thumbnail,
    durationSec: meta.durationSec,
    options,
    status: 'running',
    stage: 'transcript',
    progress: 0,
    doneChunks: 0,
    totalChunks: 1,
    etaSec: 4,
    createdAt: new Date().toISOString(),
    startedAt: Date.now(),
    mode: 'demo',
    totalMs: 3400,
    transcriptSource: 'mock'
  }
  await persistJob(job)
  return { jobId: id }
}

/* ------------------------------------------------------------------ */
/*  Live job (user's Gemini key)                                       */
/* ------------------------------------------------------------------ */

async function runLiveJob(job: StoredJob, url: string, apiKey: string, model: string, controller: AbortController): Promise<void> {
  let current = job
  let progress = 8
  const timer = window.setInterval(() => {
    progress = Math.min(87, progress + Math.max(1, Math.round((92 - progress) * 0.1)))
    current = { ...current, stage: progress < 14 ? 'transcript' : 'notes', progress }
    void persistJob(current)
  }, 1200)

  try {
    const notes = await generateNotes({
      videoId: job.videoId,
      url,
      videoTitle: job.title,
      channel: job.channel ?? '',
      durationSec: job.durationSec,
      language: job.options.language,
      style: job.options.style,
      mcqCount: job.options.mcqCount,
      apiKey,
      model,
      signal: controller.signal,
      onModel: () => {
        current = { ...current, stage: 'notes', progress: Math.max(current.progress, 16) }
        void persistJob(current)
      }
    })

    window.clearInterval(timer)
    if (controller.signal.aborted) return

    current = { ...current, stage: 'mcqs', progress: 92 }
    await persistJob(current)

    const record: NoteRecord = {
      id: `nt_${job.videoId}_${job.options.language}_${job.options.style}_${job.options.mcqCount}`,
      videoId: job.videoId,
      data: notes,
      createdAt: new Date().toISOString(),
      origin: 'local'
    }
    const notesList = await allNotes()
    await saveNotes([record, ...notesList.filter((n) => n.id !== record.id)])
    await bumpUsage()
    if (!apiKey.trim()) useSettings.getState().recordBundledUse()

    current = {
      ...current,
      status: 'done',
      stage: 'done',
      progress: 100,
      etaSec: 0,
      doneChunks: 1,
      notesId: record.id,
      transcriptSource: 'gemini',
      errorMessage: undefined
    }
    await persistJob(current)
  } catch (err) {
    window.clearInterval(timer)
    if (controller.signal.aborted) {
      await persistJob({ ...current, status: 'cancelled', etaSec: null })
      return
    }
    const appError = toAppError(err)
    await persistJob({
      ...current,
      status: 'error',
      errorCode: appError.code,
      errorMessage: appError.message,
      etaSec: null
    })
  } finally {
    activeJobs.delete(job.id)
  }
}

/* ------------------------------------------------------------------ */
/*  Public API                                                         */
/* ------------------------------------------------------------------ */

export const api = {
  async getMeta(rawUrl: string): Promise<VideoMeta> {
    await ensureInit()
    return fetchMeta(rawUrl)
  },

  async getPlaylist(rawUrl: string): Promise<PlaylistMeta> {
    await ensureInit()
    return fetchPlaylist(rawUrl)
  },

  async startGeneration(input: {
    videoId: string
    url: string
    options: GenerateOptions
    meta?: VideoMeta
  }): Promise<{ jobId?: string; notesId?: string }> {
    await ensureInit()

    // Start the meta fetch immediately (or reuse the caller's copy) so it
    // overlaps the cache lookup instead of stacking after it.
    const metaPromise =
      input.meta && input.meta.videoId === input.videoId ? Promise.resolve(input.meta) : fetchMeta(input.url)
    void metaPromise.catch(() => undefined)

    const cached = await findCached(input.videoId, input.options)
    if (cached) return { notesId: cached.id }

    const meta = await metaPromise

    if (!hasApiKey()) {
      const res = await startDemoJob(meta, input.options)
      return res
    }

    // Built-in key only: enforce the per-device daily cap, then ask for a user key.
    if (!hasUserKey() && bundledLimitReached()) {
      throw new AppError('RATE_LIMITED', 'BUNDLED_LIMIT')
    }

    const id = `job_${uid('g')}`
    const job: StoredJob = {
      id,
      videoId: meta.videoId,
      title: meta.title,
      channel: meta.channel,
      thumbnail: meta.thumbnail,
      durationSec: meta.durationSec,
      options: input.options,
      status: 'running',
      stage: 'transcript',
      progress: 4,
      doneChunks: 0,
      totalChunks: 1,
      etaSec: null,
      createdAt: new Date().toISOString(),
      startedAt: Date.now(),
      mode: 'live',
      transcriptSource: 'gemini'
    }
    await persistJob(job)

    const controller = new AbortController()
    activeJobs.set(id, controller)
    void runLiveJob(job, meta.url, currentApiKey(), currentModel(), controller)
    return { jobId: id }
  },

  async getJob(jobId: string): Promise<Job> {
    await ensureInit()
    let job = await readJob(jobId)

    if (job.mode === 'demo') {
      job = await finishDemoJob(computeDemoJob(job))
      await persistJob(job)
      return job
    }

    // A page reload kills the in-flight fetch. Do not leave the UI spinning.
    if (job.status === 'running' && !activeJobs.has(jobId) && Date.now() - job.startedAt > 5000) {
      job = {
        ...job,
        status: 'error',
        errorCode: 'AI_FAILED',
        errorMessage: 'Generation stopped when the app was closed. Tap retry to start again.',
        etaSec: null
      }
      await persistJob(job)
    }
    return job
  },

  async tickJob(jobId: string): Promise<Job> {
    return api.getJob(jobId)
  },

  async cancelJob(jobId: string): Promise<Job> {
    await ensureInit()
    const job = await readJob(jobId)
    if (job.status === 'done') return job
    activeJobs.get(jobId)?.abort()
    const next: Job = { ...job, status: 'cancelled', etaSec: null }
    await persistJob(next as StoredJob)
    return next
  },

  async getNotes(id: string): Promise<NoteRecord> {
    await ensureInit()
    const note = (await allNotes()).find((n) => n.id === id)
    if (!note) throw new AppError('UNKNOWN', 'Notes not found')
    return note
  },

  async listNotes(): Promise<NoteRecord[]> {
    await ensureInit()
    return [...(await allNotes())].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async deleteNote(id: string): Promise<void> {
    await ensureInit()
    await saveNotes((await allNotes()).filter((n) => n.id !== id))
  },

  async saveAttempt(attempt: Attempt): Promise<Attempt> {
    await ensureInit()
    const saved: Attempt = { ...attempt, id: attempt.id ?? uid('att') }
    const attempts = await kvGet<Attempt[]>(KEYS.attempts, [])
    await kvSet(KEYS.attempts, [saved, ...attempts.filter((a) => a.id !== saved.id)])
    return saved
  },

  async listAttempts(): Promise<Attempt[]> {
    await ensureInit()
    return kvGet<Attempt[]>(KEYS.attempts, [])
  },

  async getAttempt(id: string): Promise<Attempt> {
    await ensureInit()
    const attempt = (await kvGet<Attempt[]>(KEYS.attempts, [])).find((a) => a.id === id)
    if (!attempt) throw new AppError('UNKNOWN', 'Attempt not found')
    return attempt
  },

  async getStats(): Promise<AppStats> {
    await ensureInit()
    const [notes, attempts] = await Promise.all([allNotes(), kvGet<Attempt[]>(KEYS.attempts, [])])
    const totals = attempts.reduce(
      (acc, a) => ({ correct: acc.correct + a.score, total: acc.total + a.total }),
      { correct: 0, total: 0 }
    )
    return {
      notes: notes.length,
      attempts: attempts.length,
      avgAccuracy: totals.total ? Math.round((totals.correct / totals.total) * 100) : null
    }
  },

  /** Kept for the Home header: a small usage counter, never a paywall. */
  async getUsage(): Promise<{ day: string; count: number }> {
    await ensureInit()
    return usage()
  }
}

/** Wipes notes, attempts, jobs and usage. Settings are cleared separately. */
export async function resetAllData(): Promise<void> {
  await kvClearAll()
  await kvSet(KEYS.seeded, true)
  activeJobs.forEach((controller) => controller.abort())
  activeJobs.clear()
}

export { DEMO_VIDEO }
