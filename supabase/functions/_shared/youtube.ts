/**
 * YouTube metadata + captions.
 *
 * Two independent extraction paths:
 *   1. watch page HTML (`ytInitialPlayerResponse`)
 *   2. Innertube player endpoint (fallback when the page is bot-gated)
 *
 * Captions are best-effort; when YouTube returns no usable tracks the pipeline
 * falls back to the AI provider's transcript layer (Gemini only).
 */

import { AppError } from './errors.ts';
import type { Segment, VideoMeta } from './types.ts';

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

export interface ParsedUrl {
  videoId: string;
  startAt?: number;
}

export function parseVideoId(input: string): ParsedUrl {
  const raw = (input ?? '').trim();
  if (!raw) throw new AppError('INVALID_URL', 'Paste a YouTube link');

  if (ID_RE.test(raw)) {
    return { videoId: raw };
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new AppError('INVALID_URL', 'That does not look like a valid link');
  }

  const host = url.hostname.replace(/^www\.|^m\./, '').toLowerCase();
  const isYouTube =
    host === 'youtube.com' ||
    host === 'youtu.be' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube.com');
  if (!isYouTube) throw new AppError('NOT_YOUTUBE', 'This is not a YouTube link');

  let id = '';
  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v') ?? '';
  } else {
    const parts = url.pathname.split('/').filter(Boolean);
    if (['shorts', 'embed', 'live', 'v'].includes(parts[0] ?? '')) id = parts[1] ?? '';
  }

  if (!ID_RE.test(id)) throw new AppError('INVALID_URL', 'No video id found in this link');

  const t = url.searchParams.get('t') ?? url.searchParams.get('start') ?? '';
  const startAt = parseTime(t);
  return startAt ? { videoId: id, startAt } : { videoId: id };
}

export function parseTime(value: string): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
  if (!m) return undefined;
  const sec = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return sec > 0 ? sec : undefined;
}

export function youtubeUrlAt(videoId: string, seconds: number): string {
  return `https://youtu.be/${videoId}?t=${Math.max(0, Math.floor(seconds))}`;
}

/* ------------------------------------------------------------------------- */
/*  Parsing helpers                                                          */
/* ------------------------------------------------------------------------- */

export interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  name: string;
  kind?: string;
}

