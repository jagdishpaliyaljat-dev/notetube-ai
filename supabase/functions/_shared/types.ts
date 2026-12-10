/** Shared server-side types (mirror the client contract). */

export type NotesLang = 'hi' | 'en' | 'hinglish';
export type NotesStyle = 'detailed' | 'short';
export type JobStage = 'transcript' | 'notes' | 'summary' | 'mcqs' | 'pdf' | 'done';
export type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface GenerateOptions {
  language: NotesLang;
  style: NotesStyle;
  mcqCount: 10 | 20 | 30;
}

export interface Segment {
  start: number;
  end: number;
  text: string;
}

export interface Transcript {
  segments: Segment[];
  source: 'captions' | 'gemini' | 'asr';
  lang: string;
  fetchedAt: string;
}

export interface VideoMeta {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationSec: number;
  isLive: boolean;
  captions: boolean | null;
}

export interface Definition {
  term: string;
  meaning: string;
}

export interface Formula {
  name?: string;
  formula: string;
  note?: string;
}

export interface NoteTable {
  title?: string;
  headers: string[];
  rows: string[][];
}

/** A question the video itself asks and then answers (doubt-solving, Q&A, numericals). */
export interface VideoQuestion {
  question: string;
  answer: string;
}

export interface Section {
  heading: string;
  startTime: number;
  points: string[];
  questions?: VideoQuestion[];
  definitions?: Definition[];
  formulas?: Formula[];
  yaadRakho?: string[];
  examTip?: string;
  tables?: NoteTable[];
}

export interface Mcq {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  timestamp: number;
  difficulty?: 'easy' | 'medium' | 'hard';
}

export interface NotesData {
  schemaVersion: 1;
  videoId: string;
  title: string;
  channel?: string;
  thumbnail?: string;
  durationSec?: number;
  language: NotesLang;
  style: NotesStyle;
  overview: string;
  sections: Section[];
  summary: string[];
  mcqs: Mcq[];
  transcriptSource?: 'captions' | 'gemini' | 'asr';
  createdAt?: string;
}

export interface JobRow {
  id: string;
  user_id: string;
  video_id: string;
  url: string | null;
  language: NotesLang;
  style: NotesStyle;
  mcq_count: number;
  status: JobStatus;
  stage: JobStage;
  progress: number;
  total_chunks: number;
  done_chunks: number;
  title: string | null;
  channel: string | null;
  thumbnail: string | null;
  duration_sec: number | null;
  transcript_source: string | null;
  eta_sec: number | null;
  error_code: string | null;
  error_message: string | null;
  notes_id: string | null;
  quota_refunded: boolean;
  attempts: number;
  result: Record<string, unknown> | null;
  locked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobApi {
  id: string;
  videoId: string;
  title: string;
  channel?: string;
  thumbnail: string;
  durationSec: number;
  options: GenerateOptions;
  status: JobStatus;
  stage: JobStage;
  progress: number;
  doneChunks: number;
  totalChunks: number;
  etaSec: number | null;
  errorCode?: string;
  errorMessage?: string;
  notesId?: string;
  transcriptSource?: string;
  createdAt: string;
}
