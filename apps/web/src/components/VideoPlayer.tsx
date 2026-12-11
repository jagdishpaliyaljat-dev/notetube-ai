import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject
} from 'react'
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX
} from 'lucide-react'
import { formatTime } from '@/lib/format'
import { usePrefs } from '@/store/prefs'
import { t } from '@/lib/i18n'
import { Spinner } from './StateViews'

interface YTPlayerExtended extends YTPlayer {
  setPlaybackRate?: (rate: number) => void
  getIframe?: () => HTMLIFrameElement
}

interface PlayerControls {
  ready: boolean
  playing: boolean
  ended: boolean
  time: number
  duration: number
  error: boolean
  mountRef: RefObject<HTMLDivElement | null>
  seek: (sec: number, play?: boolean) => void
  toggle: () => void
  play: () => void
  pause: () => void
  load: (videoId: string) => void
  setPlaybackRate: (rate: number) => void
  playbackRate: number
  setVolume: (volume: number) => void
  enterFullscreen: () => void
  exitFullscreen: () => void
  isFullscreen: boolean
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

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]

/**
 * Player state shared with the notes screen. The YouTube iframe is only a
 * video surface: its own controls, title, watermark and end screen are always
 * hidden. `PremiumVideoPlayer` draws the only UI the user ever sees.
 */