interface PlayerInfo {
  meta: VideoMeta;
  tracks: CaptionTrack[];
  reason?: string;
  status?: string;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function balancedObject(text: string, from: number): string | null {
  const start = text.indexOf('{', from);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function extractInitialPlayer(html: string): Record<string, unknown> | null {
  for (const marker of ['ytInitialPlayerResponse =', 'ytInitialPlayerResponse":']) {
    const idx = html.indexOf(marker);
    if (idx >= 0) {
      const raw = balancedObject(html, idx + marker.length);
      if (!raw) continue;
      try {
        return JSON.parse(raw) as Record<string, unknown>;
      } catch {
        /* try next marker */
      }
    }
  }
  return null;
}

type Json = Record<string, unknown>;

function asObj(value: unknown): Json | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
}

function asArr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function bestThumbnail(details: Json | null): string {
  const thumb = asObj(details?.thumbnail);
  const list = asArr(thumb?.thumbnails)
    .map((t) => asObj(t))
    .filter((t): t is Json => Boolean(t))
    .sort((a, b) => num(b.width) - num(a.width));
  return str(list[0]?.url);
}

function readTracks(player: Json): CaptionTrack[] {
  const captions = asObj(player.captions);
  const tracklist = asObj(captions?.playerCaptionsTracklistRenderer);
  return asArr(tracklist?.captionTracks)
    .map((raw) => asObj(raw))
    .filter((t): t is Json => Boolean(t))
    .map((t) => ({
      baseUrl: str(t.baseUrl),
      languageCode: str(t.languageCode) || 'unknown',
      name: str(asObj(t.name)?.simpleText) || str(asObj(t.name)?.runs) || str(t.languageCode),
      kind: str(t.kind) || undefined
    }))
    .filter((t) => t.baseUrl.startsWith('https://'));
}

function playerToInfo(player: Json, videoId: string): PlayerInfo {
  const status = str(asObj(player.playabilityStatus)?.status);
  const reason = str(asObj(player.playabilityStatus)?.reason);
  const details = asObj(player.videoDetails);
  const micro = asObj(asObj(player.microformat)?.playerMicroformatRenderer);
  const liveDetails = asObj(micro?.liveBroadcastDetails);

  const length = num(details?.lengthSeconds);
  const isLive =
    liveDetails?.isLiveNow === true ||
    Boolean(asObj(player.playabilityStatus)?.liveStreamability) ||
    (details?.isLiveContent === true && length === 0);

  const tracks = readTracks(player);
  const thumbnail = bestThumbnail(details) || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

  return {
    status,
    reason,
    tracks,
    meta: {
      videoId,
      title: decodeEntities(str(details?.title)),
      channel: decodeEntities(str(details?.author)),
      thumbnail,
      durationSec: length,
      isLive,
      captions: tracks.length > 0 ? true : null
    }
  };
}

function assertPlayable(player: Json, videoId: string): PlayerInfo {
  const info = playerToInfo(player, videoId);
  const status = info.status ?? '';
  const reason = (info.reason ?? '').toLowerCase();

  if (status === 'OK' || status === 'LIVE_STREAM_OFFLINE') return info;

  if (/private/.test(reason)) throw new AppError('PRIVATE_VIDEO', 'This video is private');
  if (/members|join this channel/.test(reason)) throw new AppError('PRIVATE_VIDEO', 'This video is members-only');
  if (/age|confirm your age/.test(reason)) {
    throw new AppError('UNAVAILABLE', 'Age-restricted videos cannot be processed');
  }
  if (/live/.test(reason) && !/offline/.test(reason)) throw new AppError('LIVE_STREAM', 'Live streams are not supported');
  if (/not a bot|confirm you.re not a bot|sign in/.test(reason)) {
    throw new AppError('UNAVAILABLE', 'YouTube blocked this request — try again in a minute');
  }
  if (/unavailable|removed|terminated|does not exist|not available/.test(reason)) {
    throw new AppError('UNAVAILABLE', 'This video is unavailable');
  }
  throw new AppError('UNAVAILABLE', info.reason || 'This video cannot be played');
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

async function fetchPlayerFromWatch(videoId: string): Promise<Json | null> {
  const url = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en&gl=US&bpctr=9999999999&has_verified=1`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
      Accept: 'text/html,application/xhtml+xml',
      Cookie: 'CONSENT=YES+cb.20240101-00-p0.en+FX+000; SOCS=CAI'
    }
  });
  if (!res.ok) return null;
  const html = await res.text();
  return extractInitialPlayer(html);
}

async function fetchPlayerFromInnertube(videoId: string): Promise<Json | null> {
  const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': UA,
      'Accept-Language': 'en-US,en;q=0.9',
      'X-YouTube-Client-Name': '1',
      'X-YouTube-Client-Version': '2.20250101.00.00'
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250101.00.00',
          hl: 'en',
          gl: 'US',
          originalUrl: `https://www.youtube.com/watch?v=${videoId}`
        }
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true
    })
  });
  if (!res.ok) return null;
  try {
    return (await res.json()) as Json;
  } catch {
    return null;
  }
}

async function fetchOEmbed(videoId: string): Promise<VideoMeta | null> {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    if (!data.title) return null;
    return {
      videoId,
      title: data.title,
      channel: data.author_name ?? '',
      thumbnail: data.thumbnail_url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      durationSec: 0,
      isLive: false,
      captions: null
    };
  } catch {
    return null;
  }
}

export interface MetaResult extends VideoMeta {
  tracks: CaptionTrack[];
}

