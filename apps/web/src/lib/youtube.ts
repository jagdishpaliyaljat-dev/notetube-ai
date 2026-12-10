import { parseTimeParam } from './format'

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

export interface ParsedYouTubeLink {
  videoId: string
  start?: number
}

/**
 * Accepts watch URLs, youtu.be, shorts, live, embed, m.youtube.com,
 * with or without protocol. Returns null for anything that is not a
 * single, valid YouTube video link.
 */
export function parseYouTubeUrl(raw: string): ParsedYouTubeLink | null {
  const input = raw.trim()
  if (!input) return null
  if (!/youtu\.?be/i.test(input)) return null
  let url: URL
  try {
    url = new URL(/^[a-z]+:\/\//i.test(input) ? input : `https://${input}`)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '')
  let id: string | null = null

  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] ?? null
  } else if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch' || url.pathname === '/watch/') {
      id = url.searchParams.get('v')
    } else {
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v|e)\/([^/?#]+)/)
      if (m) id = m[1]
    }
  }

  if (!id || !VIDEO_ID.test(id)) return null
  const t = parseTimeParam(url.searchParams.get('t') ?? url.searchParams.get('start') ?? url.searchParams.get('time_continue'))
  return { videoId: id, start: t }
}

export function isLikelyYouTube(text: string): boolean {
  return /youtu\.?be/i.test(text)
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`
}

export function embedUrl(videoId: string, opts: { start?: number; autoplay?: boolean; mute?: boolean } = {}): string {
  const params = new URLSearchParams({
    enablejsapi: '1',
    rel: '0',
    playsinline: '1',
    modestbranding: '1',
    origin: typeof window !== 'undefined' ? window.location.origin : ''
  })
  if (opts.start) params.set('start', String(Math.max(0, Math.floor(opts.start))))
  if (opts.autoplay) params.set('autoplay', '1')
  if (opts.mute) params.set('mute', '1')
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`
}
