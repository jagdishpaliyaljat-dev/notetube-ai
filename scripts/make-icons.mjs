#!/usr/bin/env node
/**
 * Renders the NoteTube AI app icons as PNGs without any native image deps.
 * Run: node scripts/make-icons.mjs
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'apps/web/public/icons')
mkdirSync(outDir, { recursive: true })

const SS = 4 // supersampling factor

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const clamp01 = (n) => Math.min(1, Math.max(0, n))
const lerp = (a, b, t) => a + (b - a) * t

function capsule(px, py, x0, x1, y0, y1) {
  // axis-aligned rounded bar with radius = half height
  const cy = (y0 + y1) / 2
  const r = (y1 - y0) / 2
  const cx = Math.min(x1 - r, Math.max(x0 + r, px))
  return Math.hypot(px - cx, py - cy) <= r
}

function triangle(px, py, s) {
  // normalized triangle
  const ax = 0.4 * s, ay = 0.285 * s
  const bx = 0.4 * s, by = 0.715 * s
  const cx = 0.755 * s, cy = 0.5 * s
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by)
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy)
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay)
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0
  return !(hasNeg && hasPos)
}

function render(size, { maskable = false, glyphOnly = false } = {}) {
  const S = size * SS
  const acc = new Float64Array(S * S * 4)
  const radius = S * (maskable || glyphOnly ? 0 : 0.225)

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4
      let inside = true
      if (!maskable && !glyphOnly) {
        const rx = Math.min(x, S - 1 - x)
        const ry = Math.min(y, S - 1 - y)
        if (rx < radius && ry < radius) {
          inside = Math.hypot(rx - radius, ry - radius) <= radius
        }
      }
      if (!inside) continue

      const glyphScale = maskable ? 0.82 : 1
      const gx = (x - (S * (1 - glyphScale)) / 2) / glyphScale
      const gy = (y - (S * (1 - glyphScale)) / 2) / glyphScale
      const s = S

      const bar =
        capsule(gx, gy, 0.245 * s, 0.335 * s, 0.345 * s, 0.4 * s) ||
        capsule(gx, gy, 0.245 * s, 0.335 * s, 0.4725 * s, 0.5275 * s) ||
        capsule(gx, gy, 0.245 * s, 0.335 * s, 0.6 * s, 0.655 * s)
      const tri = triangle(gx, gy, s)

      // Adaptive-icon foreground: white glyph on transparency.
      if (glyphOnly) {
        if (bar || tri) {
          acc[i] = 255
          acc[i + 1] = 255
          acc[i + 2] = 255
          acc[i + 3] = 255
        }
        continue
      }

      // diagonal gradient #7c6bff -> #4a38c9
      const t = clamp01((x / S) * 0.55 + (y / S) * 0.45)
      let r = lerp(0x7c, 0x4a, t)
      let g = lerp(0x6b, 0x38, t)
      let b = lerp(0xff, 0xc9, t)

      if (bar || tri) {
        r = 255
        g = 255
        b = 255
      }

      acc[i] = r
      acc[i + 1] = g
      acc[i + 2] = b
      acc[i + 3] = 255
    }
  }

  // box downsample in premultiplied alpha
  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const si = ((y * SS + dy) * S + (x * SS + dx)) * 4
          const alpha = acc[si + 3] / 255
          r += acc[si] * alpha
          g += acc[si + 1] * alpha
          b += acc[si + 2] * alpha
          a += alpha
        }
      }
      const n = SS * SS
      const oi = (y * size + x) * 4
      if (a > 0) {
        out[oi] = Math.round(r / a)
        out[oi + 1] = Math.round(g / a)
        out[oi + 2] = Math.round(b / a)
      }
      out[oi + 3] = Math.round((a / n) * 255)
    }
  }
  return out
}

export { png, render }

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  for (const [name, size, maskable] of [
    ['icon-192.png', 192, false],
    ['icon-512.png', 512, false],
    ['icon-maskable-512.png', 512, true],
    ['apple-touch-icon-180.png', 180, true]
  ]) {
    const file = join(outDir, name)
    writeFileSync(file, png(size, render(size, { maskable })))
    console.log('wrote', file)
  }
}
