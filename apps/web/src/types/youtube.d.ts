export {}

declare global {
  interface YTPlayer {
    playVideo: () => void
    pauseVideo: () => void
    stopVideo: () => void
    seekTo: (seconds: number, allowSeekAhead: boolean) => void
    getCurrentTime: () => number
    getDuration: () => number
    getPlayerState: () => number
    loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void
    setVolume: (v: number) => void
    setPlaybackRate?: (rate: number) => void
    getIframe?: () => HTMLIFrameElement
    getPlaylist?: () => string[]
    destroy: () => void
  }

  interface YTPlayerEvent {
    target: YTPlayer
    data: number
  }

  interface YTNamespace {
    Player: new (
      element: HTMLElement | string,
      options: {
        videoId?: string
        host?: string
        playerVars?: Record<string, string | number>
        events?: {
          onReady?: (e: { target: YTPlayer }) => void
          onStateChange?: (e: YTPlayerEvent) => void
          onError?: (e: YTPlayerEvent) => void
        }
      }
    ) => YTPlayer
    PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number }
  }

  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}
