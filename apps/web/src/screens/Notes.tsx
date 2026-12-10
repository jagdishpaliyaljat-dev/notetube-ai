import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Copy,
  FileDown,
  ListChecks,
  Search,
  Share2,
  Sparkles,
  X
} from 'lucide-react'
import { api } from '@/lib/api'
import { copyText, shareContent } from '@/lib/clipboard'
import { openDownload } from '@/lib/download'
import { errorText, isErrorCode } from '@/lib/errors'
import { formatDate, formatDuration, notesLanguageLabel } from '@/lib/format'
import { t } from '@/lib/i18n'
import { notesToText } from '@/lib/notesText'
import type { NotesData } from '@/lib/types'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { NotesView } from '@/components/NotesView'
import { StickyPlayer, PlayerProvider, usePlayer } from '@/components/YouTubePlayer'
import { Screen } from '@/components/Screen'
import { Spinner } from '@/components/StateViews'
import { ThemeButton } from '@/components/ThemeButton'

export function NotesScreen() {
  const { id = '' } = useParams()
  const ui = usePrefs((s) => s.uiLang)
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [id])

  const notesQuery = useQuery({
    queryKey: ['note', id],
    queryFn: () => api.getNotes(id),
    enabled: Boolean(id),
    staleTime: Infinity
  })

  const record = notesQuery.data
  const notes = record?.data

  const pdf = useMutation({
    mutationFn: () => api.generatePdf(id),
    onSuccess: (res) => {
      if (res.url) {
        openDownload(res.url)
        toast(t(ui, 'toast.pdfReady'), 'success')
      } else {
        navigate(`/print/${id}`)
      }
    },
    onError: (err) => {
      toast(t(ui, 'toast.pdfFailed'), 'error')
      // The server renderer is optional: fall back to the browser print route.
      if (isErrorCode(err, 'PDF_FAILED')) navigate(`/print/${id}`)
    }
  })

  const share = async () => {
    if (!notes) return
    const result = await shareContent({
      title: notes.title,
      text: `${notes.overview.slice(0, 140)}…`,
      url: window.location.href
    })
    if (result === 'copied') toast(t(ui, 'toast.linkCopied'), 'success')
    if (result === 'failed') toast(t(ui, 'toast.shareFailed'), 'error')
  }

  const copy = async () => {
    if (!notes) return
    const ok = await copyText(notesToText(notes, ui, `https://youtu.be/${notes.videoId}`))
    if (ok) {
      setCopied(true)
      toast(t(ui, 'common.copied'), 'success')
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  if (notesQuery.isLoading) {
    return (
      <>
        <SimpleHeader onBack={() => navigate(-1)} />
        <Screen className="pt-4">
          <div className="skeleton aspect-video w-full rounded-2xl" />
          <div className="mt-4 space-y-3">
            <div className="skeleton h-5 w-4/5" />
            <div className="skeleton h-3 w-2/5" />
          </div>
          <div className="mt-5 space-y-2.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-3.5" style={{ width: `${94 - i * 8}%` }} />
            ))}
          </div>
        </Screen>
      </>
    )
  }

  if (!notes || !record) {
    return (
      <>
        <SimpleHeader onBack={() => navigate(-1)} />
        <Screen>
          <div className="card p-6 text-center">
            <p className="text-[14px] font-bold">{t(ui, 'common.error')}</p>
            <p className="mt-1.5 text-[12.5px] text-muted">{errorText(ui, notesQuery.error)}</p>
            <button className="btn btn-primary mt-4 w-full" onClick={() => navigate('/')}>
              {t(ui, 'processing.backHome')}
            </button>
          </div>
        </Screen>
      </>
    )
  }

  return (
    <PlayerProvider videoId={notes.videoId}>
      <NotesBody
        id={id}
        notes={notes}
        createdAt={record.createdAt}
        query={query}
        setQuery={setQuery}
        searchOpen={searchOpen}
        setSearchOpen={setSearchOpen}
        copied={copied}
        onBack={() => navigate(-1)}
        onShare={() => void share()}
        onCopy={() => void copy()}
        onPdf={() => pdf.mutate()}
        pdfPending={pdf.isPending}
      />
    </PlayerProvider>
  )
}

function SimpleHeader({ onBack }: { onBack: () => void }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <header className="safe-top border-b border-line/60 bg-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-[680px] items-center gap-2 px-4">
        <button className="icon-btn -ml-1 border-transparent bg-transparent" onClick={onBack} aria-label={t(ui, 'common.back')}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="text-[15px] font-bold">{t(ui, 'common.notes')}</span>
      </div>
    </header>
  )
}

