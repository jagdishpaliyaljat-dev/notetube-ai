import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Device settings. Gemini keys never leave this device except in the header
 * of a direct request to Google's Generative Language API.
 *
 * Multiple keys are supported with automatic rotation: requests start with
 * the active key, and when its quota/limit is exhausted (429) or the key is
 * rejected, the next saved key is tried automatically.
 */
export const DEFAULT_MODEL = 'gemini-3.5-flash'

export const MODEL_OPTIONS = [
  { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash · recommended' },
  { value: 'gemini-flash-latest', label: 'Gemini Flash · always latest' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite · cheapest' },
  { value: 'gemini-pro-latest', label: 'Gemini Pro · best quality' }
] as const

const RETIRED: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-3.5-flash',
  'gemini-2.5-pro': 'gemini-pro-latest',
  'gemini-2.0-flash': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash-lite': 'gemini-3.5-flash-lite'
}

/** Per-device daily cap for generations served by the built-in key. */
export const BUNDLED_DAILY_LIMIT = 3

interface SettingsState {
  apiKeys: string[]
  activeKeyIndex: number
  model: string
  bundledUsageDate: string
  bundledUsageCount: number
  recordBundledUse: () => void
  addApiKey: (key: string) => boolean
  removeApiKey: (index: number) => void
  clearApiKeys: () => void
  setActiveKeyIndex: (index: number) => void
  setActiveKeyValue: (key: string) => void
  setModel: (model: string) => void
}

function todayKey(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Built-in Gemini key shipped inside the app build (injected at build time
 * from the VITE_BUNDLED_GEMINI_KEY env var / CI secret, never committed).
 * Lets every installed copy generate notes without the user adding a key;
 * user keys always take priority in the rotation order.
 */
export function bundledApiKey(): string {
  return (import.meta.env.VITE_BUNDLED_GEMINI_KEY ?? '').trim()
}

const migrateModel = (model?: string): string =>
  (model && RETIRED[model] ? RETIRED[model] : model) || DEFAULT_MODEL

/** Rotation order: active key first, then the rest in saved order. */
export function rotatedKeys(keys: string[], activeIndex: number): string[] {
  const clean = keys.map((k) => k.trim()).filter(Boolean)
  const unique = [...new Set(clean)]
  if (!unique.length) return []
  const start = Math.min(Math.max(0, activeIndex), unique.length - 1)
  return [...unique.slice(start), ...unique.slice(0, start)]
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      apiKeys: [],
      activeKeyIndex: 0,
      model: DEFAULT_MODEL,
      bundledUsageDate: todayKey(),
      bundledUsageCount: 0,
      recordBundledUse: () =>
        set((state) => {
          const today = todayKey()
          return state.bundledUsageDate === today
            ? { bundledUsageCount: state.bundledUsageCount + 1 }
            : { bundledUsageDate: today, bundledUsageCount: 1 }
        }),
      addApiKey: (key) => {
        const value = key.trim()
        if (!value) return false
        const { apiKeys } = get()
        if (apiKeys.some((k) => k.trim() === value)) {
          set({ activeKeyIndex: apiKeys.findIndex((k) => k.trim() === value) })
          return false
        }
        set({ apiKeys: [...apiKeys, value], activeKeyIndex: apiKeys.length })
        return true
      },
      removeApiKey: (index) => {
        const { apiKeys, activeKeyIndex } = get()
        if (index < 0 || index >= apiKeys.length) return
        const next = apiKeys.filter((_, i) => i !== index)
        const nextActive =
          next.length === 0 ? 0 : index < activeKeyIndex ? activeKeyIndex - 1 : Math.min(activeKeyIndex, next.length - 1)
        set({ apiKeys: next, activeKeyIndex: nextActive })
      },
      clearApiKeys: () => set({ apiKeys: [], activeKeyIndex: 0 }),
      setActiveKeyIndex: (index) => {
        const len = get().apiKeys.length
        set({ activeKeyIndex: len ? Math.min(Math.max(0, index), len - 1) : 0 })
      },
      setActiveKeyValue: (key) => {
        const idx = get().apiKeys.findIndex((k) => k.trim() === key.trim())
        if (idx >= 0) set({ activeKeyIndex: idx })
      },
      setModel: (model) => set({ model })
    }),
    {
      name: 'notetube.device',
      version: 4,
      partialize: (state) => ({
        apiKeys: state.apiKeys,
        activeKeyIndex: state.activeKeyIndex,
        model: state.model,
        bundledUsageDate: state.bundledUsageDate,
        bundledUsageCount: state.bundledUsageCount
      }),
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Record<string, unknown>
        const model = migrateModel(typeof state.model === 'string' ? state.model : undefined)
        const usage = {
          bundledUsageDate: typeof state.bundledUsageDate === 'string' ? state.bundledUsageDate : todayKey(),
          bundledUsageCount: typeof state.bundledUsageCount === 'number' ? state.bundledUsageCount : 0
        }
        if (version >= 3 && Array.isArray(state.apiKeys)) {
          const apiKeys = (state.apiKeys as unknown[]).filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          const active = typeof state.activeKeyIndex === 'number' ? state.activeKeyIndex : 0
          return {
            apiKeys,
            activeKeyIndex: apiKeys.length ? Math.min(Math.max(0, active), apiKeys.length - 1) : 0,
            model,
            ...usage
          } as SettingsState
        }
        // v1/v2 single-key shape -> one-element list.
        const legacy = typeof state.apiKey === 'string' ? state.apiKey.trim() : ''
        return {
          apiKeys: legacy ? [legacy] : [],
          activeKeyIndex: 0,
          model,
          ...usage
        } as SettingsState
      }
    }
  )
)

