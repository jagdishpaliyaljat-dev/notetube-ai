import { beforeAll, describe, expect, it } from 'vitest'

/** Minimal localStorage so the local API and settings store can run under Node. */
class MemoryStorage implements Storage {
  private data = new Map<string, string>()

  get length(): number {
    return this.data.size
  }

  clear(): void {
    this.data.clear()
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.data.delete(key)
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value))
  }
}

type ApiModule = typeof import('./api')

let api: ApiModule['api']
let resetAllData: ApiModule['resetAllData']

beforeAll(async () => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true
  })
  ;({ api, resetAllData } = await import('./api'))
})

describe('local API contract', () => {
  it('seeds one demo note on first use', async () => {
    const notes = await api.listNotes()
    expect(notes[0]?.id).toBe('mock_seed_photosynthesis')
    await expect(api.getNotes(notes[0].id)).resolves.toMatchObject({ origin: 'local' })
  })

  it('returns the cached demo note instead of starting a new job', async () => {
    const res = await api.startGeneration({
      videoId: 'sQK3Yr4Sc_k',
      url: 'https://www.youtube.com/watch?v=sQK3Yr4Sc_k',
      options: { language: 'hinglish', style: 'detailed', mcqCount: 10 }
    })
    expect(res).toEqual({ notesId: 'mock_seed_photosynthesis' })
  })

  it('runs the demo job and can cancel it', async () => {
    const res = await api.startGeneration({
      videoId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      options: { language: 'hi', style: 'short', mcqCount: 20 }
    })
    expect(res.jobId).toBeTruthy()
    const job = await api.getJob(res.jobId as string)
    expect(job.status).toBe('running')
    const cancelled = await api.cancelJob(res.jobId as string)
    expect(cancelled.status).toBe('cancelled')
  })

  it('stores attempts and computes stats on the device', async () => {
    const saved = await api.saveAttempt({
      notesId: 'mock_seed_photosynthesis',
      score: 8,
      total: 10,
      answers: [],
      wrong: [1, 4],
      durationSec: 120,
      createdAt: new Date().toISOString()
    })
    expect(saved.id).toBeTruthy()
    expect(await api.listAttempts()).toHaveLength(1)
    const stats = await api.getStats()
    expect(stats.attempts).toBe(1)
    expect(stats.avgAccuracy).toBe(80)
  })

  it('erases device data without reseeding the demo library', async () => {
    await resetAllData()
    expect(await api.listNotes()).toEqual([])
    expect(await api.listAttempts()).toEqual([])
  })
})
