export type UiLang = 'hi' | 'en'
export type NotesLang = 'hi' | 'en' | 'hinglish'
export type NotesStyle = 'detailed' | 'short'
export type ThemePref = 'light' | 'dark' | 'system'

export type ErrorCode =
  | 'INVALID_URL'
  | 'NOT_YOUTUBE'
  | 'PRIVATE_VIDEO'
  | 'LIVE_STREAM'
  | 'UNAVAILABLE'
  | 'NO_TRANSCRIPT'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'AI_FAILED'
  | 'PDF_FAILED'
  | 'AUTH_REQUIRED'
  | 'API_KEY_INVALID'
  | 'NETWORK'
  | 'UNKNOWN'

export class AppError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode, message?: string) {
    super(message || code)
    this.name = 'AppError'
    this.code = code
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err
  const msg = err instanceof Error ? err.message : String(err ?? '')
  const known = /INVALID_URL|NOT_YOUTUBE|PRIVATE_VIDEO|LIVE_STREAM|UNAVAILABLE|NO_TRANSCRIPT|QUOTA_EXCEEDED|RATE_LIMITED|AI_FAILED|PDF_FAILED|AUTH_REQUIRED|API_KEY_INVALID/.exec(msg)
  if (known) return new AppError(known[0] as ErrorCode, msg)
  if (/fetch|network|Failed to send|Load failed|offline/i.test(msg)) return new AppError('NETWORK', msg)
  return new AppError('UNKNOWN', msg)
}

export interface Definition {
  term: string
  meaning: string
}

export interface Formula {
  name?: string
  formula: string
  note?: string
}

export interface NoteTable {
  title?: string
  headers: string[]
  rows: string[][]
}

export interface SubSection {
  heading: string
  startTime?: number
  points: string[]
}

/** A question the video itself asks and answers (doubt-solving, Q&A, numericals). */
export interface VideoQuestion {
  question: string
  answer: string
}

export interface SectionVisual {
  kind: 'flow' | 'cycle' | 'compare' | 'points'
  title?: string
  steps: string[]
}

export interface Section {
  heading: string
  startTime: number
  points: string[]
  questions?: VideoQuestion[]
  definitions?: Definition[]
  formulas?: Formula[]
  yaadRakho?: string[]
  examTip?: string
  tables?: NoteTable[]
  subsections?: SubSection[]
  visual?: SectionVisual
}

export type Difficulty = 'easy' | 'medium' | 'hard'

export interface Mcq {
  question: string
  options: [string, string, string, string] | string[]
  correctIndex: number
  explanation: string
  timestamp: number
  difficulty?: Difficulty
}

export interface NotesData {
  schemaVersion: 1
  videoId: string
  title: string
  channel?: string
  thumbnail?: string
  durationSec?: number
  language: NotesLang
  style: NotesStyle
  overview: string
  sections: Section[]
  summary: string[]
  mcqs: Mcq[]
  transcriptSource?: 'captions' | 'gemini' | 'asr' | 'mock'
  createdAt?: string
}

export interface NoteRecord {
  id: string
  videoId: string
  data: NotesData
  createdAt: string
  updatedAt?: string
  origin: 'local' | 'cloud'
}

export interface VideoMeta {
  videoId: string
  url: string
  title: string
  channel: string
  thumbnail: string
  durationSec: number
  isLive: boolean
  captions: boolean | null
  startAt?: number
}

export interface PlaylistItem {
  videoId: string
  title: string
  channel?: string
  thumbnail: string
  index: number
}

export interface PlaylistMeta {
  playlistId: string
  title: string
  channel?: string
  items: PlaylistItem[]
}

export type JobStage = 'transcript' | 'notes' | 'summary' | 'mcqs' | 'pdf' | 'done'
export type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled'

export type McqCountPref = number | 'auto'

export interface GenerateOptions {
  language: NotesLang
  style: NotesStyle
  mcqCount: McqCountPref
}

export interface Job {
  id: string
  videoId: string
  title: string
  channel?: string
  thumbnail: string
  durationSec: number
  options: GenerateOptions
  status: JobStatus
  stage: JobStage
  progress: number
  doneChunks: number
  totalChunks: number
  etaSec: number | null
  errorCode?: ErrorCode
  errorMessage?: string
  notesId?: string
  transcriptSource?: 'captions' | 'gemini' | 'asr' | 'mock'
  createdAt: string
}

export interface Attempt {
  id?: string
  notesId: string
  score: number
  total: number
  answers: (number | null)[]
  wrong: number[]
  durationSec: number
  createdAt: string
  /** Original indices in notes.mcqs; absent means 0..total-1. */
  questionIndices?: number[]
}

export interface Quota {
  limit: number
  used: number
  remaining: number
}

export interface Profile {
  id: string
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  isAnonymous: boolean
}

export interface AppStats {
  notes: number
  attempts: number
  avgAccuracy: number | null
}
