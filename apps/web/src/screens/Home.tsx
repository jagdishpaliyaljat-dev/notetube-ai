import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardPaste,
  FlaskConical,
  Link2,
  Sparkles,
  Video,
  Wand2
} from 'lucide-react'
import { api } from '@/lib/api'
import { DEMO_VIDEO } from '@/data/demo'
import { parseYouTubeUrl } from '@/lib/youtube'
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

function RecentCard({ note }: { note: NoteRecord }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Link
      to={`/notes/${note.id}`}
      className="card flex items-center gap-3 p-2.5 transition-transform active:scale-[0.99]"
      aria-label={t(ui, 'a11y.openNotes', { title: note.data.title })}
    >
      <Thumb src={note.data.thumbnail} alt="" className="h-14 w-24" rounded="rounded-xl" showPlay={false} />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="line-clamp-2 text-[13.5px] font-bold leading-snug">{note.data.title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-muted">
          <span className="rounded bg-surface2 px-1.5 py-0.5">{notesLanguageLabel(note.data.language, ui)}</span>
          <span>{note.data.mcqs.length} MCQ</span>
          <span aria-hidden="true">·</span>
          <span>{relativeDate(note.createdAt, ui)}</span>
        </p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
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
  const navigate = useNavigate()
  const qc = useQueryClient()

  const parsed = useMemo(() => parseYouTubeUrl(input), [input])
  const showFormatError = touched && input.trim().length > 0 && !parsed

  const metaQuery = useQuery({
    queryKey: ['meta', parsed?.videoId ?? 'none'],
    queryFn: () => api.getMeta(input),
    enabled: Boolean(parsed),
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
      if (!parsed) throw new Error('INVALID_URL')
      return api.startGeneration({
        videoId: parsed.videoId,
        url: input.trim(),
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
    if (!parsed || metaQuery.isError) return
    if (!metaQuery.data || metaQuery.data.isLive) return
    start.mutate()
  }

  const meta = metaQuery.data
  const blocked = Boolean(meta?.isLive)
  const canGenerate = Boolean(parsed && meta && !meta.isLive && !start.isPending)

  const recent = recentQuery.data ?? []
  const stateError = metaQuery.isError ? errorText(ui, metaQuery.error) : null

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
        <section className="animate-fade-up pb-5 pt-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-accent">
            <Sparkles className="h-3 w-3" />
            {t(ui, 'home.kicker')}
          </span>
          <h1 className="mt-3.5 text-[31px] font-black leading-[1.08] tracking-[-0.02em]">
            {t(ui, 'home.title')}
            <br />
            <span className="text-accent">{t(ui, 'home.titleAccent')}</span>
          </h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{t(ui, 'home.subtitle')}</p>
        </section>

        <section className="card animate-fade-up p-4" style={{ animationDelay: '40ms' }}>
          <label className="label" htmlFor="yt-link">
            {t(ui, 'home.inputLabel')}
          </label>
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="yt-link"
              className={`field pl-10 pr-[76px] text-[14px] ${showFormatError ? 'border-bad' : ''}`}
              placeholder={t(ui, 'home.placeholder')}
              value={input}
              onChange={(e) => setInput(e.target.value)}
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
              className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-xl bg-surface2 px-3 py-2 text-[12px] font-bold text-ink"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              {t(ui, 'home.paste')}
            </button>
          </div>
          <p id="yt-help" className={`mt-2 text-[12px] ${showFormatError ? 'font-medium text-bad' : 'text-muted'}`}>
            {showFormatError ? t(ui, 'home.invalidUrl') : t(ui, 'home.helper')}
          </p>
          <button
            type="button"
            onClick={() => setInput(DEMO_VIDEO.url)}
            className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-bold text-accent"
          >
            <Video className="h-3.5 w-3.5" /> {t(ui, 'home.demo')}
          </button>

          {parsed && metaQuery.isLoading ? (
            <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-surface2/40 p-2.5">
              <div className="skeleton h-12 w-[86px] rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-4/5" />
                <div className="skeleton h-2.5 w-2/5" />
              </div>
            </div>
          ) : null}

          {meta ? (
            <div className="animate-fade-up mt-3 rounded-2xl border border-line bg-surface2/40 p-2.5">
              <div className="flex items-center gap-3">
                <Thumb src={meta.thumbnail} alt={meta.title} className="h-12 w-[86px]" rounded="rounded-xl" showPlay={false} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[13px] font-bold leading-snug">{meta.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] font-medium text-muted">
                    <span className="truncate">{meta.channel}</span>
                    {meta.durationSec > 0 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(meta.durationSec, ui)}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <Check className="h-4 w-4 shrink-0 text-good" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {meta.isLive ? (
                  <span className="rounded-md bg-bad-soft px-1.5 py-0.5 text-[10px] font-bold text-bad">{t(ui, 'home.liveBlocked')}</span>
                ) : meta.captions === null ? (
                  <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">
                    {ui === 'hi' ? 'Gemini पूरा वीडियो देखेगा' : 'Gemini will watch the whole video'}
                  </span>
                ) : (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      meta.captions === false ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good'
                    }`}
                  >
                    {meta.captions === false ? t(ui, 'home.captionsNo') : t(ui, 'home.captionsYes')}
                  </span>
                )}
              </div>
            </div>
          ) : null}

          {stateError ? <div className="mt-3">{<ErrorBanner message={stateError} onRetry={() => void metaQuery.refetch()} retryLabel={t(ui, 'common.tryAgain')} />}</div> : null}

          <div className="mt-4">
            <span className="label">{t(ui, 'home.langLabel')}</span>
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

          <div className="mt-4">
            <span className="label">{t(ui, 'home.styleLabel')}</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'detailed', title: t(ui, 'home.styleDetailed'), sub: t(ui, 'home.styleDetailedSub') },
                  { value: 'short', title: t(ui, 'home.styleShort'), sub: t(ui, 'home.styleShortSub') }
                ] as { value: NotesStyle; title: string; sub: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStyle(opt.value)}
                  data-active={style === opt.value}
                  className={`rounded-2xl border p-3 text-left transition-all ${
                    style === opt.value ? 'border-accent bg-accent-soft/70' : 'border-line bg-surface'
                  }`}
                  aria-pressed={style === opt.value}
                >
                  <span className={`text-[13px] font-bold ${style === opt.value ? 'text-accent' : ''}`}>{opt.title}</span>
                  <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{opt.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <span className="label">{t(ui, 'home.mcqLabel')}</span>
            <div className="grid grid-cols-3 gap-2">
              {[10, 20, 30].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMcqCount(n as 10 | 20 | 30)}
                  data-active={mcqCount === n}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-[13px] font-bold transition-all ${
                    mcqCount === n ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-muted'
                  }`}
                  aria-pressed={mcqCount === n}
                >
                  {n} <span className="text-[10px] font-semibold">{t(ui, 'home.mcqUnit')}</span>
                </button>
              ))}
            </div>
          </div>

          {start.isError ? (
            <div className="mt-4">
              <ErrorBanner message={errorText(ui, start.error)} retryLabel={t(ui, 'common.tryAgain')} />
            </div>
          ) : null}

          <button className="btn btn-primary mt-5 w-full text-[15px]" onClick={generate} disabled={!canGenerate || blocked}>
            {start.isPending ? <Spinner className="h-4 w-4" /> : <Wand2 className="h-4 w-4" />}
            {t(ui, 'home.generate')}
            {!start.isPending && canGenerate ? <ArrowRight className="h-4 w-4" /> : null}
          </button>
          <p className="mt-2 text-center text-[10.5px] text-muted">
            {meta?.durationSec ? `${formatDuration(meta.durationSec, ui)} · ` : ''}
            {mcqCount} MCQ · {notesLanguageLabel(notesLang, ui)}
          </p>
        </section>

        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold">{t(ui, 'home.recent')}</h2>
            {recent.length > 0 ? (
              <Link to="/library" className="text-[12px] font-bold text-accent">
                {t(ui, 'common.viewAll')}
              </Link>
            ) : null}
          </div>

          {recentQuery.isLoading ? (
            <div className="space-y-2">
              <div className="skeleton h-[74px] rounded-2xl" />
              <div className="skeleton h-[74px] rounded-2xl" />
            </div>
          ) : recent.length ? (
            <div className="space-y-2">
              {recent.slice(0, 4).map((note) => (
                <RecentCard key={note.id} note={note} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line bg-surface/40 px-5 py-7 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-accent/60" />
              <p className="mt-2 text-[13.5px] font-bold">{t(ui, 'home.recentEmpty')}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{t(ui, 'home.recentEmptySub')}</p>
            </div>
          )}
        </section>

        {!hasKey ? (
          <Link to="/profile" className="mt-4 flex items-start gap-2.5 rounded-2xl border border-accent/25 bg-accent-soft/50 p-3.5">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-bold text-ink">
                {t(ui, 'home.mock')} · {ui === 'hi' ? 'Gemini API key जोड़ें' : 'Add your Gemini API key'}
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{t(ui, 'home.mockSub')}</span>
            </span>
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          </Link>
        ) : null}

        <section className="mt-6 mb-2">
          <h2 className="mb-2.5 text-[15px] font-extrabold">{t(ui, 'home.howItWorks')}</h2>
          <div className="grid grid-cols-3 gap-2">
            {[
              { icon: Link2, text: t(ui, 'home.how1') },
              { icon: Wand2, text: t(ui, 'home.how2') },
              { icon: Sparkles, text: t(ui, 'home.how3') }
            ].map(({ icon: Icon, text }, i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface px-2.5 py-3">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent-soft text-accent">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <p className="mt-2 text-[11.5px] font-semibold leading-snug">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </Screen>
    </>
  )
}
