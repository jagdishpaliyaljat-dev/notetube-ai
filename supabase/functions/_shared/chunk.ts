/** Transcript chunk planning: one chunk ≈ one Edge Function AI call. */

import type { Segment } from './types.ts';

export const MAX_VIDEO_SECONDS = 4 * 60 * 60;
export const TARGET_CHUNK_SECONDS = 8 * 60;
export const MAX_CHUNK_SECONDS = 10 * 60;
export const MAX_CHUNK_CHARS = 9_000;

export interface Chunk {
  idx: number;
  startSec: number;
  endSec: number;
  segments: Segment[];
  text: string;
}

export function estimateChunkCount(durationSec: number): number {
  if (!durationSec || !Number.isFinite(durationSec)) return 1;
  return Math.max(1, Math.min(36, Math.ceil(durationSec / TARGET_CHUNK_SECONDS)));
}

export function chunkTranscript(segments: Segment[], durationSec: number): Chunk[] {
  const sorted = [...segments]
    .filter((s) => s.text && Number.isFinite(s.start) && s.start >= 0)
    .sort((a, b) => a.start - b.start);
  if (!sorted.length) return [];

  const chunks: Chunk[] = [];
  let current: Segment[] = [];
  let chars = 0;
  let start = sorted[0].start;

  const flush = (end: number) => {
    if (!current.length) return;
    const text = renderSegments(current);
    chunks.push({
      idx: chunks.length,
      startSec: Math.floor(current[0].start),
      endSec: Math.ceil(end),
      segments: current,
      text
    });
    current = [];
    chars = 0;
  };

  for (const seg of sorted) {
    current.push(seg);
    chars += seg.text.length + 10;
    const elapsed = seg.end - start;
    if ((elapsed >= TARGET_CHUNK_SECONDS && chars >= 3_500) || elapsed >= MAX_CHUNK_SECONDS || chars >= MAX_CHUNK_CHARS) {
      flush(seg.end);
      start = seg.end;
    }
  }
  flush(Math.max(sorted[sorted.length - 1].end, durationSec || 0));

  // Make chunk boundaries contiguous so a later slice never leaves a gap.
  for (let i = 0; i < chunks.length; i++) {
    const next = chunks[i + 1];
    if (next) chunks[i].endSec = next.startSec;
  }

  return chunks.slice(0, 36);
}

export function renderSegments(segments: Segment[]): string {
  return segments.map((s) => `[${clock(s.start)}] ${s.text}`).join('\n');
}

export function clock(total: number): string {
  const s = Math.max(0, Math.round(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Keep a transcript slice under the char budget by dropping middle segments. */
export function condenseText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const lines = text.split('\n');
  const kept: string[] = [];
  let used = 0;
  const step = Math.ceil(lines.length / 80);
  for (let i = 0; i < lines.length; i += step) {
    const line = lines[i];
    if (used + line.length + 1 > maxChars) break;
    kept.push(line);
    used += line.length + 1;
  }
  return `${kept.join('\n')}\n[… transcript condensed …]`;
}
