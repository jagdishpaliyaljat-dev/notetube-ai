import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BookOpen, ChevronRight, Library, Search, Trash2, X } from 'lucide-react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { formatDuration, notesLanguageLabel, relativeDate } from '@/lib/format'
import { t } from '@/lib/i18n'
import type { NotesLang } from '@/lib/types'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { Header } from '@/components/Header'
import { LocalBadge } from '@/components/LocalBadge'
import { ThemeButton } from '@/components/ThemeButton'
import { Thumb } from '@/components/Thumb'
import { Sheet } from '@/components/Sheet'
import { Screen } from '@/components/Screen'
import { EmptyState, Spinner } from '@/components/StateViews'

type LangFilter = 'all' | NotesLang

export function LibraryScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const qc = useQueryClient()
  const [query, setQuery] = useState('')
  const [lang, setLang] = useState<LangFilter>('all')
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  const notesQuery = useQuery({
    queryKey: ['notes', 'list'],
    queryFn: () => api.listNotes(),
    staleTime: 15_000
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteNote(id),
    onSuccess: () => {
      setPendingDelete(null)
      toast(t(ui, 'library.deleted'), 'success')
      void qc.invalidateQueries({ queryKey: ['notes'] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
    onError: (err) => toast(errorText(ui, err), 'error')
  })

  const all = notesQuery.data ?? []
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase()
    return all.filter((n) => {
      if (lang !== 'all' && n.data.language !== lang) return false
      if (!q) return true
      return (
        n.data.title.toLocaleLowerCase().includes(q) ||
        n.data.channel?.toLocaleLowerCase().includes(q) ||
        n.data.overview.toLocaleLowerCase().includes(q) ||
        n.data.sections.some((s) => s.heading.toLocaleLowerCase().includes(q))
      )
    })
  }, [all, lang, query])

  const filters: { value: LangFilter; label: string }[] = [
    { value: 'all', label: t(ui, 'library.filterAll') },
    { value: 'hi', label: ui === 'hi' ? 'हिंदी' : 'Hindi' },
    { value: 'en', label: 'English' },
    { value: 'hinglish', label: 'Hinglish' }
  ]

  const deleteTarget = all.find((n) => n.id === pendingDelete)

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
        {/* Minimal editorial header */}
        <section className="animate-fade-up pt-1">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-[32px] font-black tracking-[-0.035em]">{t(ui, 'library.title')}</h1>
            <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-extrabold tabular-nums text-accent">
              {t(ui, 'library.items', { n: filtered.length })}
            </span>
          </div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{t(ui, 'library.subtitle')}</p>
        </section>

        {/* Search bar */}
        <div className="animate-fade-up relative mt-4" style={{ animationDelay: '60ms' }}>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent" />
          <input
            className="field h-[52px] pl-11 pr-12 text-[14px] shadow-[var(--shadow-card)]"
            placeholder={t(ui, 'library.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t(ui, 'library.searchPlaceholder')}
          />
          {query ? (
            <button
              className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:bg-accent-soft hover:text-accent"
              onClick={() => setQuery('')}
              aria-label={t(ui, 'common.clear')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* Language filter pills */}
        <div className="animate-fade-up no-scrollbar -mx-4 mt-3 flex items-center gap-1.5 overflow-x-auto px-4 pb-1" style={{ animationDelay: '120ms' }} role="group" aria-label={t(ui, 'library.filterLang')}>
          {filters.map((f) => {
            const active = lang === f.value
            return (
              <button
                key={f.value}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-[12px] font-extrabold transition-[background-color,color,transform,border-color] active:scale-95 ${
                  active
                    ? 'border-accent bg-accent text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)]'
                    : 'border-line bg-surface text-muted hover:border-accent/40 hover:text-accent'
                }`}
                data-active={active}
                onClick={() => setLang(f.value)}
                aria-pressed={active}
              >
                {f.label}
              </button>
            )
          })}
        </div>

        {/* Content */}
        {notesQuery.isLoading ? (
          <div className="mt-4 space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-[92px] rounded-[16px]" />
            ))}
          </div>
        ) : notesQuery.isError ? (
          <div className="mt-4 rounded-[18px] border border-line bg-surface p-5 text-center">
            <p className="text-[13px] font-semibold text-bad">{errorText(ui, notesQuery.error)}</p>
            <button className="btn btn-primary mt-3 w-full" onClick={() => void notesQuery.refetch()}>
              {t(ui, 'common.tryAgain')}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          all.length === 0 ? (
            <EmptyState
              icon={<Library className="h-6 w-6" />}
              title={t(ui, 'library.empty')}
              body={t(ui, 'library.emptySub')}
              action={
                <Link to="/" className="btn btn-primary">
                  <BookOpen className="h-4 w-4" /> {t(ui, 'home.generate')}
                </Link>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={t(ui, 'library.emptyFilter')}
              body={t(ui, 'library.emptyFilterSub')}
              action={
                <button
                  className="btn btn-soft"
                  onClick={() => {
                    setQuery('')
                    setLang('all')
                  }}
                >
                  {t(ui, 'common.clear')}
                </button>
              }
            />
          )
        ) : (
          <div className="stagger mt-4 space-y-2.5">
            {filtered.map((note) => {
              const pending = pendingDelete === note.id
              return (
                <div
                  key={note.id}
                  className="group lift flex items-stretch gap-2 rounded-[20px] border border-line bg-surface p-2.5 shadow-[var(--shadow-card)] active:scale-[0.99]"
                >
                  <Link
                    to={`/notes/${note.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                    aria-label={t(ui, 'a11y.openNotes', { title: note.data.title })}
                  >
                    <div className="relative shrink-0">
                      <Thumb src={note.data.thumbnail} alt="" className="h-[70px] w-[112px]" rounded="rounded-[16px]" showPlay={false} />
                      {note.data.durationSec && note.data.durationSec > 0 ? (
                        <span className="absolute bottom-1 right-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-white backdrop-blur-xs">
                          {formatDuration(note.data.durationSec, ui)}
                        </span>
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <p className="line-clamp-2 text-[13.5px] font-bold leading-snug tracking-[-0.01em]">{note.data.title}</p>
                      {note.data.channel ? (
                        <p className="mt-0.5 truncate text-[10.5px] font-medium text-muted">{note.data.channel}</p>
                      ) : null}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-muted">
                        <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-accent">
                          {notesLanguageLabel(note.data.language, ui)}
                        </span>
                        <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-ink/80">{note.data.mcqs.length} MCQ</span>
                        <span>{relativeDate(note.createdAt, ui)}</span>
                      </div>
                    </div>
                    <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted/70 transition-transform group-hover:translate-x-0.5 group-hover:text-accent sm:block" />
                  </Link>
                  <button
                    className="grid h-11 w-11 shrink-0 place-items-center self-center rounded-full text-muted transition-colors hover:bg-bad-soft hover:text-bad"
                    onClick={() => setPendingDelete(note.id)}
                    aria-label={`${t(ui, 'common.delete')} — ${note.data.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {pending ? (
                    <span className="sr-only" aria-live="polite">
                      {t(ui, 'common.loading')}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}

        <p className="mt-7 text-center text-[10.5px] font-medium text-muted">
          {t(ui, 'common.notes')} · {all.length}
        </p>
      </Screen>

      <Sheet
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={t(ui, 'library.deleteTitle')}
        closeLabel={t(ui, 'a11y.close')}
        footer={
          <>
            <button className="btn btn-soft flex-1" onClick={() => setPendingDelete(null)}>
              {t(ui, 'common.cancel')}
            </button>
            <button
              className="btn btn-primary flex-1 bg-bad shadow-none"
              onClick={() => pendingDelete && remove.mutate(pendingDelete)}
              disabled={remove.isPending}
            >
              {remove.isPending ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
              {t(ui, 'common.delete')}
            </button>
          </>
        }
      >
        <p>{t(ui, 'library.deleteBody')}</p>
        {deleteTarget ? <p className="mt-2 line-clamp-2 rounded-xl bg-surface2 p-2 text-[12px] font-semibold text-ink">{deleteTarget.data.title}</p> : null}
      </Sheet>
    </>
  )
}
