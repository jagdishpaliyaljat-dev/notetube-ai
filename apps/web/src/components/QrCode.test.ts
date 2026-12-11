import { describe, expect, it } from 'vitest'
import { getQrMatrix } from './QrCode'

describe('QrCode', () => {
  it('generates a 25x25 Version 2 matrix for a standard YouTube short URL', () => {
    const mat = getQrMatrix('https://youtu.be/sQK3Yr4Sc_k')
    expect(mat.length).toBe(25)
    expect(mat[0]?.length).toBe(25)
    // Top-left finder pattern corners & center
    expect(mat[0]![0]).toBe(true)
    expect(mat[0]![6]).toBe(true)
    expect(mat[6]![0]).toBe(true)
    expect(mat[3]![3]).toBe(true)
    expect(mat[1]![1]).toBe(false)
    // Dark module at (4*V + 9, 8) = (17, 8)
    expect(mat[17]![8]).toBe(true)
  })

  it('scales up to 29x29 Version 3 for longer URLs', () => {
    const mat = getQrMatrix('https://www.youtube.com/watch?v=sQK3Yr4Sc_k&t=1234s')
    expect(mat.length).toBe(29)
    expect(mat[21]![8]).toBe(true)
  })
})