function NotesBody({
  id,
  notes,
  createdAt,
  query,
  setQuery,
  searchOpen,
  setSearchOpen,
  copied,
  onBack,
  onShare,
  onCopy,
  onPdf,
  pdfPending
}: {
  id: string
  notes: NotesData
  createdAt: string
  query: string
  setQuery: (v: string) => void
  searchOpen: boolean
  setSearchOpen: (v: boolean) => void
  copied: boolean
  onBack: () => void
  onShare: () => void
  onCopy: () => void
  onPdf: () => void
  pdfPending: boolean
}) {
  const ui = usePrefs((s) => s.uiLang)
  const navigate = useNavigate()
  const player = usePlayer()
  const seek = (sec: number) => player?.seek(sec, true)

  const matchCount = useMemo(() => {
    const q = query.trim().toLocaleLowerCase()
    if (q.length < 2) return null
    const words = q.split(/\s+/).filter(Boolean)
    return words.reduce((acc, w) => acc + (JSON.stringify(notes).toLocaleLowerCase().split(w).length - 1), 0)
  }, [notes, query])

  return (
    <>
      <header className="safe-top border-b border-line/60 bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[680px] items-center gap-2 px-4">
          <button className="icon-btn -ml-1 shrink-0 border-transparent bg-transparent" onClick={onBack} aria-label={t(ui, 'common.back')}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold leading-tight">{t(ui, 'common.notes')}</p>
            <p className="truncate text-[10.5px] font-medium text-muted">{notes.title}</p>
          </div>
          <button
            className={`icon-btn shrink-0 ${searchOpen ? 'border-accent/30 bg-accent-soft text-accent' : ''}`}
            onClick={() => {
              setSearchOpen(!searchOpen)
              if (searchOpen) setQuery('')
            }}
            aria-label={t(ui, 'common.search')}
            aria-expanded={searchOpen}
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          <button className="icon-btn shrink-0" onClick={onShare} aria-label={t(ui, 'common.share')}>
            <Share2 className="h-[18px] w-[18px]" />
          </button>
          <ThemeButton className="shrink-0" />
        </div>
      </header>

      <Screen className="pt-0">
        <StickyPlayer videoId={notes.videoId} title={notes.title} />

        <section className="animate-fade-up">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-accent-soft px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-accent">
              {notesLanguageLabel(notes.language, ui)}
            </span>
            <span className="rounded-md bg-surface2 px-2 py-1 text-[10px] font-bold text-muted">
              {notes.style === 'short' ? t(ui, 'home.styleShort') : t(ui, 'home.styleDetailed')}
            </span>
            {notes.durationSec ? (
              <span className="rounded-md bg-surface2 px-2 py-1 text-[10px] font-bold text-muted">{formatDuration(notes.durationSec, ui)}</span>
            ) : null}
            <span className="ml-auto text-[10.5px] font-medium text-muted">{t(ui, 'notes.generatedBy', { date: formatDate(createdAt, ui) })}</span>
          </div>

          <h1 className="mt-2.5 text-[22px] font-black leading-[1.2] tracking-[-0.015em]">{notes.title}</h1>
          <div className="mt-1.5 flex items-center gap-2 text-[11.5px] font-medium text-muted">
            {notes.channel ? <span className="truncate">{notes.channel}</span> : null}
            <span aria-hidden="true">·</span>
            <span>{t(ui, 'notes.source')}</span>
            {notes.transcriptSource === 'gemini' || notes.transcriptSource === 'asr' ? (
              <span className="rounded bg-surface2 px-1.5 py-0.5 text-[9.5px] font-bold">AI audio</span>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button className="btn btn-soft h-11 gap-1.5 px-2 text-[12px]" onClick={onPdf} disabled={pdfPending}>
              {pdfPending ? <Spinner className="h-4 w-4" /> : <FileDown className="h-4 w-4" />}
              {t(ui, 'notes.downloadPdf')}
            </button>
            <button className="btn btn-soft h-11 gap-1.5 px-2 text-[12px]" onClick={onCopy}>
              {copied ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}
              {t(ui, 'notes.copyNotes')}
            </button>
            <button className="btn btn-soft h-11 gap-1.5 px-2 text-[12px]" onClick={onShare}>
              <Share2 className="h-4 w-4" />
              {t(ui, 'notes.shareNotes')}
            </button>
          </div>

          {searchOpen ? (
            <div className="relative mt-3 animate-fade-up">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                autoFocus
                className="field pr-20 text-[14px]"
                placeholder={t(ui, 'notes.searchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={t(ui, 'notes.searchPlaceholder')}
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {matchCount !== null ? (
                  <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-muted">
                    {t(ui, 'notes.searchCount', { n: matchCount })}
                  </span>
                ) : null}
                {query ? (
                  <button className="grid h-8 w-8 place-items-center rounded-lg text-muted" onClick={() => setQuery('')} aria-label={t(ui, 'common.clear')}>
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="no-scrollbar -mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 pb-1" aria-label={t(ui, 'notes.jumpTo')}>
            {notes.sections.map((s, i) => (
              <button
                key={i}
                onClick={() => {
                  document.getElementById(`section-${i + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
                className="chip h-8 shrink-0 gap-1 text-[11px]"
              >
                <span className="grid h-4 w-4 place-items-center rounded bg-accent-soft text-[9px] font-extrabold text-accent">{i + 1}</span>
                <span className="max-w-[140px] truncate">{s.heading}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="mt-1">
          <NotesView notes={notes} query={query} onSeek={seek} />
        </div>

        <div className="mt-4 flex gap-2 rounded-2xl border border-line bg-surface2/60 p-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="text-[11px] leading-relaxed text-muted">{t(ui, 'notes.verify')}</p>
        </div>

        <div className="h-24" />
      </Screen>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-bg/92 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[648px] items-center gap-3">
          <div className="hidden min-w-0 flex-1 sm:block">
            <p className="text-[11px] font-bold text-ink">{t(ui, 'notes.practice')}</p>
            <p className="text-[10px] text-muted">{t(ui, 'notes.practiceSub', { n: notes.mcqs.length })}</p>
          </div>
          <button
            className="btn btn-primary h-12 w-full gap-2 sm:w-auto sm:min-w-[220px]"
            onClick={() => navigate(`/practice/${id}`)}
            disabled={!notes.mcqs.length}
          >
            <ListChecks className="h-[18px] w-[18px]" />
            {t(ui, 'notes.practice')}
            <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-[10px] font-extrabold">{notes.mcqs.length}</span>
          </button>
        </div>
      </div>
    </>
  )
}
