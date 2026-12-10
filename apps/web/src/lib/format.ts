import type { NotesLang, UiLang } from './types'

const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')

/** 05:32 or 1:05:32 — used on timestamp chips. */
export function formatTime(totalSec: number, padMinutes = true): string {
  const sec = Math.max(0, Math.floor(totalSec || 0))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`
  return `${padMinutes ? pad(m) : m}:${pad(s)}`
}

/** Parses 90, "90", "1:30", "01:02:03", "1h2m3s". */
export function parseTimeParam(value: string | number | null | undefined): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.floor(value))
  const raw = String(value).trim().toLowerCase()
  if (!raw) return undefined
  if (/^\d+$/.test(raw)) return Number(raw)
  const hms = raw.match(/^(\d+):(\d{1,2}):(\d{1,2})$/)
  if (hms) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3])
  const ms = raw.match(/^(\d+):(\d{1,2})$/)
  if (ms) return Number(ms[1]) * 60 + Number(ms[2])
  const units = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/)
  if (units && (units[1] || units[2] || units[3])) {
    return Number(units[1] || 0) * 3600 + Number(units[2] || 0) * 60 + Number(units[3] || 0)
  }
  return undefined
}

export function formatDuration(sec: number, lang: UiLang): string {
  if (!sec || !Number.isFinite(sec)) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  if (lang === 'hi') {
    if (h > 0) return `${h} घंटा ${m} मिनट`
    return `${Math.max(1, m)} मिनट`
  }
  if (h > 0) return `${h} hr ${m} min`
  return `${Math.max(1, m)} min`
}

export function formatEta(sec: number, lang: UiLang): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) {
    if (s <= 3) return lang === 'hi' ? 'कुछ सेकंड' : 'a few seconds'
    return lang === 'hi' ? `${s} सेकंड` : `${s}s`
  }
  const m = Math.ceil(s / 60)
  return lang === 'hi' ? `${m} मिनट` : `${m} min`
}

export function formatDate(iso: string | number | Date, lang: UiLang): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(d)
  } catch {
    return d.toDateString()
  }
}

export function relativeDate(iso: string, lang: UiLang): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const diff = Date.now() - then
  const min = Math.floor(diff / 60000)
  const hr = Math.floor(diff / 3600000)
  const day = Math.floor(diff / 86400000)
  if (min < 1) return lang === 'hi' ? 'अभी' : 'just now'
  if (min < 60) return lang === 'hi' ? `${min} मिनट पहले` : `${min}m ago`
  if (hr < 24) return lang === 'hi' ? `${hr} घंटे पहले` : `${hr}h ago`
  if (day < 7) return lang === 'hi' ? `${day} दिन पहले` : `${day}d ago`
  return formatDate(iso, lang)
}

export function youtubeUrlAt(videoId: string, sec = 0): string {
  const s = Math.max(0, Math.floor(sec))
  return `https://www.youtube.com/watch?v=${videoId}&t=${s}s`
}

export function youtubeShortUrlAt(videoId: string, sec = 0): string {
  return `https://youtu.be/${videoId}?t=${Math.max(0, Math.floor(sec))}`
}

export function youtubeThumb(videoId: string, quality: 'hq' | 'mq' | 'sd' | 'max' = 'hq'): string {
  const name = quality === 'max' ? 'maxresdefault' : quality === 'sd' ? 'sddefault' : quality === 'mq' ? 'mqdefault' : 'hqdefault'
  return `https://i.ytimg.com/vi/${videoId}/${name}.jpg`
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function percent(part: number, total: number): number {
  if (!total) return 0
  return Math.round((part / total) * 100)
}

export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trimEnd()}…`
}

export function notesLanguageLabel(lang: NotesLang, ui: UiLang): string {
  if (lang === 'hinglish') return 'Hinglish'
  if (lang === 'hi') return ui === 'hi' ? 'हिंदी' : 'Hindi'
  return ui === 'hi' ? 'English' : 'English'
}

export function plural(lang: UiLang, n: number, one: string, many: string): string {
  return `${n} ${lang === 'hi' ? many : n === 1 ? one : many}`
}

export function uid(prefix = 'id'): string {
  const rnd = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
  return `${prefix}_${rnd.replace(/-/g, '').slice(0, 20)}`
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
