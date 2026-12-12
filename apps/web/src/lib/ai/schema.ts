/** Normalize/sanitize AI output into the strict NotesData contract. */

import { AppError } from '@/lib/types'
import type {
  Definition,
  Formula,
  Mcq,
  McqCountPref,
  NoteTable,
  NotesData,
  NotesLang,
  NotesStyle,
  Section,
  VideoQuestion
} from '@/lib/types'

type Json = Record<string, unknown>

const clean = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .replace(/\*\*|__|`/g, '')
        .replace(/^[-•*]\s+/, '')
        .replace(/\s+/g, ' ')
        .trim()
    : ''

const strList = (value: unknown, max: number): string[] => {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const item of value) {
    const text = clean(item)
    if (text.length < 2) continue
    if (out.some((x) => x.toLowerCase() === text.toLowerCase())) continue
    out.push(text)
    if (out.length >= max) break
  }
  return out
}

const clamp = (n: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(n) ? n : min))

export function normalizeSections(
  raw: unknown,
  opts: { durationSec: number; fallbackStart: number; maxPoints: number }
): { sections: Section[]; revision: string[] } {
  const obj = (raw ?? {}) as Json
  const list = Array.isArray(raw) ? raw : Array.isArray(obj.sections) ? obj.sections : []
  const sections: Section[] = []

  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const s = item as Json
    const heading = clean(s.heading).slice(0, 160)
    if (!heading) continue
    const startTime = Math.round(clamp(Number(s.startTime), 0, opts.durationSec || 86_400))
    const points = strList(s.points, opts.maxPoints)

    const questions: VideoQuestion[] = []
    if (Array.isArray(s.questions)) {
      for (const rawQuestion of s.questions.slice(0, 15)) {
        const q = rawQuestion as Json
        const question = clean(q?.question).slice(0, 500)
        const answer = clean(q?.answer).slice(0, 800)
        if (question.length < 8 || answer.length < 2) continue
        if (questions.some((entry) => entry.question.toLowerCase() === question.toLowerCase())) continue
        questions.push({ question, answer })
      }
    }

    // A pure doubt-solving video can have questions with no separate bullets.
    if (!points.length && !questions.length) continue

    const definitions: Definition[] = []
    if (Array.isArray(s.definitions)) {
      for (const rawDef of s.definitions.slice(0, 8)) {
        const d = rawDef as Json
        const term = clean(d?.term).slice(0, 100)
        const meaning = clean(d?.meaning).slice(0, 400)
        if (term && meaning) definitions.push({ term, meaning })
      }
    }

    const formulas: Formula[] = []
    if (Array.isArray(s.formulas)) {
      for (const rawFormula of s.formulas.slice(0, 6)) {
        const f = rawFormula as Json
        const formula = clean(f?.formula).slice(0, 300)
        if (!formula) continue
        const entry: Formula = { formula }
        const name = clean(f?.name).slice(0, 100)
        const note = clean(f?.note).slice(0, 240)
        if (name) entry.name = name
        if (note) entry.note = note
        formulas.push(entry)
      }
    }

    const tables: NoteTable[] = []
    if (Array.isArray(s.tables)) {
      for (const rawTable of s.tables.slice(0, 2)) {
        const tableRaw = rawTable as Json
        const headers = strList(tableRaw?.headers, 6)
        if (headers.length < 2) continue
        const rows: string[][] = []
        if (Array.isArray(tableRaw?.rows)) {
          for (const rawRow of tableRaw.rows.slice(0, 12)) {
            if (!Array.isArray(rawRow)) continue
            const row = headers.map((_, i) => clean(rawRow[i]).slice(0, 200))
            if (row.some((cell) => cell.length > 0)) rows.push(row)
          }
        }
        if (!rows.length) continue
        const table: NoteTable = { headers, rows }
        const title = clean(tableRaw?.title).slice(0, 120)
        if (title) table.title = title
        tables.push(table)
      }
    }

    const section: Section = {
      heading,
      startTime: Number.isFinite(Number(s.startTime)) ? startTime : Math.round(opts.fallbackStart),
      points
    }
    if (questions.length) section.questions = questions
    if (definitions.length) section.definitions = definitions
    if (formulas.length) section.formulas = formulas
    const yaadRakho = strList(s.yaadRakho, 4)
    if (yaadRakho.length) section.yaadRakho = yaadRakho
    const examTip = clean(s.examTip).slice(0, 320)
    if (examTip.length > 8) section.examTip = examTip
    if (tables.length) section.tables = tables

    const rawVisual = s.visual
    if (rawVisual && typeof rawVisual === 'object') {
      const v = rawVisual as Json
      const kind = clean(v.kind).toLowerCase()
      const allowed = ['flow', 'cycle', 'compare', 'points'] as const
      if ((allowed as readonly string[]).includes(kind)) {
        const steps = strList(v.steps, 6).slice(0, 6)
        if (steps.length >= 2) {
          section.visual = {
            kind: kind as 'flow' | 'cycle' | 'compare' | 'points',
            steps
          }
          const vTitle = clean(v.title).slice(0, 120)
          if (vTitle) section.visual.title = vTitle
        }
      }
    }

    sections.push(section)
  }

  sections.sort((a, b) => a.startTime - b.startTime)
  const revision = strList((obj as Json).revision, 8)
  return { sections, revision }
}

/** Merge sections that repeat the same heading across chunk boundaries. */
export function mergeSections(sections: Section[]): Section[] {
  const out: Section[] = []
  const byKey = new Map<string, Section>()
  for (const section of sections) {
    const key = section.heading.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim()
    const existing = byKey.get(key)
    if (!existing) {
      const copy: Section = {
        ...section,
        points: [...section.points],
        questions: section.questions?.map((item) => ({ ...item }))
      }
      byKey.set(key, copy)
      out.push(copy)
      continue
    }
    existing.startTime = Math.min(existing.startTime, section.startTime)
    for (const point of section.points) {
      if (!existing.points.some((x) => x.toLowerCase() === point.toLowerCase())) existing.points.push(point)
    }
    if (section.questions?.length) {
      const questions = existing.questions ?? []
      for (const question of section.questions) {
        if (!questions.some((x) => x.question.toLowerCase() === question.question.toLowerCase())) {
          questions.push(question)
        }
      }
      existing.questions = questions
    }
    if (section.definitions?.length) existing.definitions = [...(existing.definitions ?? []), ...section.definitions]
    if (section.formulas?.length) existing.formulas = [...(existing.formulas ?? []), ...section.formulas]
    if (section.yaadRakho?.length) existing.yaadRakho = [...(existing.yaadRakho ?? []), ...section.yaadRakho]
    if (section.examTip && !existing.examTip) existing.examTip = section.examTip
    if (section.tables?.length) existing.tables = [...(existing.tables ?? []), ...section.tables]
    if (section.visual && !existing.visual) existing.visual = section.visual
  }
  out.sort((a, b) => a.startTime - b.startTime)
  return out.slice(0, 30)
}

export function normalizeOverviewSummary(
  raw: unknown,
  opts: { title: string; sections: Section[]; revision: string[]; language: NotesLang }
): { overview: string; summary: string[] } {
  const obj = (raw ?? {}) as Json
  let overview = clean(obj.overview).slice(0, 700)
  if (overview.length < 20) {
    const heads = opts.sections.slice(0, 4).map((s) => s.heading).join(', ')
    overview =
      opts.language === 'hi'
        ? `${opts.title} में ${heads || 'मुख्य विषय'} को विस्तार से समझाया गया है। ये नोट्स परीक्षा की तैयारी के लिए हैं।`
        : opts.language === 'hinglish'
          ? `${opts.title} me ${heads || 'main topics'} ko detail me samjhaya gaya hai. Ye notes exam revision ke liye hain.`
          : `${opts.title} explains ${heads || 'the main topics'} in detail. These notes are built for exam revision.`
  }

  const lines = strList(obj.summary, 15)
  if (lines.length < 10) {
    const extras: string[] = []
    for (const section of opts.sections) {
      for (const point of section.points) extras.push(point)
      for (const def of section.definitions ?? []) extras.push(`${def.term}: ${def.meaning}`)
      for (const formula of section.formulas ?? []) extras.push(formula.formula)
    }
    extras.push(...opts.revision)
    for (const line of extras) {
      if (lines.length >= 12) break
      const text = clean(line)
      if (text.length < 8) continue
      if (lines.some((x) => x.toLowerCase() === text.toLowerCase())) continue
      lines.push(text.length > 160 ? `${text.slice(0, 157)}…` : text)
    }
  }

  return { overview, summary: lines.slice(0, 15) }
}

export function normalizeMcqs(raw: unknown, opts: { count: McqCountPref; durationSec: number }): Mcq[] {
  const maxCount = opts.count === 'auto' ? 200 : Math.max(1, Math.min(200, Math.round(opts.count)))
  const obj = (raw ?? {}) as Json
  const list = Array.isArray(raw) ? raw : Array.isArray(obj.mcqs) ? obj.mcqs : []
  const out: Mcq[] = []
  const seen = new Set<string>()

  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const q = item as Json
    const question = clean(q.question).slice(0, 500)
    if (question.length < 8) continue
    const key = question.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim()
    if (seen.has(key)) continue

    const rawOptions = Array.isArray(q.options) ? q.options : []
    const options = rawOptions.map((o) => clean(o).slice(0, 240))
    if (options.length !== 4 || options.some((o) => !o)) continue
    const uniqueOptions = new Set(options.map((o) => o.toLowerCase()))
    if (uniqueOptions.size !== 4) continue

    const correctIndex = Number(q.correctIndex)
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) continue

    let explanation = clean(q.explanation).slice(0, 500)
    if (explanation.length < 15) {
      explanation = `Correct answer: ${options[correctIndex]}.`
    }

    const timestamp = Math.round(clamp(Number(q.timestamp), 0, opts.durationSec || 86_400))
    const difficultyRaw = clean(q.difficulty).toLowerCase()
    const difficulty =
      difficultyRaw === 'easy' || difficultyRaw === 'medium' || difficultyRaw === 'hard'
        ? (difficultyRaw as Mcq['difficulty'])
        : undefined

    seen.add(key)
    const mcq: Mcq = { question, options, correctIndex, explanation, timestamp }
    if (difficulty) mcq.difficulty = difficulty
    out.push(mcq)
    if (out.length >= maxCount) break
  }

  return out
}

/** Validate the finished record before it is written to the device store. */
export function assertNotes(notes: NotesData): void {
  if (!notes.sections.length) throw new AppError('AI_FAILED', 'AI produced no usable notes')
  if (!notes.summary.length) throw new AppError('AI_FAILED', 'AI produced no revision summary')
  if (!notes.mcqs.length) throw new AppError('AI_FAILED', 'AI produced no usable MCQs')
  if (!notes.overview || notes.overview.length < 20) throw new AppError('AI_FAILED', 'AI overview is missing')
}

export function buildNotes(input: {
  videoId: string
  title: string
  channel?: string
  thumbnail?: string
  durationSec: number
  language: NotesLang
  style: NotesStyle
  sections: Section[]
  overview: string
  summary: string[]
  mcqs: Mcq[]
  transcriptSource: 'captions' | 'gemini' | 'asr' | 'mock'
}): NotesData {
  return {
    schemaVersion: 1,
    videoId: input.videoId,
    title: input.title,
    channel: input.channel,
    thumbnail: input.thumbnail,
    durationSec: input.durationSec,
    language: input.language,
    style: input.style,
    overview: input.overview,
    sections: mergeSections(input.sections),
    summary: input.summary.slice(0, 15),
    mcqs: input.mcqs,
    transcriptSource: input.transcriptSource,
    createdAt: new Date().toISOString()
  }
}

/** Turns the raw Gemini JSON into a safe NotesData record. */
export function normalizeGeneratedNotes(
  raw: unknown,
  input: {
    videoId: string
    title: string
    channel?: string
    thumbnail?: string
    durationSec: number
    language: NotesLang
    style: NotesStyle
    mcqCount: McqCountPref
  }
): NotesData {
  const obj = (raw ?? {}) as Json
  const durationSec = Math.round(clamp(Number(obj.durationSec) || input.durationSec || 0, 0, 86_400))
  const { sections, revision } = normalizeSections(raw, {
    durationSec,
    fallbackStart: 0,
    maxPoints: input.style === 'short' ? 8 : 14
  })
  const merged = mergeSections(sections)
  const { overview, summary } = normalizeOverviewSummary(raw, {
    title: input.title,
    sections: merged,
    revision,
    language: input.language
  })
  const mcqs = normalizeMcqs(raw, { count: input.mcqCount, durationSec })

  return buildNotes({
    videoId: input.videoId,
    title: clean(obj.title).slice(0, 200) || input.title,
    channel: clean(obj.channel).slice(0, 160) || input.channel,
    thumbnail: input.thumbnail,
    durationSec,
    language: input.language,
    style: input.style,
    sections: merged,
    overview,
    summary,
    mcqs,
    transcriptSource: 'gemini'
  })
}
