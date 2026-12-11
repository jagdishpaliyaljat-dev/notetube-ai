import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardPaste,
  KeyRound,
  Link2,
  ListVideo,
  Play,
  Sparkles,
  Wand2
} from 'lucide-react'
import { api } from '@/lib/api'
import { DEMO_VIDEO } from '@/data/demo'
import { parseYouTubePlaylistUrl, parseYouTubeUrl, watchUrl } from '@/lib/youtube'
import { errorText } from '@/lib/errors'
import { formatDuration, notesLanguageLabel, relativeDate } from '@/lib/format'
import { t } from '@/lib/i18n'
import { readClipboard } from '@/lib/clipboard'
import { useSettings } from '@/lib/settings'
import type { NoteRecord, NotesLang, NotesStyle } from '@/lib/types'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { Header } from '@/components/Header'
import { LocalBadge } from '@/components/LocalBadge'
import { ThemeButton } from '@/components/ThemeButton'
import { Thumb } from '@/components/Thumb'
import { Segmented } from '@/components/Segmented'
import { ErrorBanner, Spinner } from '@/components/StateViews'
import { Screen } from '@/components/Screen'

function RecentRow({ note }: { note: NoteRecord }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Link
      to={`/notes/${note.id}`}
      className="group flex items-center gap-3.5 rounded-2xl border border-line/70 bg-surface/80 p-2.5 transition-all hover:border-accent/35 active:scale-[0.99]"
      aria-label={t(ui, 'a11y.openNotes', { title: note.data.title })}
    >
      <Thumb src={note.data.thumbnail} alt="" className="h-14 w-24 shrink-0" rounded="rounded-xl" showPlay={false} />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="line-clamp-2 text-[13.5px] font-bold leading-snug tracking-[-0.01em]">{note.data.title}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-muted">
          <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-ink/80">{notesLanguageLabel(note.data.language, ui)}</span>
          <span>{note.data.mcqs.length} MCQ</span>
          <span aria-hidden="true">·</span>
          <span>{relativeDate(note.createdAt, ui)}</span>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted/70 transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
    </Link>
  )
}