/** Fetch metadata and caption tracks for a video. */
export async function fetchVideoInfo(videoId: string): Promise<MetaResult> {
  if (!ID_RE.test(videoId)) throw new AppError('INVALID_URL', 'Invalid video id');

  let info: PlayerInfo | null = null;
  let player = await fetchPlayerFromWatch(videoId).catch(() => null);

  if (player) {
    info = assertPlayable(player, videoId);
  } else {
    player = await fetchPlayerFromInnertube(videoId).catch(() => null);
    if (player) info = assertPlayable(player, videoId);
  }

  if (!info) {
    const fallback = await fetchOEmbed(videoId);
    if (!fallback) throw new AppError('UNAVAILABLE', 'Could not reach YouTube for this video');
    return { ...fallback, tracks: [] };
  }

  if (info.meta.isLive) throw new AppError('LIVE_STREAM', 'Live streams are not supported');

  // Watch page may hide captions from some clients; double-check with Innertube.
  if (!info.tracks.length) {
    const alt = await fetchPlayerFromInnertube(videoId).catch(() => null);
    if (alt) {
      const altInfo = playerToInfo(alt, videoId);
      if (!info.meta.title && altInfo.meta.title) info.meta = { ...altInfo.meta, captions: info.meta.captions };
      if (!info.meta.durationSec && altInfo.meta.durationSec) info.meta.durationSec = altInfo.meta.durationSec;
      if (altInfo.tracks.length) {
        info.tracks = altInfo.tracks;
        info.meta.captions = true;
      }
    }
  }

  if (!info.meta.title) {
    const fallback = await fetchOEmbed(videoId);
    if (fallback) {
      info.meta.title = fallback.title;
      info.meta.channel = info.meta.channel || fallback.channel;
      info.meta.thumbnail = info.meta.thumbnail || fallback.thumbnail;
    }
  }
  if (!info.meta.title) throw new AppError('UNAVAILABLE', 'Could not read this video');

  return { ...info.meta, tracks: info.tracks };
}

/* ------------------------------------------------------------------------- */
/*  Captions                                                                 */
/* ------------------------------------------------------------------------- */

function pickTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  if (!tracks.length) return null;
  const score = (t: CaptionTrack): number => {
    let s = 0;
    if (t.kind !== 'asr') s += 4;
    if (t.languageCode === 'hi') s += 6;
    if (t.languageCode === 'en') s += 5;
    if (t.languageCode.startsWith('hi') || t.languageCode.startsWith('en')) s += 3;
    return s;
  };
  return [...tracks].sort((a, b) => score(b) - score(a))[0] ?? null;
}

async function fetchTrack(baseUrl: string, fmt: 'json3' | 'xml'): Promise<Segment[]> {
  const sep = baseUrl.includes('?') ? '&' : '?';
  const url = `${baseUrl}${sep}fmt=${fmt}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });
  if (!res.ok) return [];
  const body = await res.text();
  if (!body.trim()) return [];

  if (fmt === 'json3') {
    try {
      const data = JSON.parse(body) as { events?: unknown[] };
      const segments: Segment[] = [];
      for (const raw of data.events ?? []) {
        const ev = asObj(raw);
        if (!ev || !Array.isArray(ev.segs)) continue;
        const text = ev.segs
          .map((s) => str(asObj(s)?.utf8))
          .join('')
          .replace(/\s+/g, ' ')
          .trim();
        if (!text) continue;
        const start = num(ev.tStartMs) / 1000;
        const dur = num(ev.dDurationMs) / 1000;
        segments.push({ start, end: start + (dur || 2), text: decodeEntities(text) });
      }
      return mergeShort(segments);
    } catch {
      return [];
    }
  }

  const segments: Segment[] = [];
  const re = /<text[^>]*\bstart="([\d.]+)"[^>]*?(?:\bdur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const text = decodeEntities(m[3].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const start = Number(m[1]);
    segments.push({ start, end: start + (Number(m[2]) || 2), text });
  }
  return mergeShort(segments);
}

/** Merge consecutive 1–2 word caption segments so prompts have usable context. */
function mergeShort(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const seg of segments) {
    const prev = out[out.length - 1];
    if (prev && seg.start - prev.end < 0.6 && prev.text.length < 160) {
      prev.text = `${prev.text} ${seg.text}`.replace(/\s+/g, ' ').trim();
      prev.end = Math.max(prev.end, seg.end);
    } else {
      out.push({ ...seg });
    }
  }
  return out.filter((s) => s.text.length > 0 && s.end >= s.start);
}

export async function fetchCaptionTranscript(tracks: CaptionTrack[]): Promise<{ segments: Segment[]; lang: string } | null> {
  const track = pickTrack(tracks);
  if (!track) return null;
  const segments = (await fetchTrack(track.baseUrl, 'json3')).filter(Boolean);
  if (segments.length >= 3) return { segments, lang: track.languageCode };
  const xml = await fetchTrack(track.baseUrl, 'xml');
  if (xml.length >= 3) return { segments: xml, lang: track.languageCode };
  return null;
}
