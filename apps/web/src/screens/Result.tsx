import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  X
} from 'lucide-react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { formatTime } from '@/lib/format'
import { t } from '@/lib/i18n'
import { mcqAnswerLetter } from '@/lib/notesText'
import type { Attempt } from '@/lib/types'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { Screen } from '@/components/Screen'
import { Spinner } from '@/components/StateViews'
import { TimestampPlayerModal } from '@/components/VideoPlayer'

export function ResultScreen() {
  const { attemptId = '' } = useParams()
  const ui = usePrefs((s) => s.uiLang)
  const navigate = useNavigate()
  const location = useLocation()
  const [watchAt, setWatchAt] = useState<number | null>(null)
  const navAttempt = (location.state as { attempt?: Attempt } | null)?.attempt

  const attemptQuery = useQuery({
    queryKey: ['attempt', attemptId],
    queryFn: () => api.getAttempt(attemptId),
    enabled: attemptId !== 'local',
    initialData: attemptId === 'local' ? navAttempt : undefined,
    staleTime: Infinity
  })

  const attempt = attemptQuery.data
  const notesQuery = useQuery({
    queryKey: ['note', attempt?.notesId ?? ''],
    queryFn: () => api.getNotes(attempt?.notesId ?? ''),
    enabled: Boolean(attempt?.notesId),
    staleTime: Infinity
  })

  const notes = notesQuery.data?.data
  const accuracy = attempt && attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0

  // Animated score count-up + ring draw (instant under reduced motion)
  const [displayAccuracy, setDisplayAccuracy] = useState(0)
  const [ringOn, setRingOn] = useState(false)
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setDisplayAccuracy(accuracy)
      setRingOn(true)
      return
    }
    let raf = 0
    const started = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - started) / 900)
      const eased = 1 - Math.pow(1 - p, 3)
      setDisplayAccuracy(Math.round(accuracy * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const ringTimer = window.setTimeout(() => setRingOn(true), 60)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(ringTimer)
    }
  }, [accuracy])
  const perfect = Boolean(attempt && attempt.score === attempt.total && attempt.total > 0)

  if (attemptQuery.isLoading || notesQuery.isLoading) {
    return (
      <>
        <SimpleResultHeader onBack={() => navigate('/library')} />
        <Screen className="pt-6">
          <div className="mx-auto grid h-36 w-36 place-items-center">
            <Spinner className="h-7 w-7 text-accent" />
          </div>
          <div className="mt-6 space-y-2">
            <div className="skeleton h-16 rounded-2xl" />
            <div className="skeleton h-24 rounded-2xl" />
          </div>
        </Screen>
      </>
    )
  }

  if (!attempt || !notes) {
    return (
      <>
        <SimpleResultHeader onBack={() => navigate('/library')} />
        <Screen>
          <div className="card p-6 text-center">
            <p className="text-[14px] font-bold">{t(ui, 'common.error')}</p>
            <p className="mt-1.5 text-[12.5px] text-muted">{errorText(ui, attemptQuery.error ?? notesQuery.error)}</p>
            <button className="btn btn-primary mt-4 w-full" onClick={() => navigate('/library')}>
              {t(ui, 'nav.library')}
            </button>
          </div>
        </Screen>
      </>
    )
  }

  const retryWrong = () => {
    if (!attempt.wrong.length) {
      toast(t(ui, 'result.noWrong'), 'info')
      return
    }
    const original = attempt.questionIndices ?? notes.mcqs.map((_, i) => i)
    const indices = attempt.wrong.map((k) => original[k]).filter((n) => Number.isInteger(n))
    navigate(`/practice/${attempt.notesId}?only=${indices.join(',')}`)
  }

  const originalIndices = attempt.questionIndices ?? notes.mcqs.map((_, i) => i)
  const review = originalIndices.map((originalIndex, position) => {
    const q = notes.mcqs[originalIndex] ?? notes.mcqs[position]
    const chosen = attempt.answers[position] ?? null
    return { q, chosen, position, isWrong: chosen !== q.correctIndex }
  })

  return (
    <>
      <SimpleResultHeader onBack={() => navigate(`/notes/${attempt.notesId}`)} />
      <Screen className="pb-10 pt-5">
        <div className="animate-fade-up text-center">
          <div className="relative mx-auto grid h-[176px] w-[176px] place-items-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="60" cy="60" r="52" strokeWidth="8" className="fill-none stroke-[var(--c-surface-2)]" />
              <circle
                cx="60"
                cy="60"
                r="52"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={ringOn ? 2 * Math.PI * 52 * (1 - accuracy / 100) : 2 * Math.PI * 52}
                className={`fill-none ${perfect ? 'stroke-[var(--c-good)]' : accuracy >= 60 ? 'stroke-[var(--c-accent)]' : 'stroke-[var(--c-bad)]'}`}
                style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1)' }}
              />
            </svg>
            <div>
              <p className="text-[46px] font-black leading-none tracking-tight tabular-nums">
                {displayAccuracy}
                <span className="text-[18px] font-extrabold text-muted">%</span>
              </p>
              <p className="mt-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{t(ui, 'result.score')}</p>
            </div>
          </div>

          <h1 className="mt-3 text-[22px] font-black tracking-tight">
            {perfect ? t(ui, 'result.perfect') : `${attempt.score} / ${attempt.total}`}
          </h1>
          <p className="mx-auto mt-1.5 max-w-[340px] text-[13px] leading-relaxed text-muted">
            {perfect ? t(ui, 'result.perfectSub') : notes.title}
          </p>
        </div>

        <div className="card mt-6 grid grid-cols-3 divide-x divide-line p-1.5">
          <div className="px-2 py-3 text-center">
            <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted">
              <Check className="h-3 w-3 text-good" /> {t(ui, 'result.correct')}
            </p>
            <p className="mt-1 text-[20px] font-extrabold tabular-nums text-good">{attempt.score}</p>
          </div>
          <div className="px-2 py-3 text-center">
            <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted">
              <X className="h-3 w-3 text-bad" /> {t(ui, 'result.wrong')}
            </p>
            <p className="mt-1 text-[20px] font-extrabold tabular-nums text-bad">{attempt.wrong.length}</p>
          </div>
          <div className="px-2 py-3 text-center">
            <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted">
              <Clock3 className="h-3 w-3" /> {t(ui, 'result.timeTaken')}
            </p>
            <p className="mt-1 text-[20px] font-extrabold tabular-nums">{formatTime(attempt.durationSec, false)}</p>
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <button className="btn btn-primary flex-1 text-[13px]" onClick={() => navigate(`/practice/${attempt.notesId}`)}>
            <RotateCcw className="h-4 w-4" /> {t(ui, 'result.retryAll')}
          </button>
          <button className="btn btn-outline flex-1 text-[13px]" onClick={retryWrong}>
            <Target className="h-4 w-4" /> {t(ui, 'result.retryWrong')}
          </button>
        </div>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted">
          <Sparkles className="h-3 w-3 text-accent" /> {t(ui, 'result.saved')}
        </div>

        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold">{t(ui, 'result.review')}</h2>
            <span className="text-[11px] font-semibold text-muted">
              {t(ui, 'result.answerKey')} · {attempt.total}
            </span>
          </div>
          <ol className="stagger space-y-2.5">
            {review.map(({ q, chosen, position, isWrong }) => {
              return (
                <li key={position} className="card-flat overflow-hidden">
                  <div className="flex items-start gap-2.5 p-3.5">
                    <span
                      className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10.5px] font-extrabold ${
                        isWrong ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'
                      }`}
                    >
                      {isWrong ? <X className="h-3.5 w-3.5" strokeWidth={3} /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-bold leading-snug">
                        <span className="mr-1 text-muted">{position + 1}.</span> {q.question}
                      </p>
                      <div className="mt-2 space-y-1">
                        <p className={`flex gap-1.5 text-[12px] leading-snug ${isWrong ? 'text-bad' : 'text-good'}`}>
                          <span className="shrink-0 font-bold">{t(ui, 'practice.yourAnswer')}:</span>
                          <span className="min-w-0">
                            {chosen === null ? '—' : `${mcqAnswerLetter(chosen)}. ${q.options[chosen]}`}
                          </span>
                        </p>
                        {isWrong ? (
                          <p className="flex gap-1.5 text-[12px] leading-snug text-good">
                            <span className="shrink-0 font-bold">{t(ui, 'practice.correctAnswer')}:</span>
                            <span className="min-w-0">
                              {mcqAnswerLetter(q.correctIndex)}. {q.options[q.correctIndex]}
                            </span>
                          </p>
                        ) : null}
                      </div>
                      <p className="mt-2.5 rounded-[16px] bg-surface2/70 p-3 text-[11.5px] leading-relaxed text-muted">{q.explanation}</p>
                      <button
                        className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[11.5px] font-extrabold text-accent transition-colors hover:bg-accent-soft"
                        onClick={() => setWatchAt(q.timestamp)}
                      >
                        <Play className="h-3 w-3 fill-current" /> {t(ui, 'practice.watchPart')} · {formatTime(q.timestamp)}
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        <Link to={`/notes/${attempt.notesId}`} className="btn btn-soft mt-5 w-full">
          <ArrowLeft className="h-4 w-4" /> {t(ui, 'result.backToNotes')}
        </Link>
        <button className="btn btn-ghost mt-1 w-full text-[13px]" onClick={() => navigate('/')}>
          {t(ui, 'nav.home')} <ArrowRight className="h-4 w-4" />
        </button>
      </Screen>

      <TimestampPlayerModal
        open={watchAt !== null}
        videoId={notes.videoId}
        title={notes.title}
        timestamp={watchAt ?? 0}
        onClose={() => setWatchAt(null)}
      />
    </>
  )
}

function SimpleResultHeader({ onBack }: { onBack: () => void }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <header className="safe-top border-b border-line bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-[680px] items-center gap-2 px-4">
        <button className="icon-btn -ml-1 border-transparent bg-transparent" onClick={onBack} aria-label={t(ui, 'common.back')}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="text-[15px] font-bold">{t(ui, 'result.title')}</span>
      </div>
    </header>
  )
}