export function HomeScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const notesLang = usePrefs((s) => s.notesLang)
  const style = usePrefs((s) => s.style)
  const mcqCount = usePrefs((s) => s.mcqCount)
  const setNotesLang = usePrefs((s) => s.setNotesLang)
  const setStyle = usePrefs((s) => s.setStyle)
  const setMcqCount = usePrefs((s) => s.setMcqCount)
  const hasKey = useSettings((s) => Boolean(s.apiKey.trim()))

  const [input, setInput] = useState('')
  const [touched, setTouched] = useState(false)
  const [customOpen, setCustomOpen] = useState(
    () => typeof mcqCount === 'number' && ![10, 20, 30, 50].includes(mcqCount)
  )
  const [customDraft, setCustomDraft] = useState(
    () => (typeof mcqCount === 'number' ? String(mcqCount) : '40')
  )
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null)
  const navigate = useNavigate()
  const qc = useQueryClient()

  const parsed = useMemo(() => parseYouTubeUrl(input), [input])
  const parsedPlaylist = useMemo(() => parseYouTubePlaylistUrl(input), [input])
  const showFormatError = touched && input.trim().length > 0 && !parsed && !parsedPlaylist

  const playlistQuery = useQuery({
    queryKey: ['playlist', parsedPlaylist?.playlistId ?? 'none'],
    queryFn: () => api.getPlaylist(input),
    enabled: Boolean(parsedPlaylist),
    staleTime: 10 * 60_000,
    retry: 0
  })

  const playlist = playlistQuery.data
  const activeVideoId = parsed?.videoId ?? selectedVideoId ?? playlist?.items[0]?.videoId ?? null
  const activeVideoUrl = activeVideoId ? watchUrl(activeVideoId) : input.trim()

  const metaQuery = useQuery({
    queryKey: ['meta', activeVideoId ?? 'none'],
    queryFn: () => api.getMeta(activeVideoUrl),
    enabled: Boolean(activeVideoId),
    staleTime: 10 * 60_000,
    retry: 0
  })

  const recentQuery = useQuery({
    queryKey: ['notes', 'recent'],
    queryFn: () => api.listNotes(),
    staleTime: 15_000
  })

  const start = useMutation({
    mutationFn: async () => {
      if (!activeVideoId) throw new Error('INVALID_URL')
      return api.startGeneration({
        videoId: activeVideoId,
        url: activeVideoUrl,
        options: { language: notesLang, style, mcqCount }
      })
    },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['notes'] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
      if (res.notesId) {
        toast(t(ui, 'toast.notesSaved'), 'success')
        navigate(`/notes/${res.notesId}`)
      } else if (res.jobId) {
        navigate(`/processing/${res.jobId}`)
      }
    }
  })

  const paste = async () => {
    const text = await readClipboard()
    if (!text) {
      toast(t(ui, 'home.pasteDenied'), 'error')
      return
    }
    setInput(text.trim())
    setTouched(true)
  }

  const generate = () => {
    setTouched(true)
    if (!activeVideoId || metaQuery.isError) return
    if (!metaQuery.data || metaQuery.data.isLive) return
    start.mutate()
  }

  const meta = metaQuery.data
  const blocked = Boolean(meta?.isLive)
  const canGenerate = Boolean(activeVideoId && meta && !meta.isLive && !start.isPending)

  const recent = recentQuery.data ?? []
  const savedVideoIds = useMemo(() => new Set(recent.map((r) => r.videoId)), [recent])
  const stateError = metaQuery.isError
    ? errorText(ui, metaQuery.error)
    : playlistQuery.isError
      ? errorText(ui, playlistQuery.error)
      : null

  return (
    <>
      <Header
        right={
          <>
            <LocalBadge />
            <ThemeButton />
          </>
        }
      />
      <Screen className="pb-nav">
        {/* Minimal editorial hero */}
        <section className="relative animate-fade-up pb-6 pt-2">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-6 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-accent/12 blur-3xl"
          />
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-surface/80 px-3 py-1 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                {t(ui, 'home.kicker')}
              </span>
            </div>

            <h1 className="mt-4 text-[32px] font-black leading-[1.06] tracking-[-0.03em] sm:text-[36px]">
              {t(ui, 'home.title')}{' '}
              <span className="bg-gradient-to-r from-accent to-accent/70 bg-clip-text text-transparent">
                {t(ui, 'home.titleAccent')}
              </span>
            </h1>
            <p className="mt-2.5 max-w-[46ch] text-[13.5px] leading-relaxed text-muted">
              {t(ui, 'home.subtitle')}
            </p>
          </div>
        </section>

        {/* Studio command card */}
        <section
          className="animate-fade-up rounded-[24px] border border-line/90 bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
          style={{ animationDelay: '40ms' }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted" htmlFor="yt-link">
              {t(ui, 'home.inputLabel')}
            </label>
            <button
              type="button"
              onClick={() => setInput(DEMO_VIDEO.url)}
              className="inline-flex items-center gap-1 rounded-full bg-accent-soft/80 px-2.5 py-1 text-[10.5px] font-bold text-accent transition-opacity hover:opacity-85"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              {t(ui, 'home.demo')}
            </button>
          </div>

          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="yt-link"
              className={`field h-12 rounded-2xl pl-10 pr-[82px] text-[14px] ${
                showFormatError ? 'border-bad' : 'focus:border-accent'
              }`}
              placeholder={t(ui, 'home.placeholder')}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                setSelectedVideoId(null)
              }}
              onBlur={() => setTouched(true)}
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={showFormatError}
              aria-describedby="yt-help"
            />
            <button
              type="button"
              onClick={() => void paste()}
              className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5 rounded-xl bg-surface2 px-3 py-2 text-[11.5px] font-bold text-ink transition-colors hover:bg-line/60"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              {t(ui, 'home.paste')}
            </button>
          </div>

          <p id="yt-help" className={`mt-2 text-[11.5px] ${showFormatError ? 'font-semibold text-bad' : 'text-muted'}`}>
            {showFormatError ? t(ui, 'home.invalidUrl') : t(ui, 'home.helper')}
          </p>

          {parsedPlaylist && playlistQuery.isLoading ? (
            <div className="mt-3.5 space-y-2 rounded-2xl border border-line/70 bg-surface2/40 p-3">
              <div className="skeleton h-3.5 w-1/2" />
              <div className="skeleton h-12 w-full rounded-xl" />
              <div className="skeleton h-12 w-full rounded-xl" />
            </div>
          ) : null}

          {playlist ? (
            <div className="animate-fade-up mt-3.5 rounded-2xl border border-accent/25 bg-accent-soft/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ListVideo className="h-4 w-4 shrink-0 text-accent" />
                  <p className="truncate text-[12.5px] font-bold">{playlist.title}</p>
                </div>
                <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                  {playlist.items.length} {ui === 'hi' ? 'वीडियो' : 'videos'}
                </span>
              </div>
              <div className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                {playlist.items.map((item) => {
                  const selected = activeVideoId === item.videoId
                  const saved = savedVideoIds.has(item.videoId)
                  return (
                    <button
                      key={item.videoId}
                      type="button"
                      onClick={() => setSelectedVideoId(item.videoId)}
                      className={`flex w-full items-center gap-2.5 rounded-xl border p-1.5 text-left transition-all ${
                        selected
                          ? 'border-accent bg-surface shadow-xs'
                          : 'border-transparent bg-surface/60 hover:bg-surface'
                      }`}
                    >
                      <span className="w-5 shrink-0 text-center text-[10px] font-extrabold tabular-nums text-muted">
                        {String(item.index).padStart(2, '0')}
                      </span>
                      <Thumb src={item.thumbnail} alt="" className="h-10 w-16 shrink-0" rounded="rounded-lg" showPlay={false} />
                      <span className="min-w-0 flex-1 line-clamp-2 text-[11.5px] font-bold leading-snug">
                        {item.title}
                      </span>
                      {saved ? (
                        <span className="shrink-0 rounded-md bg-good-soft px-1.5 py-0.5 text-[9.5px] font-bold text-good">
                          ✓
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {activeVideoId && metaQuery.isLoading ? (
            <div className="mt-3.5 flex items-center gap-3 rounded-2xl border border-line/70 bg-surface2/40 p-2.5">
              <div className="skeleton h-12 w-[86px] rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-4/5" />
                <div className="skeleton h-2.5 w-2/5" />
              </div>
            </div>
          ) : null}

          {meta ? (
            <div className="animate-fade-up mt-3.5 rounded-2xl border border-line/80 bg-surface2/35 p-2.5">
              <div className="flex items-center gap-3">
                <Thumb src={meta.thumbnail} alt={meta.title} className="h-12 w-[86px]" rounded="rounded-xl" showPlay={false} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[13px] font-bold leading-snug">{meta.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-medium text-muted">
                    <span className="truncate">{meta.channel}</span>
                    {meta.durationSec > 0 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(meta.durationSec, ui)}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-good-soft text-good">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {meta.isLive ? (
                  <span className="rounded-md bg-bad-soft px-2 py-0.5 text-[10px] font-bold text-bad">{t(ui, 'home.liveBlocked')}</span>
                ) : meta.captions === null ? (
                  <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                    {ui === 'hi' ? 'Gemini पूरा वीडियो देखेगा' : 'Gemini will watch the whole video'}
                  </span>
                ) : (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      meta.captions === false ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good'
                    }`}
                  >
                    {meta.captions === false ? t(ui, 'home.captionsNo') : t(ui, 'home.captionsYes')}
                  </span>
                )}
              </div>
            </div>
          ) : null}

          {stateError ? (
            <div className="mt-3.5">
              <ErrorBanner message={stateError} onRetry={() => void metaQuery.refetch()} retryLabel={t(ui, 'common.tryAgain')} />
            </div>
          ) : null}

          <div className="my-4 h-px bg-line/70" />

          {/* Compact preferences */}
          <div className="space-y-3.5">
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                {t(ui, 'home.langLabel')}
              </span>
              <Segmented<NotesLang>
                ariaLabel={t(ui, 'home.langLabel')}
                value={notesLang}
                onChange={setNotesLang}
                options={[
                  { value: 'hi', label: 'हिंदी' },
                  { value: 'en', label: 'English' },
                  { value: 'hinglish', label: 'Hinglish' }
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'detailed', title: t(ui, 'home.styleDetailed'), sub: t(ui, 'home.styleDetailedSub') },
                  { value: 'short', title: t(ui, 'home.styleShort'), sub: t(ui, 'home.styleShortSub') }
                ] as { value: NotesStyle; title: string; sub: string }[]
              ).map((opt) => {
                const active = style === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStyle(opt.value)}
                    data-active={active}
                    className={`rounded-2xl border px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'border-accent/60 bg-accent-soft/65'
                        : 'border-line/80 bg-surface2/30 hover:border-line'
                    }`}
                    aria-pressed={active}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className={`text-[12.5px] font-bold ${active ? 'text-accent' : 'text-ink'}`}>{opt.title}</span>
                      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-accent' : 'bg-transparent'}`} />
                    </span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{opt.sub}</span>
                  </button>
                )
              })}
            </div>

            <div className="rounded-2xl border border-line/80 bg-surface2/30 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] font-bold text-muted">{t(ui, 'home.mcqLabel')}</span>
                <div className="flex flex-wrap items-center gap-1">
                  {[10, 20, 30, 50].map((n) => {
                    const active = !customOpen && mcqCount === n
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setCustomOpen(false)
                          setMcqCount(n)
                        }}
                        data-active={active}
                        className={`rounded-xl px-2.5 py-1 text-[12px] font-bold transition-all ${
                          active
                            ? 'bg-accent text-accent-ink shadow-sm'
                            : 'text-muted hover:text-ink'
                        }`}
                        aria-pressed={active}
                      >
                        {n}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setCustomOpen(false)
                      setMcqCount('auto')
                    }}
                    data-active={!customOpen && mcqCount === 'auto'}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[12px] font-bold transition-all ${
                      !customOpen && mcqCount === 'auto'
                        ? 'bg-accent text-accent-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                    aria-pressed={!customOpen && mcqCount === 'auto'}
                  >
                    <Sparkles className="h-3 w-3" />
                    {ui === 'hi' ? 'ऑटो' : 'Auto'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomOpen(true)
                      const num = Math.max(5, Math.min(200, Number(customDraft) || 40))
                      setCustomDraft(String(num))
                      setMcqCount(num)
                    }}
                    data-active={customOpen}
                    className={`rounded-xl px-2.5 py-1 text-[12px] font-bold transition-all ${
                      customOpen
                        ? 'bg-accent text-accent-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                    aria-pressed={customOpen}
                  >
                    {ui === 'hi' ? 'कस्टम' : 'Custom'}
                  </button>
                </div>
              </div>

              {customOpen ? (
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/60 pt-2">
                  <span className="text-[11px] font-medium text-muted">
                    {ui === 'hi' ? 'कस्टम संख्या (5–200):' : 'Custom limit (5–200):'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    step={5}
                    value={customDraft}
                    onChange={(e) => {
                      setCustomDraft(e.target.value)
                      const n = Number(e.target.value)
                      if (Number.isFinite(n) && n >= 1) {
                        setMcqCount(Math.max(1, Math.min(200, Math.round(n))))
                      }
                    }}
                    onBlur={() => {
                      const n = Math.max(5, Math.min(200, Math.round(Number(customDraft) || 40)))
                      setCustomDraft(String(n))
                      setMcqCount(n)
                    }}
                    className="field h-8 w-20 rounded-xl px-2 text-center text-[12.5px] font-bold tabular-nums"
                    aria-label={ui === 'hi' ? 'कस्टम MCQ संख्या' : 'Custom MCQ limit'}
                  />
                </div>
              ) : mcqCount === 'auto' ? (
                <p className="mt-1.5 text-[10.5px] font-medium text-accent">
                  {ui === 'hi'
                    ? 'AI वीडियो के हिसाब से अधिकतम संभव प्रश्न बनाएगा (Q&A वीडियो के सभी प्रश्न शामिल)'
                    : 'AI generates max possible MCQs from the video (includes all Q&As in question videos)'}
                </p>
              ) : null}
            </div>
          </div>

          {start.isError ? (
            <div className="mt-4">
              <ErrorBanner message={errorText(ui, start.error)} retryLabel={t(ui, 'common.tryAgain')} />
            </div>
          ) : null}

          <button
            className="btn btn-primary mt-4 h-12 w-full rounded-2xl text-[14.5px] shadow-[0_10px_24px_-8px_var(--c-accent)] disabled:shadow-none"
            onClick={generate}
            disabled={!canGenerate || blocked}
          >
            {start.isPending ? <Spinner className="h-4 w-4" /> : <Wand2 className="h-4 w-4" />}
            {t(ui, 'home.generate')}
            {!start.isPending && canGenerate ? <ArrowRight className="h-4 w-4" /> : null}
          </button>

          <p className="mt-2 text-center text-[10.5px] font-medium text-muted">
            {meta?.durationSec ? `${formatDuration(meta.durationSec, ui)} · ` : ''}
            {mcqCount === 'auto'
              ? ui === 'hi'
                ? 'Auto (अधिकतम MCQ)'
                : 'Auto (Max MCQs)'
              : `${mcqCount} ${t(ui, 'home.mcqUnit')}`}{' '}
            · {notesLanguageLabel(notesLang, ui)}
          </p>
        </section>

        {/* Minimal API key notice when running in demo mode */}
        {!hasKey ? (
          <Link
            to="/profile"
            className="mt-4 flex items-center gap-3 rounded-2xl border border-accent/25 bg-accent-soft/45 px-3.5 py-2.5 transition-colors hover:bg-accent-soft/70"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
              <KeyRound className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-bold text-ink">
                {t(ui, 'home.mock')} · {ui === 'hi' ? 'Gemini API key जोड़ें' : 'Add Gemini API key'}
              </span>
              <span className="block truncate text-[10.5px] text-muted">{t(ui, 'home.mockSub')}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-accent" />
          </Link>
        ) : null}

        {/* Recent notes */}
        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted">
              {t(ui, 'home.recent')}
            </h2>
            {recent.length > 0 ? (
              <Link to="/library" className="inline-flex items-center gap-0.5 text-[12px] font-bold text-accent">
                {t(ui, 'common.viewAll')}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>

          {recentQuery.isLoading ? (
            <div className="space-y-2">
              <div className="skeleton h-[76px] rounded-2xl" />
              <div className="skeleton h-[76px] rounded-2xl" />
            </div>
          ) : recent.length ? (
            <div className="space-y-2">
              {recent.slice(0, 3).map((note) => (
                <RecentRow key={note.id} note={note} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line/90 bg-surface/40 px-5 py-7 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-accent/70" />
              <p className="mt-2 text-[13.5px] font-bold">{t(ui, 'home.recentEmpty')}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{t(ui, 'home.recentEmptySub')}</p>
            </div>
          )}
        </section>

        {/* Minimal 3-step rail */}
        <section className="mt-7 mb-2">
          <h2 className="mb-3 text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted">
            {t(ui, 'home.howItWorks')}
          </h2>
          <div className="grid grid-cols-3 divide-x divide-line/70 rounded-2xl border border-line/80 bg-surface/60 py-3">
            {[
              { step: '01', text: t(ui, 'home.how1') },
              { step: '02', text: t(ui, 'home.how2') },
              { step: '03', text: t(ui, 'home.how3') }
            ].map((item) => (
              <div key={item.step} className="px-3">
                <span className="text-[10px] font-black tracking-[0.14em] text-accent">{item.step}</span>
                <p className="mt-1 text-[11px] font-semibold leading-snug text-ink/90">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </Screen>
    </>
  )
}