/** The currently active key (rotation start). */
export function currentApiKey(): string {
  const { apiKeys, activeKeyIndex } = useSettings.getState()
  return (apiKeys[Math.min(activeKeyIndex, Math.max(0, apiKeys.length - 1))] ?? '').trim()
}

/** All saved keys in rotation order, starting with the preferred/active key. The built-in key (if shipped) is appended last as fallback. */
export function currentApiKeys(preferred?: string): string[] {
  const { apiKeys, activeKeyIndex } = useSettings.getState()
  const ordered = rotatedKeys(apiKeys, activeKeyIndex)
  const base = !preferred?.trim() ? ordered : [preferred.trim(), ...ordered.filter((k) => k !== preferred.trim())]
  const bundled = bundledApiKey()
  if (bundled && !base.includes(bundled)) base.push(bundled)
  return base
}

export function hasApiKey(): boolean {
  return currentApiKeys().some((k) => k.length > 10)
}

/** True only when the user saved at least one key of their own. */
export function hasUserKey(): boolean {
  return useSettings.getState().apiKeys.some((k) => k.trim().length > 10)
}

/** True when generation can run live: a user key exists or the build ships a built-in key. */
export function hasUsableKey(): boolean {
  return hasApiKey()
}

export function bundledUsesToday(): number {
  const { bundledUsageDate, bundledUsageCount } = useSettings.getState()
  return bundledUsageDate === todayKey() ? bundledUsageCount : 0
}

/** Pure helper so components can subscribe to just the derived numbers. */
export function bundledStatsFor(date: string, count: number): { used: number; reached: boolean } {
  const used = date === todayKey() ? count : 0
  return { used, reached: bundledApiKey().length > 0 && used >= BUNDLED_DAILY_LIMIT }
}

export function bundledLimitReached(): boolean {
  const { bundledUsageDate, bundledUsageCount } = useSettings.getState()
  return bundledStatsFor(bundledUsageDate, bundledUsageCount).reached
}

export function currentModel(): string {
  return useSettings.getState().model || DEFAULT_MODEL
}
