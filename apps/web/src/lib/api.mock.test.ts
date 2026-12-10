import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

/** Minimal localStorage so the real mock API can run under Node. */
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

beforeAll(async () => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true
  })
  ;({ api } = await import('./api'))
})

beforeEach(() => {
  localStorage.clear()
})

describe('mock API contract', () => {
  it('seeds the demo note and falls back to browser print for PDFs', async () => {
    const notes = await api.listNotes()
    expect(notes[0]?.id).toBe('mock_seed_photosynthesis')
    await expect(api.generatePdf(notes[0].id)).resolves.toEqual({ url: null, usePrint: true })
  })

  it('returns the cached demo note instead of starting a new job', async () => {
    const res = await api.startGeneration({
      videoId: 'sQK3Yr4Sc_k',
      url: 'https://www.youtube.com/watch?v=sQK3Yr4Sc_k',
      options: { language: 'hinglish', style: 'detailed', mcqCount: 10 }
    })
    expect(res).toEqual({ notesId: 'mock_seed_photosynthesis' })
  })

  it('consumes one quota unit when starting a new job', async () => {
    const res = await api.startGeneration({
      videoId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      options: { language: 'hi', style: 'short', mcqCount: 20 }
    })
    expect(res.jobId).toBeTruthy()
    const quota = await api.getQuota()
    expect(quota).toMatchObject({ limit: 3, used: 1, remaining: 2 })
  })
})
