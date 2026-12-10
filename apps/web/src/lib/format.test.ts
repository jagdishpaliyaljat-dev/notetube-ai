import { describe, expect, it } from 'vitest'
import { formatDuration, formatTime, parseTimeParam, youtubeUrlAt } from './format'

describe('formatTime', () => {
  it('pads minutes by default and keeps hours compact', () => {
    expect(formatTime(0)).toBe('00:00')
    expect(formatTime(65)).toBe('01:05')
    expect(formatTime(3725)).toBe('1:02:05')
  })
})

describe('parseTimeParam', () => {
  it('parses seconds, h:mm:ss, m:ss and unit strings', () => {
    expect(parseTimeParam(90)).toBe(90)
    expect(parseTimeParam('90')).toBe(90)
    expect(parseTimeParam('1:30')).toBe(90)
    expect(parseTimeParam('01:02:03')).toBe(3723)
    expect(parseTimeParam('1h2m3s')).toBe(3723)
    expect(parseTimeParam('2m')).toBe(120)
  })

  it('returns undefined for empty or invalid values', () => {
    expect(parseTimeParam(null)).toBeUndefined()
    expect(parseTimeParam('')).toBeUndefined()
    expect(parseTimeParam('later')).toBeUndefined()
  })
})

describe('formatDuration', () => {
  it('uses Hindi units for hi and short English units for en', () => {
    expect(formatDuration(3795, 'en')).toBe('1 hr 3 min')
    expect(formatDuration(3795, 'hi')).toContain('घंटा')
    expect(formatDuration(795, 'en')).toBe('13 min')
    expect(formatDuration(120, 'en')).toBe('2 min')
  })
})

describe('youtubeUrlAt', () => {
  it('creates a clickable timestamp link', () => {
    expect(youtubeUrlAt('sQK3Yr4Sc_k', 95)).toBe(
      'https://www.youtube.com/watch?v=sQK3Yr4Sc_k&t=95s'
    )
  })
})
