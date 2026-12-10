import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, ChevronRight, Cloud, Library, Search, Trash2, X } from 'lucide-react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { notesLanguageLabel, relativeDate } from '@/lib/format'
import { t } from '@/lib/i18n'
import type { NotesLang } from '@/lib/types'
import { supabaseConfigured } from '@/lib/supabase'
import { usePrefs } from '@/store/prefs'
import { useSession } from '@/store/session'
import { toast } from '@/store/toasts'
import { Header } from '@/components/Header'
import { QuotaPill } from '@/components/QuotaPill'
import { ThemeButton } from '@/components/ThemeButton'
import { Thumb } from '@/components/Thumb'
import { Sheet } from '@/components/Sheet'
import { Screen } from '@/components/Screen'
import { EmptyState, Spinner } from '@/components/StateViews'

type LangFilter = 'all' | NotesLang

export function LibraryScreen() {
  const ui = usePrefs((s) => s.uiLang)
  const profile = useSession((s) => s.profile)
  const navigate = useNavigate()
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
            <QuotaPill compact />
            <ThemeButton />
          </>
        }
      />
      <Screen className="pb-nav">
        <div className="animate-fade-up">
          <h1 className="text-[26px] font-black tracking-tight">{t(ui, 'library.title')}</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t(ui, 'library.subtitle')}</p>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            className="field bg-surface pl-10 pr-10 text-[14px]"
            placeholder={t(ui, 'library.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t(ui, 'library.searchPlaceholder')}
          />
          {query ? (
            <button className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted" onClick={() => setQuery('')} aria-label={t(ui, 'common.clear')}>
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label={t(ui, 'library.filterLang')}>
          {filters.map((f) => (
            <button key={f.value} className="chip h-8 shrink-0 text-[11.5px]" data-active={lang === f.value} onClick={() => setLang(f.value)} aria-pressed={lang === f.value}>
              {f.label}
            </button>
          ))}
          <span className="ml-auto flex shrink-0 items-center px-1 text-[10.5px] font-semibold text-muted">
            {t(ui, 'library.items', { n: filtered.length })}
          </span>
        </div>

        {profile?.isAnonymous && supabaseConfigured ? (
          <Link to="/auth" className="card mt-3 flex items-center gap-3 p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              <Cloud className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-bold">{t(ui, 'library.syncTitle')}</span>
              <span className="block text-[11px] leading-snug text-muted">{t(ui, 'library.syncBody')}</span>
            </span>
            <span className="shrink-0 text-[11.5px] font-bold text-accent">{t(ui, 'library.syncCta')}</span>
          </Link>
        ) : null}

        {notesQuery.isLoading ? (
          <div className="mt-4 space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-[92px] rounded-2xl" />
            ))}
          </div>
        ) : notesQuery.isError ? (
          <div className="card mt-4 p-5 text-center">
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
          <div className="mt-4 space-y-2">
            {filtered.map((note) => {
              const pending = pendingDelete === note.id
              return (
                <div key={note.id} className="card flex items-stretch gap-2.5 p-2.5">
                  <Link to={`/notes/${note.id}`} className="flex min-w-0 flex-1 items-center gap-2.5" aria-label={t(ui, 'a11y.openNotes', { title: note.data.title })}>
                    <Thumb src={note.data.thumbnail} alt="" className="h-[72px] w-[116px]" rounded="rounded-xl" showPlay={false} />
                    <div className="min-w-0 flex-1 py-0.5">
                      <p className="line-clamp-2 text-[13px] font-bold leading-snug">{note.data.title}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-semibold text-muted">
                        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-accent">{notesLanguageLabel(note.data.language, ui)}</span>
                        <span className="rounded bg-surface2 px-1.5 py-0.5">{note.data.mcqs.length} MCQ</span>
                        <span>{relativeDate(note.createdAt, ui)}</span>
                      </p>
                    </div>
                    <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted sm:block" />
                  </Link>
                  <button
                    className="grid w-9 shrink-0 place-items-center self-center rounded-lg text-muted transition-colors hover:bg-bad-soft hover:text-bad"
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

        <p className="mt-6 text-center text-[10.5px] text-muted">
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
