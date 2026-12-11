import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Device settings. The Gemini key never leaves this device except in the
 * header of a direct request to Google's Generative Language API.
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

interface SettingsState {
  apiKey: string
  model: string
  setApiKey: (key: string) => void
  clearApiKey: () => void
  setModel: (model: string) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      apiKey: '',
      model: DEFAULT_MODEL,
      setApiKey: (key) => set({ apiKey: key.trim() }),
      clearApiKey: () => set({ apiKey: '' }),
      setModel: (model) => set({ model })
    }),
    {
      name: 'notetube.device',
      version: 2,
      partialize: (state) => ({ apiKey: state.apiKey, model: state.model }),
      migrate: (persisted) => {
        const state = (persisted ?? {}) as Partial<SettingsState>
        const model = state.model && RETIRED[state.model] ? RETIRED[state.model] : state.model
        return { apiKey: state.apiKey ?? '', model: model || DEFAULT_MODEL } as SettingsState
      }
    }
  )
)

export function currentApiKey(): string {
  return useSettings.getState().apiKey.trim()
}

export function hasApiKey(): boolean {
  return currentApiKey().length > 10
}

export function currentModel(): string {
  return useSettings.getState().model || DEFAULT_MODEL
}
