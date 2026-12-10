import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { NotesLang, NotesStyle, ThemePref, UiLang } from '@/lib/types'

interface PrefsState {
  uiLang: UiLang
  notesLang: NotesLang
  style: NotesStyle
  mcqCount: 10 | 20 | 30
  theme: ThemePref
  timer: boolean
  setUiLang: (v: UiLang) => void
  setNotesLang: (v: NotesLang) => void
  setStyle: (v: NotesStyle) => void
  setMcqCount: (v: 10 | 20 | 30) => void
  setTheme: (v: ThemePref) => void
  setTimer: (v: boolean) => void
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      uiLang: 'hi',
      notesLang: 'hinglish',
      style: 'detailed',
      mcqCount: 10,
      theme: 'system',
      timer: false,
      setUiLang: (v) => set({ uiLang: v }),
      setNotesLang: (v) => set({ notesLang: v }),
      setStyle: (v) => set({ style: v }),
      setMcqCount: (v) => set({ mcqCount: v }),
      setTheme: (v) => set({ theme: v }),
      setTimer: (v) => set({ timer: v })
    }),
    { name: 'notetube.prefs', version: 1 }
  )
)

export function applyTheme(theme: ThemePref): void {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true
  const dark = theme === 'dark' || (theme === 'system' && prefersDark)
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#08080c' : '#f5f5f8')
}
