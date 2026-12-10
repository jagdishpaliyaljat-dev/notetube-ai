import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react'
import { Expand, Maximize2, Pause, Play, Video, Volume2 } from 'lucide-react'
import { formatTime } from '@/lib/format'
import { usePrefs } from '@/store/prefs'
import { t } from '@/lib/i18n'
import { Spinner } from './StateViews'

interface PlayerControls {
  ready: boolean
  playing: boolean
  time: number
  duration: number
  error: boolean
  mountRef: RefObject<HTMLDivElement | null>
  seek: (sec: number, play?: boolean) => void
  toggle: () => void
  play: () => void
  pause: () => void
  load: (videoId: string) => void
}

const PlayerCtx = createContext<PlayerControls | null>(null)

export function usePlayer(): PlayerControls | null {
  return useContext(PlayerCtx)
}

let ytPromise: Promise<YTNamespace> | null = null

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'))
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (ytPromise) return ytPromise
  ytPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      if (window.YT?.Player) resolve(window.YT)
      else reject(new Error('YouTube API unavailable'))
    }
    if (!document.querySelector('script[data-yt-api]')) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.dataset.ytApi = '1'
      script.onerror = () => reject(new Error('YouTube API blocked'))
      document.head.appendChild(script)
    }
    window.setTimeout(() => {
      if (window.YT?.Player) resolve(window.YT)
      else reject(new Error('YouTube API timeout'))
    }, 12000)
  })
  return ytPromise
}

export function PlayerProvider({ videoId, children }: { videoId: string; children: ReactNode }) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const pendingSeek = useRef<number | null>(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    let player: YTPlayer | null = null
    setReady(false)
    setError(false)
    setPlaying(false)
    setTime(0)

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return
        const el = mountRef.current
        if (!el) return
        player = new YT.Player(el, {
          videoId,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin: window.location.origin
          },
          events: {
            onReady: (e) => {
              if (cancelled) return
              setReady(true)
              setDuration(e.target.getDuration?.() ?? 0)
              if (pendingSeek.current !== null) {
                e.target.seekTo(pendingSeek.current, true)
                pendingSeek.current = null
              }
            },
            onStateChange: (e) => {
              setPlaying(e.data === 1)
              if (e.data === 1) setDuration(e.target.getDuration?.() ?? 0)
            },
            onError: () => setError(true)
          }
        })
        playerRef.current = player
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })

    return () => {
      cancelled = true
      try {
        playerRef.current?.destroy()
      } catch {
        /* ignore */
      }
      playerRef.current = null
    }
  }, [videoId])

  useEffect(() => {
    if (!ready) return
    const id = window.setInterval(() => {
      const p = playerRef.current
      if (!p) return
      try {
        const t = p.getCurrentTime()
        if (typeof t === 'number' && Number.isFinite(t)) setTime(t)
      } catch {
        /* player not ready */
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [ready])

  const seek = useCallback((sec: number, shouldPlay = true) => {
    const p = playerRef.current
    const target = Math.max(0, Math.floor(sec))
    if (!p || !ready) {
      pendingSeek.current = target
      setTime(target)
      return
    }
    try {
      p.seekTo(target, true)
      if (shouldPlay) p.playVideo()
      setTime(target)
    } catch {
      pendingSeek.current = target
    }
  }, [ready])

  const play = useCallback(() => {
    try {
      playerRef.current?.playVideo()
    } catch {
      /* ignore */
    }
  }, [])

  const pause = useCallback(() => {
    try {
      playerRef.current?.pauseVideo()
    } catch {
      /* ignore */
    }
  }, [])

  const toggle = useCallback(() => {
    if (playing) pause()
    else play()
  }, [playing, play, pause])

  const load = useCallback((id: string) => {
    try {
      playerRef.current?.loadVideoById({ videoId: id })
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo<PlayerControls>(
    () => ({ ready, playing, time, duration, error, mountRef, seek, toggle, play, pause, load }),
    [ready, playing, time, duration, error, seek, toggle, play, pause, load]
  )

  return <PlayerCtx.Provider value={value}>{children}</PlayerCtx.Provider>
}

export function StickyPlayer({ videoId, title }: { videoId: string; title: string }) {
  const player = usePlayer()
  const ui = usePrefs((s) => s.uiLang)
  const [mini, setMini] = useState(false)
  const [width, setWidth] = useState(360)
  const shellRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        setMini(window.scrollY > 320)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    const el = shellRef.current
    if (!el) return
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const expand = () => {
    setMini(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!player) return null
  const { ready, playing, time, duration, error, mountRef, toggle } = player
  const fullHeight = Math.round(width * (9 / 16))
  const miniHeight = 72
  const scale = miniHeight / fullHeight
  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0

  return (
    <div className="sticky top-0 z-30 -mx-4 mb-4 border-b border-line/70 bg-bg/95 backdrop-blur-xl">
      <div className={mini ? 'mx-auto flex max-w-[680px] items-center gap-2.5 px-3 py-2.5' : ''}>
        <div
          ref={shellRef}
          className={
            mini
              ? 'relative h-[72px] w-[128px] shrink-0 overflow-hidden rounded-xl bg-black'
              : 'relative aspect-video w-full overflow-hidden bg-black'
          }
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={
              mini
                ? { width: width, height: fullHeight, transform: `scale(${scale})` }
                : { width: '100%', height: '100%' }
            }
          >
            <div ref={mountRef} className="h-full w-full" />
          </div>

          {!ready && !error ? (
            <div className="absolute inset-0 grid place-items-center bg-surface2/95">
              <div className="flex flex-col items-center gap-2 text-muted">
                <Spinner className="h-5 w-5 text-accent" />
                <span className="text-[11px] font-medium">{t(ui, 'common.loadingVideo')}</span>
              </div>
            </div>
          ) : null}

          {error ? (
            <a
              href={`https://www.youtube.com/watch?v=${videoId}`}
              target="_blank"
              rel="noreferrer"
              className="absolute inset-0 grid place-items-center bg-surface2 text-center text-[12px] font-semibold text-muted"
            >
              <span className="flex flex-col items-center gap-1.5 px-4">
                <Video className="h-5 w-5" />
                Open on YouTube
              </span>
            </a>
          ) : null}

          {mini ? (
            <>
              <button className="absolute inset-0 z-10" onClick={expand} aria-label={t(ui, 'notes.expand')} />
              <span className="absolute bottom-1 left-1 z-20 rounded bg-black/60 px-1 py-0.5 text-[9px] font-bold tabular-nums text-white">
                {formatTime(time)}
              </span>
            </>
          ) : null}
        </div>

        {mini ? (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold leading-snug">{title}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[10.5px] tabular-nums text-muted">
                <Volume2 className="h-3 w-3" /> {formatTime(time)} / {duration ? formatTime(duration) : '—'}
              </p>
            </div>
            <button onClick={toggle} className="icon-btn h-10 w-10 shrink-0" aria-label={playing ? t(ui, 'a11y.pause') : t(ui, 'a11y.play')}>
              {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>
            <button onClick={expand} className="icon-btn h-10 w-10 shrink-0" aria-label={t(ui, 'notes.expand')}>
              <Maximize2 className="h-4 w-4" />
            </button>
          </>
        ) : null}
      </div>

      {mini ? (
        <div className="mx-auto h-0.5 max-w-[680px] overflow-hidden bg-line">
          <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 px-3 pb-2">
          <span className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-medium text-muted">
            <Expand className="h-3 w-3 shrink-0" /> {title}
          </span>
          <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
            {formatTime(time)} / {duration ? formatTime(duration) : '—'}
          </span>
        </div>
      )}
    </div>
  )
}
