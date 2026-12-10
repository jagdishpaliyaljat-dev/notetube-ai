import type { NotesData, UiLang } from './types'
import { formatTime, youtubeUrlAt } from './format'

export function notesToText(notes: NotesData, ui: UiLang, videoUrl?: string): string {
  const lines: string[] = []
  lines.push(`📘 ${notes.title}`)
  if (notes.channel) lines.push(`${ui === 'hi' ? 'चैनल' : 'Channel'}: ${notes.channel}`)
  if (videoUrl) lines.push(videoUrl)
  lines.push('')
  lines.push(`${ui === 'hi' ? 'ओवरव्यू' : 'Overview'}`)
  lines.push(notes.overview)
  lines.push('')

  notes.sections.forEach((s, i) => {
    lines.push(`${i + 1}. ${s.heading}  [${formatTime(s.startTime)}]`)
    s.points.forEach((p) => lines.push(`✓ ${p}`))
    s.questions?.forEach((q) => lines.push(`Q: ${q.question}\nA: ${q.answer}`))
    s.definitions?.forEach((d) => lines.push(`• ${d.term}: ${d.meaning}`))
    s.formulas?.forEach((f) => lines.push(`• ${f.name ? `${f.name}: ` : ''}${f.formula}`))
    s.tables?.forEach((t) => {
      if (t.title) lines.push(`• ${t.title}`)
      lines.push(t.headers.join(' | '))
      t.rows.forEach((r) => lines.push(r.join(' | ')))
    })
    s.yaadRakho?.forEach((y) => lines.push(`★ ${y}`))
    if (s.examTip) lines.push(`🎯 ${s.examTip}`)
    lines.push('')
  })

  if (notes.summary.length) {
    lines.push(`✨ ${ui === 'hi' ? 'क्विक रिवीज़न' : 'Quick revision'}`)
    notes.summary.forEach((line) => lines.push(`• ${line}`))
  }

  lines.push('')
  lines.push(ui === 'hi' ? 'NoteTube AI से बने नोट्स' : 'Notes by NoteTube AI')
  return lines.join('\n')
}

export function sectionText(notes: NotesData, index: number): string {
  const s = notes.sections[index]
  if (!s) return ''
  return [
    s.heading,
    ...s.points.map((p) => `✓ ${p}`),
    ...(s.questions ?? []).map((q) => `Q: ${q.question}\nA: ${q.answer}`),
    ...(s.yaadRakho ?? []).map((y) => `★ ${y}`),
    ...(s.formulas ?? []).map((f) => `∑ ${f.formula}`),
    s.examTip ? `🎯 ${s.examTip}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

export function mcqAnswerLetter(index: number): string {
  return String.fromCharCode(65 + index)
}

export function notesVideoUrl(notes: NotesData): string {
  return `https://www.youtube.com/watch?v=${notes.videoId}`
}

export function notesTimestampUrl(notes: NotesData, sec: number): string {
  return youtubeUrlAt(notes.videoId, sec)
}
