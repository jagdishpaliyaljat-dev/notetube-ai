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
import { bundledApiKey, bundledStatsFor, useSettings } from '@/lib/settings'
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
import { Reveal } from '@/components/Reveal'

function RecentRow({ note }: { note: NoteRecord }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Link
      to={`/notes/${note.id}`}
      className="group lift flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-2.5 shadow-[var(--shadow-card)] active:scale-[0.99]"
      aria-label={t(ui, 'a11y.openNotes', { title: note.data.title })}
    >
      <Thumb src={note.data.thumbnail} alt="" className="h-14 w-24 shrink-0" rounded="rounded-[14px]" showPlay={false} />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="line-clamp-2 text-[13.5px] font-bold leading-snug tracking-[-0.01em]">{note.data.title}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-muted">
          <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-ink/80">{notesLanguageLabel(note.data.language, ui)}</span>
          <span>{note.data.mcqs.length} MCQ</span>
          <span aria-hidden="true">·</span>
          <span>{relativeDate(note.createdAt, ui)}</span>
        </div>
      </div>
      <span className="grid h-8 w-8 shrink-0 place-items-center text-muted transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-accent">
        <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
      </span>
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
  const hasKey = useSettings((s) => s.apiKeys.length > 0)
  const bundledOut = useSettings((s) => bundledStatsFor(s.bundledUsageDate, s.bundledUsageCount).reached)
  const showKeyBanner = !hasKey && (bundledApiKey().length === 0 || bundledOut)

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
        options: { language: notesLang, style, mcqCount },
        meta: metaQuery.data && metaQuery.data.videoId === activeVideoId ? metaQuery.data : undefined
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
        <section className="relative pb-6 pt-3">
          <div className="relative">
            <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5">
              <span className="h-2 w-2 rounded-full bg-accent" />
              <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-accent">
                {t(ui, 'home.kicker')}
              </span>
            </div>

            <h1 className="animate-fade-up mt-4 text-[36px] font-black leading-[1.05] tracking-[-0.035em] sm:text-[44px]" style={{ animationDelay: '70ms' }}>
              {t(ui, 'home.title')}{' '}
              <span className="text-accent">
                {t(ui, 'home.titleAccent')}
              </span>
            </h1>
            <p className="animate-fade-up mt-3 max-w-[46ch] text-[14px] leading-relaxed text-muted" style={{ animationDelay: '140ms' }}>
              {t(ui, 'home.subtitle')}
            </p>
          </div>
        </section>

        {/* Studio command card */}
        <section
          className="animate-fade-up rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
          style={{ animationDelay: '190ms' }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted" htmlFor="yt-link">
              {t(ui, 'home.inputLabel')}
            </label>
            <button
              type="button"
              onClick={() => setInput(DEMO_VIDEO.url)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-3 text-[11px] font-extrabold text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)] transition-transform active:scale-95"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              {t(ui, 'home.demo')}
            </button>
          </div>

          <div className="relative">
            <Link2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent" />
            <input
              id="yt-link"
              className={`field h-[52px] pl-11 pr-[96px] text-[14px] ${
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
              className="absolute right-1.5 top-1/2 flex min-h-10 -translate-y-1/2 items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-[11.5px] font-extrabold text-accent transition-transform active:scale-95"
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
            <div className="animate-fade-up mt-3.5 rounded-[18px] border border-line bg-surface2/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ListVideo className="h-4 w-4 shrink-0 text-accent" />
                  <p className="truncate text-[12.5px] font-bold">{playlist.title}</p>
                </div>
                <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-[10px] font-extrabold text-accent-ink">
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
                      className={`flex min-h-12 w-full items-center gap-2.5 rounded-2xl border p-1.5 text-left transition-[background-color,border-color,transform] active:scale-[0.99] ${
                        selected
                          ? 'border-accent bg-surface shadow-[var(--shadow-card)]'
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
            <div className="animate-fade-up mt-3.5 rounded-[18px] border border-line bg-surface2/60 p-3">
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
                    className={`min-h-[4.25rem] rounded-[16px] border-2 px-3.5 py-3 text-left transition-[background-color,border-color,transform] active:scale-[0.98] ${
                      active
                        ? 'border-accent bg-accent-soft shadow-[var(--shadow-card)]'
                        : 'border-line bg-surface2/40 hover:border-accent/40'
                    }`}
                    aria-pressed={active}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className={`text-[12.5px] font-bold ${active ? 'text-accent' : 'text-ink'}`}>{opt.title}</span>
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${active ? 'border-accent bg-accent' : 'border-line bg-transparent'}`}>
                        {active ? <Check className="h-3 w-3 text-accent-ink" strokeWidth={3.5} /> : null}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{opt.sub}</span>
                  </button>
                )
              })}
            </div>

            <div className="rounded-[16px] border border-line bg-surface2/60 px-3.5 py-3">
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
                        className={`min-h-10 rounded-full px-3.5 text-[12.5px] font-extrabold tabular-nums transition-[background-color,color,transform] active:scale-95 ${
                          active
                            ? 'bg-accent text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)]'
                            : 'bg-surface text-muted hover:text-accent'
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
                    className={`inline-flex min-h-10 items-center gap-1 rounded-full px-3.5 text-[12.5px] font-extrabold transition-[background-color,color,transform] active:scale-95 ${
                      !customOpen && mcqCount === 'auto'
                        ? 'bg-accent text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)]'
                        : 'bg-surface text-muted hover:text-accent'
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
                    className={`min-h-10 rounded-full px-3.5 text-[12.5px] font-extrabold transition-[background-color,color,transform] active:scale-95 ${
                      customOpen
                        ? 'bg-accent text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)]'
                        : 'bg-surface text-muted hover:text-accent'
                    }`}
                    aria-pressed={customOpen}
                  >
                    {ui === 'hi' ? 'कस्टम' : 'Custom'}
                  </button>
                </div>
              </div>

              {customOpen ? (
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2">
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
            className="btn btn-primary mt-5 h-[52px] w-full text-[15px] disabled:shadow-none"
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

        {/* Key notice: only when no user key and built-in is missing/exhausted */}
        {showKeyBanner ? (
          <Link
            to="/profile"
            className="lift mt-4 flex min-h-[3.75rem] items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3 shadow-[var(--shadow-card)]"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)]">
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
              <Link to="/library" className="-mr-2 inline-flex min-h-11 items-center gap-0.5 px-2 text-[12.5px] font-extrabold text-accent">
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
            <div className="stagger space-y-2">
              {recent.slice(0, 3).map((note) => (
                <RecentRow key={note.id} note={note} />
              ))}
            </div>
          ) : (
            <div className="rounded-[20px] border border-dashed border-line bg-surface px-5 py-8 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-line bg-accent-soft text-accent">
                <Sparkles className="h-5 w-5" />
              </span>
              <p className="mt-2 text-[13.5px] font-bold">{t(ui, 'home.recentEmpty')}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{t(ui, 'home.recentEmptySub')}</p>
            </div>
          )}
        </section>

        {/* Minimal 3-step rail */}
        <Reveal>
        <section className="mb-2 mt-7">
          <h2 className="mb-3 text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted">
            {t(ui, 'home.howItWorks')}
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {[
              { step: '01', text: t(ui, 'home.how1') },
              { step: '02', text: t(ui, 'home.how2') },
              { step: '03', text: t(ui, 'home.how3') }
            ].map((item) => (
              <div key={item.step} className="rounded-[16px] border border-line bg-surface p-3 shadow-[var(--shadow-card)]">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-[10px] font-black tracking-wide text-accent">{item.step}</span>
                <p className="mt-2 text-[11px] font-semibold leading-snug text-ink/90">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
        </Reveal>
      </Screen>
    </>
  )
}
