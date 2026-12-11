/**
 * Minimal, zero-dependency QR Code SVG generator (Byte mode, ECC Level L).
 * Supports Version 2 (25x25, <=32 bytes), Version 3 (29x29, <=53 bytes),
 * and Version 4 (33x33, <=78 bytes), covering all YouTube watch URLs offline.
 */

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)

;(() => {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!
  }
})()

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!
}

function rsGeneratorPoly(ecLen: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < ecLen; i++) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]!
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]!
      next[j + 1] ^= gfMul(poly[j]!, factor)
    }
    poly = next
  }
  return poly
}

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen)
  const res = new Uint8Array(data.length + ecLen)
  res.set(data)
  for (let i = 0; i < data.length; i++) {
    const coef = res[i]!
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j]!, coef)
      }
    }
  }
  return res.slice(data.length)
}

interface VersionSpec {
  version: number
  size: number
  dataBytes: number
  ecBytes: number
  alignPos: number[]
}

const VERSIONS: VersionSpec[] = [
  { version: 2, size: 25, dataBytes: 34, ecBytes: 10, alignPos: [6, 18] },
  { version: 3, size: 29, dataBytes: 55, ecBytes: 15, alignPos: [6, 22] },
  { version: 4, size: 33, dataBytes: 80, ecBytes: 20, alignPos: [6, 26] }
]

const FORMAT_BITS_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976
]

function encodeBytes(text: string): { spec: VersionSpec; codewords: Uint8Array } {
  const bytes = new TextEncoder().encode(text)
  const spec =
    VERSIONS.find((v) => bytes.length + 2 <= v.dataBytes) ?? VERSIONS[VERSIONS.length - 1]!
  const maxPayload = Math.min(bytes.length, spec.dataBytes - 2)

  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1)
  }

  // Mode: Byte (0100), Length: 8 bits
  pushBits(0b0100, 4)
  pushBits(maxPayload, 8)
  for (let i = 0; i < maxPayload; i++) pushBits(bytes[i]!, 8)

  // Terminator + byte padding
  const totalDataBits = spec.dataBytes * 8
  const termLen = Math.min(4, totalDataBits - bits.length)
  pushBits(0, termLen)
  while (bits.length % 8 !== 0) bits.push(0)

  const data = new Uint8Array(spec.dataBytes)
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | (bits[i + j] ?? 0)
    data[i >> 3] = b
  }
  const padBytes = [0xec, 0x11]
  for (let i = bits.length >> 3, p = 0; i < spec.dataBytes; i++, p++) {
    data[i] = padBytes[p & 1]!
  }

  const ec = rsEncode(data, spec.ecBytes)
  const codewords = new Uint8Array(spec.dataBytes + spec.ecBytes)
  codewords.set(data)
  codewords.set(ec, spec.dataBytes)
  return { spec, codewords }
}

function buildMatrix(text: string): boolean[][] {
  const { spec, codewords } = encodeBytes(text)
  const n = spec.size
  const grid = Array.from({ length: n }, () => Array<boolean>(n).fill(false))
  const reserved = Array.from({ length: n }, () => Array<boolean>(n).fill(false))

  const set = (r: number, c: number, val: boolean) => {
    grid[r]![c] = val
    reserved[r]![c] = true
  }

  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr
        const c = left + dc
        if (r < 0 || r >= n || c < 0 || c >= n) continue
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
        set(r, c, inOuter && (onBorder || inCore))
      }
    }
  }

  placeFinder(0, 0)
  placeFinder(0, n - 7)
  placeFinder(n - 7, 0)

  // Alignment pattern (Versions 2-4 have 1 center alignment at [n-7, n-7])
  const ac = spec.alignPos[spec.alignPos.length - 1]!
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const val = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
      set(ac + dr, ac + dc, val)
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const val = i % 2 === 0
    if (!reserved[6]![i]) set(6, i, val)
    if (!reserved[i]![6]) set(i, 6, val)
  }

  // Dark module + reserve format info cells
  set(n - 8, 8, true)
  for (let i = 0; i < 9; i++) {
    if (!reserved[8]![i]) reserved[8]![i] = true
    if (!reserved[i]![8]) reserved[i]![8] = true
  }
  for (let i = n - 8; i < n; i++) {
    reserved[8]![i] = true
    reserved[i]![8] = true
  }

  // Place data bits in zigzag
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let up = true
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc
        if (reserved[r]![c]) continue
        const bit =
          bitIdx < totalBits
            ? ((codewords[bitIdx >> 3]! >> (7 - (bitIdx & 7))) & 1) === 1
            : false
        grid[r]![c] = bit
        bitIdx++
      }
    }
    up = !up
  }

  // Try all 8 masks, pick lowest penalty
  const maskFn = (m: number, r: number, c: number): boolean => {
    switch (m) {
      case 0: return (r + c) % 2 === 0
      case 1: return r % 2 === 0
      case 2: return c % 3 === 0
      case 3: return (r + c) % 3 === 0
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    }
  }

  const applyFormat = (mat: boolean[][], mask: number) => {
    const bits = FORMAT_BITS_L[mask]!
    for (let i = 0; i < 15; i++) {
      const val = ((bits >> i) & 1) === 1
      if (i < 6) mat[i]![8] = val
      else if (i < 8) mat[i + 1]![8] = val
      else mat[n - 15 + i]![8] = val

      if (i < 8) mat[8]![n - 1 - i] = val
      else if (i < 9) mat[8]![15 - i] = val
      else mat[8]![14 - i] = val
    }
  }

  const scorePenalty = (mat: boolean[][]): number => {
    let score = 0
    for (let r = 0; r < n; r++) {
      let run = 1
      for (let c = 1; c < n; c++) {
        if (mat[r]![c] === mat[r]![c - 1]) run++
        else {
          if (run >= 5) score += run - 2
          run = 1
        }
      }
      if (run >= 5) score += run - 2
    }
    for (let c = 0; c < n; c++) {
      let run = 1
      for (let r = 1; r < n; r++) {
        if (mat[r]![c] === mat[r - 1]![c]) run++
        else {
          if (run >= 5) score += run - 2
          run = 1
        }
      }
      if (run >= 5) score += run - 2
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mat[r]![c]
        if (v === mat[r]![c + 1] && v === mat[r + 1]![c] && v === mat[r + 1]![c + 1]) {
          score += 3
        }
      }
    }
    return score
  }

  let bestMat = grid
  let bestScore = Infinity
  for (let m = 0; m < 8; m++) {
    const cand = grid.map((row, r) =>
      row.map((val, c) => (reserved[r]![c] ? val : val !== maskFn(m, r, c)))
    )
    applyFormat(cand, m)
    const s = scorePenalty(cand)
    if (s < bestScore) {
      bestScore = s
      bestMat = cand
    }
  }
  return bestMat
}

export function getQrMatrix(value: string): boolean[][] {
  return buildMatrix(value)
}

export function QrCode({
  value,
  size = 76,
  className = ''
}: {
  value: string
  size?: number
  className?: string
}) {
  const matrix = buildMatrix(value)
  const n = matrix.length
  const quiet = 2
  const total = n + quiet * 2

  const rects: string[] = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r]![c]) {
        rects.push(`M${c + quiet},${r + quiet}h1v1h-1z`)
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      className={className}
      role="img"
      aria-label={`QR code for ${value}`}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#ffffff" />
      <path d={rects.join('')} fill="#111827" />
    </svg>
  )
}