export function PlayerProvider({
  videoId,
  chapters = [],
  children
}: {
  videoId: string
  chapters?: Array<{ time: number; label: string }>
  children: ReactNode
}) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<YTPlayerExtended | null>(null)
  const pendingSeek = useRef<number | null>(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState(false)
  const [playbackRate, setPlaybackRateState] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setError(false)
    setPlaying(false)
    setEnded(false)
    setTime(0)

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return
        const el = mountRef.current
        if (!el) return
        const player = new YT.Player(el, {
          videoId,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin: window.location.origin,
            controls: 0,
            showinfo: 0,
            iv_load_policy: 3,
            fs: 0,
            cc_load_policy: 0,
            disablekb: 1
          },
          events: {
            onReady: (e) => {
              if (cancelled) return
              setReady(true)
              setDuration(e.target.getDuration?.() ?? 0)
              ;(e.target as YTPlayerExtended).setPlaybackRate?.(playbackRate)
              if (pendingSeek.current !== null) {
                e.target.seekTo(pendingSeek.current, true)
                pendingSeek.current = null
              }
            },
            onStateChange: (e) => {
              if (e.data === 1) {
                setPlaying(true)
                setEnded(false)
                setDuration(e.target.getDuration?.() ?? 0)
              } else if (e.data === 2 || e.data === 0) {
                setPlaying(false)
                if (e.data === 0) setEnded(true)
              }
              // Buffering (3), cued (5) and unstarted (-1) keep the current
              // visual state so the poster never flashes during a seek.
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
    // playbackRate is applied on ready; changing it must not recreate the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId])

  useEffect(() => {
    if (!ready) return
    const id = window.setInterval(() => {
      const p = playerRef.current
      if (!p) return
      try {
        const current = p.getCurrentTime()
        if (typeof current === 'number' && Number.isFinite(current)) setTime(current)
      } catch {
        /* player not ready */
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [ready])

  const seek = useCallback((sec: number, shouldPlay = true) => {
    const p = playerRef.current
    const target = Math.max(0, Math.floor(sec))
    setEnded(false)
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

  const setPlaybackRate = useCallback((rate: number) => {
    try {
      playerRef.current?.setPlaybackRate?.(rate)
      setPlaybackRateState(rate)
    } catch {
      /* ignore */
    }
  }, [])

  const setVolume = useCallback((volume: number) => {
    try {
      playerRef.current?.setVolume?.(Math.round(Math.min(1, Math.max(0, volume)) * 100))
    } catch {
      /* ignore */
    }
  }, [])

  const enterFullscreen = useCallback(() => {
    const p = playerRef.current
    if (!p) return
    try {
      const iframe = p.getIframe?.()
      if (iframe?.requestFullscreen) {
        void iframe.requestFullscreen()
        setIsFullscreen(true)
      }
    } catch {
      /* ignore */
    }
  }, [])

  const exitFullscreen = useCallback(() => {
    try {
      if (document.exitFullscreen) {
        void document.exitFullscreen()
        setIsFullscreen(false)
      }
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo<PlayerControls>(
    () => ({
      ready,
      playing,
      ended,
      time,
      duration,
      error,
      mountRef,
      seek,
      toggle,
      play,
      pause,
      load,
      setPlaybackRate,
      playbackRate,
      setVolume,
      enterFullscreen,
      exitFullscreen,
      isFullscreen
    }),
    [
      ready,
      playing,
      ended,
      time,
      duration,
      error,
      seek,
      toggle,
      play,
      pause,
      load,
      setPlaybackRate,
      playbackRate,
      setVolume,
      enterFullscreen,
      exitFullscreen,
      isFullscreen
    ]
  )

  return <PlayerCtx.Provider value={value}>{children}</PlayerCtx.Provider>
}

/**
 * A Netflix-style video surface: no YouTube branding, no YouTube controls,
 * no hover UI. The iframe can never receive pointer events, so its chrome is
 * unreachable; every control below is ours.
 */
export function PremiumVideoPlayer({
  videoId,
  title,
  chapters = []
}: {
  videoId: string
  title: string
  chapters?: Array<{ time: number; label: string }>
}) {
  const player = usePlayer()
  const ui = usePrefs((s) => s.uiLang)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const flashTimer = useRef<number | undefined>(undefined)
  const playingRef = useRef(false)

  const [showControls, setShowControls] = useState(true)
  const [volume, setVolumeState] = useState(1)
  const [lastVolume, setLastVolume] = useState(1)
  const [speedOpen, setSpeedOpen] = useState(false)
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [isFs, setIsFs] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [dragTime, setDragTime] = useState(0)
  const [flash, setFlash] = useState<'play' | 'pause' | null>(null)

  const playing = player?.playing ?? false
  const ended = player?.ended ?? false
  const duration = player?.duration ?? 0
  const time = player?.time ?? 0

  useEffect(() => {
    playingRef.current = playing
  }, [playing])

  const scheduleHide = useCallback(() => {
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => {
      if (playingRef.current) setShowControls(false)
    }, 2800)
  }, [])

  const revealControls = useCallback(() => {
    setShowControls(true)
    if (playingRef.current) scheduleHide()
  }, [scheduleHide])

  useEffect(() => {
    if (playing) scheduleHide()
    else {
      window.clearTimeout(hideTimer.current)
      setShowControls(true)
    }
    return () => window.clearTimeout(hideTimer.current)
  }, [playing, scheduleHide])

  const applyVolume = player?.setVolume
  useEffect(() => {
    applyVolume?.(volume)
  }, [volume, applyVolume])

  useEffect(() => {
    return () => {
      window.clearTimeout(hideTimer.current)
      window.clearTimeout(flashTimer.current)
    }
  }, [])

  useEffect(() => {
    const onChange = () => setIsFs(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {})
    } else {
      void el.requestFullscreen?.().catch(() => {})
    }
  }, [])

  const doToggle = useCallback(() => {
    if (!player) return
    const willPlay = !player.playing
    player.toggle()
    revealControls()
    setFlash(willPlay ? 'play' : 'pause')
    window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(null), 550)
  }, [player, revealControls])

  const replay = useCallback(() => {
    player?.seek(0, true)
    revealControls()
  }, [player, revealControls])

  const toggleMute = useCallback(() => {
    if (volume > 0) {
      setLastVolume(volume)
      setVolumeState(0)
    } else {
      setVolumeState(lastVolume || 0.5)
    }
  }, [volume, lastVolume])

  const ratioFromX = useCallback(
    (clientX: number) => {
      const el = barRef.current
      if (!el || duration <= 0) return 0
      const rect = el.getBoundingClientRect()
      return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    },
    [duration]
  )

  const onBarDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!player || duration <= 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    setDragTime(ratioFromX(e.clientX) * duration)
  }

  const onBarMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragTime(ratioFromX(e.clientX) * duration)
  }

  const onBarUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    const target = ratioFromX(e.clientX) * duration
    player?.seek(target, true)
    setDragging(false)
    revealControls()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!player) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault()
          doToggle()
          break
        case 'ArrowLeft':
        case 'j':
          e.preventDefault()
          player.seek(Math.max(0, player.time - 10))
          break
        case 'ArrowRight':
        case 'l':
          e.preventDefault()
          player.seek(Math.min(player.duration, player.time + 10))
          break
        case 'ArrowUp':
          e.preventDefault()
          setVolumeState((v) => Math.min(1, v + 0.1))
          break
        case 'ArrowDown':
          e.preventDefault()
          setVolumeState((v) => Math.max(0, v - 0.1))
          break
        case 'm':
          e.preventDefault()
          toggleMute()
          break
        case 'f':
          e.preventDefault()
          toggleFullscreen()
          break
        case 'Escape':
          setSpeedOpen(false)
          setVolumeOpen(false)
          break
        case '>':
        case '.': {
          e.preventDefault()
          const idx = PLAYBACK_RATES.indexOf(player.playbackRate)
          if (idx < PLAYBACK_RATES.length - 1) player.setPlaybackRate(PLAYBACK_RATES[idx + 1])
          break
        }
        case '<':
        case ',': {
          e.preventDefault()
          const idx = PLAYBACK_RATES.indexOf(player.playbackRate)
          if (idx > 0) player.setPlaybackRate(PLAYBACK_RATES[idx - 1])
          break
        }
      }
      revealControls()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [player, doToggle, toggleMute, toggleFullscreen, revealControls])

  if (!player) return null

  const { ready, error, mountRef, seek, playbackRate } = player
  const shownTime = dragging ? dragTime : time
  const progress = duration > 0 ? Math.min(100, (shownTime / duration) * 100) : 0
  const currentChapter = chapters
    .slice()
    .reverse()
    .find((chapter) => time >= chapter.time)

  return (
    <div
      ref={containerRef}
      className="premium-player relative aspect-video w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/5"
      onPointerMove={revealControls}
      onPointerDown={revealControls}
      onTouchStart={revealControls}
    >
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Tap surface while playing: the only thing the user can touch is us. */}
      {playing && !ended ? (
        <button
          type="button"
          className="absolute inset-0 z-10 cursor-default"
          onClick={doToggle}
          aria-label={t(ui, 'a11y.pause')}
          tabIndex={-1}
        />
      ) : null}

      {/* Poster cover: hides the YouTube paused frame, title, logo and end screen. */}
      {!playing ? (
        <div className="absolute inset-0 z-10">
          <img
            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-60"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/25" />
          <button
            type="button"
            onClick={ended ? replay : doToggle}
            className="absolute inset-0 grid place-items-center"
            aria-label={ended ? t(ui, 'player.replay') : playing ? t(ui, 'a11y.pause') : t(ui, 'a11y.play')}
          >
            <span className="grid h-16 w-16 place-items-center rounded-full bg-accent text-white shadow-[0_0_0_10px_rgba(255,255,255,0.08),0_18px_40px_-10px_rgba(0,0,0,0.9)] transition-transform duration-200 hover:scale-105 active:scale-95">
              {ended ? <RotateCcw className="h-6 w-6" /> : <Play className="ml-0.5 h-6 w-6 fill-current" />}
            </span>
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-white drop-shadow">{title}</p>
              <p className="mt-0.5 truncate text-[10.5px] font-medium text-white/60">
                {ended ? t(ui, 'player.replay') : currentChapter?.label ?? t(ui, 'player.nowPlaying')}
              </p>
            </div>
            {duration > 0 ? (
              <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white/80 backdrop-blur">
                {formatTime(duration)}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Loading and error covers. */}
      {!ready && !error ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/70">
          <div className="flex flex-col items-center gap-3 text-white/90">
            <Spinner className="h-6 w-6 text-accent" />
            <span className="text-[11px] font-medium">{t(ui, 'common.loadingVideo')}</span>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/85 px-6 text-center">
          <div className="flex flex-col items-center gap-2 text-white/90">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-xl">⚠</span>
            <p className="text-[13px] font-bold">{t(ui, 'player.unavailable')}</p>
            <p className="max-w-[260px] text-[11px] text-white/60">{t(ui, 'player.unavailableSub')}</p>
          </div>
        </div>
      ) : null}

      {/* Center feedback on play/pause taps. */}
      {flash ? (
        <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
          <span
            key={flash}
            className="animate-pop grid h-16 w-16 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
          >
            {flash === 'play' ? <Play className="ml-0.5 h-6 w-6 fill-current" /> : <Pause className="h-6 w-6" />}
          </span>
        </div>
      ) : null}

      {/* Our controls. */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="bg-gradient-to-t from-black/95 via-black/50 to-transparent px-3 pb-2.5 pt-12">
          <div
            ref={barRef}
            role="slider"
            aria-label={t(ui, 'player.seek')}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(shownTime)}
            tabIndex={0}
            onPointerDown={onBarDown}
            onPointerMove={onBarMove}
            onPointerUp={onBarUp}
            onPointerCancel={() => setDragging(false)}
            className="relative -mx-1 cursor-pointer touch-none px-1 py-2.5"
          >
            <div className="relative h-1 rounded-full bg-white/20">
              <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${progress}%` }} />
              {chapters.map((chapter, i) =>
                duration > 0 ? (
                  <span
                    key={i}
                    title={chapter.label}
                    className="absolute top-1/2 h-2 w-[2px] -translate-y-1/2 rounded-full bg-white/50"
                    style={{ left: `${Math.min(100, (chapter.time / duration) * 100)}%` }}
                  />
                ) : null
              )}
              <span
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
                style={{ left: `${progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={doToggle}
              className="grid h-11 w-11 place-items-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-95"
              aria-label={playing ? t(ui, 'a11y.pause') : t(ui, 'a11y.play')}
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={() => seek(Math.max(0, time - 10))}
              className="grid h-9 w-9 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white active:scale-95"
              aria-label={t(ui, 'player.rewind')}
            >
              <SkipBack className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => seek(Math.min(duration || time + 10, time + 10))}
              className="grid h-9 w-9 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white active:scale-95"
              aria-label={t(ui, 'player.forward')}
            >
              <SkipForward className="h-[18px] w-[18px]" />
            </button>
            <span className="ml-1 hidden text-[11px] font-semibold tabular-nums text-white/80 sm:inline">
              {formatTime(shownTime)}
              <span className="text-white/40"> / {duration ? formatTime(duration) : '--:--'}</span>
            </span>

            <div className="mx-auto" />

            {currentChapter ? (
              <span className="mr-1 hidden max-w-[150px] truncate rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/70 md:inline">
                {currentChapter.label}
              </span>
            ) : null}

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSpeedOpen((open) => !open)
                  setVolumeOpen(false)
                }}
                className="grid h-9 min-w-9 place-items-center rounded-full px-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                aria-label={t(ui, 'player.speed')}
                aria-expanded={speedOpen}
              >
                <span className="text-[11px] font-bold tabular-nums">{playbackRate}x</span>
              </button>
              {speedOpen ? (
                <div className="absolute bottom-full right-0 mb-2 w-24 rounded-xl border border-white/10 bg-black/95 p-1 shadow-2xl">
                  {PLAYBACK_RATES.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        player.setPlaybackRate(rate)
                        setSpeedOpen(false)
                      }}
                      className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors ${
                        playbackRate === rate ? 'bg-accent text-white' : 'text-white/90 hover:bg-white/10'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setVolumeOpen((open) => !open)
                  setSpeedOpen(false)
                }}
                className="grid h-9 w-9 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                aria-label={volume > 0 ? t(ui, 'player.mute') : t(ui, 'player.unmute')}
              >
                {volume > 0 ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
              </button>
              {volumeOpen ? (
                <div className="absolute bottom-full right-0 mb-2 flex w-40 items-center gap-2 rounded-xl border border-white/10 bg-black/95 p-2.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
                    aria-label={volume > 0 ? t(ui, 'player.mute') : t(ui, 'player.unmute')}
                  >
                    {volume > 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolumeState(Number(e.target.value))}
                    className="nt-volume h-1 w-full cursor-pointer appearance-none rounded-full"
                    style={{
                      background: `linear-gradient(to right, #fff ${volume * 100}%, rgba(255,255,255,0.22) ${volume * 100}%)`
                    }}
                    aria-label={t(ui, 'player.mute')}
                  />
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="grid h-9 w-9 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white active:scale-95"
              aria-label={isFs ? t(ui, 'player.exitFullscreen') : t(ui, 'player.fullscreen')}
            >
              {isFs ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        /* The YouTube iframe is a pure video surface: no hover, no clicks. */
        .premium-player iframe {
          pointer-events: none !important;
          border: 0;
        }
        .premium-player:fullscreen {
          aspect-ratio: auto;
          width: 100%;
          height: 100%;
          border-radius: 0;
        }
        .premium-player:fullscreen iframe {
          width: 100% !important;
          height: 100% !important;
        }
        .nt-volume::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: #fff;
          cursor: pointer;
        }
        .nt-volume::-moz-range-thumb {
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: #fff;
          border: none;
          cursor: pointer;
        }
      `}</style>
    </div>
  )
}
