import { describe, expect, it } from 'vitest'
import { embedUrl, isLikelyYouTube, parseYouTubePlaylistUrl, parseYouTubeUrl, watchUrl } from './youtube'

const ID = 'sQK3Yr4Sc_k'

describe('parseYouTubeUrl', () => {
  it('parses a standard watch URL with a timestamp', () => {
    expect(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&t=1m30s`)).toEqual({
      videoId: ID,
      start: 90
    })
  })

  it('parses youtu.be, shorts, live and embed links', () => {
    expect(parseYouTubeUrl(`https://youtu.be/${ID}?t=45`)).toEqual({ videoId: ID, start: 45 })
    expect(parseYouTubeUrl(`https://youtube.com/shorts/${ID}`)).toEqual({ videoId: ID, start: undefined })
    expect(parseYouTubeUrl(`https://www.youtube.com/live/${ID}`)).toEqual({ videoId: ID, start: undefined })
    expect(parseYouTubeUrl(`https://www.youtube-nocookie.com/embed/${ID}`)).toEqual({
      videoId: ID,
      start: undefined
    })
  })

  it('accepts mobile hosts, extra params and missing protocol', () => {
    expect(parseYouTubeUrl(`m.youtube.com/watch?v=${ID}`)).toEqual({ videoId: ID, start: undefined })
    expect(parseYouTubeUrl(`youtube.com/watch?v=${ID}&list=PL123&index=2`)).toEqual({
      videoId: ID,
      start: undefined
    })
    expect(parseYouTubeUrl(`https://music.youtube.com/watch?v=${ID}&start=120`)).toEqual({
      videoId: ID,
      start: 120
    })
  })

  it('ignores a video id that is not 11 characters', () => {
    expect(parseYouTubeUrl('https://youtu.be/short')).toBeNull()
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=1234567890123')).toBeNull()
  })

  it('rejects non-YouTube and look-alike hosts', () => {
    expect(parseYouTubeUrl('https://vimeo.com/123456')).toBeNull()
    expect(parseYouTubeUrl('https://youtube.com.evil.example/watch?v=' + ID)).toBeNull()
    expect(parseYouTubeUrl('')).toBeNull()
  })

  it('does not accept a playlist-only URL', () => {
    expect(parseYouTubeUrl('https://www.youtube.com/playlist?list=PL123')).toBeNull()
  })
})

describe('parseYouTubePlaylistUrl', () => {
  it('parses playlist-only and watch+playlist URLs', () => {
    expect(parseYouTubePlaylistUrl('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf')).toEqual({
      playlistId: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
      videoId: undefined
    })
    expect(parseYouTubePlaylistUrl(`https://www.youtube.com/watch?v=${ID}&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf`)).toEqual({
      playlistId: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
      videoId: ID
    })
  })

  it('rejects non-YouTube or missing list params', () => {
    expect(parseYouTubePlaylistUrl(`https://www.youtube.com/watch?v=${ID}`)).toBeNull()
    expect(parseYouTubePlaylistUrl('https://vimeo.com/playlist?list=PL1234567890')).toBeNull()
  })
})

describe('helpers', () => {
  it('builds canonical and embed URLs', () => {
    expect(watchUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`)
    const embed = embedUrl(ID, { start: 90, autoplay: true, mute: true })
    expect(embed).toContain(`youtube-nocookie.com/embed/${ID}`)
    expect(embed).toContain('start=90')
    expect(embed).toContain('autoplay=1')
    expect(embed).toContain('mute=1')
  })

  it('detects YouTube-ish text', () => {
    expect(isLikelyYouTube('https://youtu.be/' + ID)).toBe(true)
    expect(isLikelyYouTube('https://vimeo.com/1')).toBe(false)
  })
})
