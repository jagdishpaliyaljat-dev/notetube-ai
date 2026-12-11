/**
 * Device-only key/value store.
 *
 * Everything NoteTube keeps (notes, attempts, jobs, usage) lives here, never on
 * a server. IndexedDB is the primary store because a library of notes can grow
 * past the ~5 MB localStorage cap. When IndexedDB is unavailable (older WebViews,
 * private mode, unit tests) it falls back to localStorage with the same keys.
 */

const DB_NAME = 'notetube-device'
const DB_VERSION = 1
const STORE = 'kv'
const LS_PREFIX = 'nt.local.'

const LEGACY_KEYS = {
  notes: 'nt.mock.notes',
  jobs: 'nt.mock.jobs',
  attempts: 'nt.mock.attempts',
  usage: 'nt.mock.usage',
  seeded: 'nt.mock.seeded.v1'
} as const

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve) => {
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      resolve(null)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
  return dbPromise
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value))
  } catch {
    /* storage full / private mode */
  }
}

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb()
  if (db) {
    try {
      const value = await new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).get(key)
        req.onsuccess = () => resolve(req.result as T | undefined)
        req.onerror = () => reject(req.error)
      })
      if (value !== undefined) return value
    } catch {
      /* fall through to localStorage */
    }
  }
  return readLocal(key, fallback)
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(value, key)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
      return
    } catch {
      /* fall through to localStorage */
    }
  }
  writeLocal(key, value)
}

export async function kvRemove(key: string): Promise<void> {
  const db = await openDb()
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).delete(key)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      /* ignore */
    }
  }
  try {
    localStorage.removeItem(LS_PREFIX + key)
  } catch {
    /* ignore */
  }
}

export async function kvClearAll(): Promise<void> {
  const db = await openDb()
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      /* ignore */
    }
  }
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i)
      if (key === null) continue
      const legacy: string[] = Object.values(LEGACY_KEYS)
      if (key.startsWith(LS_PREFIX) || legacy.includes(key)) localStorage.removeItem(key)
    }
  } catch {
    /* ignore */
  }
}

/** Reads a legacy mock key once, so an update never loses notes from the old build. */
function readLegacy<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export async function migrateLegacyMockData(): Promise<void> {
  const already = await kvGet<boolean>('migrated.v2', false)
  if (already) return

  const notes = await kvGet<unknown[]>('notes', [])
  if (!notes.length) {
    const legacyNotes = readLegacy<unknown[]>(LEGACY_KEYS.notes)
    if (Array.isArray(legacyNotes) && legacyNotes.length) await kvSet('notes', legacyNotes)
  }

  const attempts = await kvGet<unknown[]>('attempts', [])
  if (!attempts.length) {
    const legacyAttempts = readLegacy<unknown[]>(LEGACY_KEYS.attempts)
    if (Array.isArray(legacyAttempts) && legacyAttempts.length) await kvSet('attempts', legacyAttempts)
  }

  const legacySeeded = readLegacy<boolean | string>(LEGACY_KEYS.seeded)
  if (legacySeeded) await kvSet('seeded', true)

  const legacyUsage = readLegacy<{ day: string; count: number }>(LEGACY_KEYS.usage)
  if (legacyUsage?.day) await kvSet('usage', legacyUsage)

  await kvSet('migrated.v2', true)
}

export function storageLabel(): string {
  return typeof indexedDB === 'undefined' ? 'localStorage' : 'IndexedDB'
}
