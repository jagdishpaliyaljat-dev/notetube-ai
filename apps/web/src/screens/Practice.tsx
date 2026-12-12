import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Flame,
  Lightbulb,
  Play,
  Timer,
  X
} from 'lucide-react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { formatTime } from '@/lib/format'
import { t } from '@/lib/i18n'
import { mcqAnswerLetter } from '@/lib/notesText'
import type { Attempt, Mcq } from '@/lib/types'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { Sheet } from '@/components/Sheet'
import { Screen } from '@/components/Screen'
import { Spinner } from '@/components/StateViews'
import { TimestampPlayerModal } from '@/components/VideoPlayer'

export function PracticeScreen() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const ui = usePrefs((s) => s.uiLang)
  const timerPref = usePrefs((s) => s.timer)
  const navigate = useNavigate()

  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<(number | null)[]>([])
  const [revealed, setRevealed] = useState(false)
  const [confirmQuit, setConfirmQuit] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(60)
  const [elapsed, setElapsed] = useState(0)
  const [watchAt, setWatchAt] = useState<number | null>(null)
  const startedAt = useRef(Date.now())

  const notesQuery = useQuery({
    queryKey: ['note', id],
    queryFn: () => api.getNotes(id),
    enabled: Boolean(id),
    staleTime: Infinity
  })

  const notes = notesQuery.data?.data

  const questionIndices = useMemo<number[]>(() => {
    if (!notes) return []
    const only = params.get('only')
    if (!only) return notes.mcqs.map((_, i) => i)
    const indices = only
      .split(',')
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < notes.mcqs.length)
    return indices.length ? indices : notes.mcqs.map((_, i) => i)
  }, [notes, params])

  const questions = useMemo<Mcq[]>(() => {
    if (!notes) return []
    return questionIndices.map((i) => notes.mcqs[i])
  }, [notes, questionIndices])

  const retryOnly = Boolean(params.get('only'))
  const total = questions.length
  const current = questions[index]

  useEffect(() => {
    setAnswers(Array.from({ length: total }, () => null))
    setIndex(0)
    setRevealed(false)
    startedAt.current = Date.now()
    setElapsed(0)
  }, [total])

  useEffect(() => {
    if (!timerPref || revealed || !current) return
    setSecondsLeft(60)
    const started = Date.now()
    const iv = window.setInterval(() => {
      const left = 60 - Math.floor((Date.now() - started) / 1000)
      setSecondsLeft(Math.max(0, left))
      if (left <= 0) {
        window.clearInterval(iv)
        setAnswers((prev) => {
          const next = [...prev]
          if (next[index] === null) next[index] = null
          return next
        })
        setRevealed(true)
      }
    }, 250)
    return () => window.clearInterval(iv)
  }, [timerPref, revealed, index, current])

  useEffect(() => {
    const iv = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000)
    return () => window.clearInterval(iv)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [index])

  const saveAttempt = useMutation({
    mutationFn: async (attempt: Attempt) => api.saveAttempt(attempt),
    onSuccess: (saved) => navigate(`/result/${saved.id}`, { replace: true }),
    onError: (err) => {
      toast(errorText(ui, err), 'error')
      navigate('/library')
    }
  })

  const choose = (option: number) => {
    if (revealed) return
    setAnswers((prev) => {
      const next = [...prev]
      next[index] = option
      return next
    })
    setRevealed(true)
  }

  const finish = () => {
    if (!notes) return
    const score = questions.reduce((acc, q, i) => (answers[i] === q.correctIndex ? acc + 1 : acc), 0)
    const wrong = questions.map((q, i) => (answers[i] === q.correctIndex ? -1 : i)).filter((i) => i >= 0)
    const attempt: Attempt = {
      notesId: id,
      score,
      total,
      answers,
      wrong,
      durationSec: Math.max(1, Math.floor((Date.now() - startedAt.current) / 1000)),
      createdAt: new Date().toISOString(),
      questionIndices
    }
    saveAttempt.mutate(attempt)
  }

  const next = () => {
    if (index + 1 >= total) {
      finish()
      return
    }
    setIndex(index + 1)
    setRevealed(false)
  }

  const progress = total ? Math.round(((index + (revealed ? 1 : 0)) / total) * 100) : 0
  const selected = answers[index] ?? null
  const timedOut = revealed && selected === null && timerPref
  const correct = revealed && selected === current?.correctIndex

  if (notesQuery.isLoading) {
    return (
      <>
        <SimplePracticeHeader onBack={() => navigate(-1)} />
        <Screen className="pt-5">
          <div className="skeleton h-2 w-full rounded-full" />
          <div className="skeleton mt-5 h-4 w-1/4" />
          <div className="skeleton mt-2 h-6 w-4/5" />
          <div className="mt-6 space-y-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-14 rounded-2xl" />
            ))}
          </div>
        </Screen>
      </>
    )
  }

  if (!notes || !current) {
    return (
      <>
        <SimplePracticeHeader onBack={() => navigate(-1)} />
        <Screen>
          <div className="card p-6 text-center">
            <p className="text-[14px] font-bold">{errorText(ui, notesQuery.error)}</p>
            <button className="btn btn-primary mt-4 w-full" onClick={() => navigate('/')}>
              {t(ui, 'processing.backHome')}
            </button>
          </div>
        </Screen>
      </>
    )
  }

  return (
    <>
      <header className="safe-top sticky top-0 z-40 border-b border-line/60 bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[680px] items-center gap-2 px-4">
          <button
            className="icon-btn -ml-1 shrink-0 border-transparent bg-transparent"
            onClick={() => setConfirmQuit(true)}
            aria-label={t(ui, 'common.back')}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold leading-tight">{t(ui, 'practice.title')}</p>
            <p className="truncate text-[10.5px] font-medium text-muted">{notes.title}</p>
          </div>
          {timerPref && !revealed ? (
            <span
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-extrabold tabular-nums ${
                secondsLeft <= 10 ? 'bg-bad-soft text-bad' : 'bg-surface2 text-muted'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              {formatTime(secondsLeft)}
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-bold tabular-nums text-muted">
              <Clock3 className="h-3 w-3" />
              {formatTime(elapsed)}
            </span>
          )}
        </div>
        <div className="mx-auto h-1.5 w-full max-w-[680px] overflow-hidden rounded-full bg-surface2">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <Screen className="pb-28 pt-4">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-accent-soft px-3 py-1.5 text-[11px] font-extrabold tabular-nums text-accent">
            {t(ui, 'practice.questionOf', { n: index + 1, total })}
          </span>
          <div className="flex items-center gap-1.5">
            {retryOnly ? (
              <span className="rounded-md bg-warn-soft px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-warn">
                {t(ui, 'result.retryWrong')}
              </span>
            ) : null}
            {current.difficulty ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide ${
                  current.difficulty === 'hard'
                    ? 'bg-bad-soft text-bad'
                    : current.difficulty === 'medium'
                      ? 'bg-warn-soft text-warn'
                      : 'bg-good-soft text-good'
                }`}
              >
                <Flame className="h-3 w-3" />
                {current.difficulty}
              </span>
            ) : null}
          </div>
        </div>

        <h1 className="mt-4 text-[21px] font-extrabold leading-[1.38] tracking-[-0.015em]">{current.question}</h1>

        <div className="mt-4 space-y-2.5" role="group" aria-label={t(ui, 'practice.question')}>
          {current.options.map((option, i) => {
            const isSelected = selected === i
            const isCorrect = current.correctIndex === i
            let style = 'border-line bg-surface hover:border-accent hover:bg-accent-soft/50 shadow-[var(--shadow-card)]'
            if (revealed) {
              if (isCorrect) style = 'border-good bg-good-soft'
              else if (isSelected) style = 'border-bad bg-bad-soft'
              else style = 'border-line bg-surface opacity-60'
            }
            return (
              <button
                key={i}
                onClick={() => choose(i)}
                disabled={revealed}
                className={`flex min-h-[3.75rem] w-full items-center gap-3.5 rounded-[22px] border-2 p-4 text-left transition-[background-color,border-color,transform,opacity] active:scale-[0.99] ${style}`}
                aria-pressed={isSelected}
              >
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 text-[13px] font-extrabold ${
                    revealed && isCorrect
                      ? 'border-good bg-good text-white'
                      : revealed && isSelected
                        ? 'border-bad bg-bad text-white'
                        : 'border-accent/30 bg-accent-soft text-accent'
                  }`}
                >
                  {revealed && isCorrect ? (
                    <Check className="h-4 w-4" strokeWidth={3} />
                  ) : revealed && isSelected ? (
                    <X className="h-4 w-4" strokeWidth={3} />
                  ) : (
                    mcqAnswerLetter(i)
                  )}
                </span>
                <span className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{option}</span>
              </button>
            )
          })}
        </div>

        {revealed ? (
          <div className="animate-fade-up mt-4">
            <div
              className={`rounded-[24px] border-2 p-4 sm:p-5 ${
                timedOut ? 'border-warn/25 bg-warn-soft/70' : correct ? 'border-good/25 bg-good-soft/60' : 'border-bad/25 bg-bad-soft/60'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold">
                {timedOut ? (
                  <>
                    <Clock3 className="h-4 w-4 text-warn" /> {t(ui, 'practice.timerOff')}
                  </>
                ) : correct ? (
                  <>
                    <Check className="h-4 w-4 text-good" strokeWidth={3} /> {t(ui, 'practice.correct')}
                  </>
                ) : (
                  <>
                    <X className="h-4 w-4 text-bad" strokeWidth={3} /> {t(ui, 'practice.wrong')}
                  </>
                )}
              </div>
              {!correct ? (
                <p className="mt-1.5 text-[12.5px] font-semibold text-ink/90">
                  {t(ui, 'practice.correctAnswer')}: <b>{mcqAnswerLetter(current.correctIndex)}. {current.options[current.correctIndex]}</b>
                </p>
              ) : null}
              <div className="mt-2 border-t border-black/5 pt-2.5 dark:border-white/10">
                <p className="flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wide text-muted">
                  <Lightbulb className="h-3.5 w-3.5" /> {t(ui, 'practice.explanation')}
                </p>
                <p className="mt-1 text-[13px] leading-[1.65] text-ink/85">{current.explanation}</p>
              </div>
            </div>

            <button
              className="btn btn-soft mt-2.5 w-full gap-2 text-[13px]"
              onClick={() => setWatchAt(current.timestamp)}
            >
              <Play className="h-3.5 w-3.5 fill-current text-accent" />
              {t(ui, 'practice.watchPart')} · {formatTime(current.timestamp)}
            </button>
          </div>
        ) : (
          <p className="mt-4 flex items-center gap-1.5 px-1 text-[11.5px] text-muted">
            <Lightbulb className="h-3.5 w-3.5 text-accent" />
            {t(ui, 'notes.practiceHint')}
          </p>
        )}

        <button
          className="btn btn-primary mt-5 h-[52px] w-full text-[15px]"
          onClick={next}
          disabled={!revealed || saveAttempt.isPending}
        >
          {saveAttempt.isPending ? (
            <Spinner className="h-4 w-4" />
          ) : index + 1 >= total ? (
            <>
              {t(ui, 'practice.finish')} <ArrowRight className="h-4 w-4" />
            </>
          ) : (
            <>
              {t(ui, 'practice.next')} <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </Screen>

      <Sheet
        open={confirmQuit}
        onClose={() => setConfirmQuit(false)}
        title={t(ui, 'practice.quitTitle')}
        closeLabel={t(ui, 'a11y.close')}
        footer={
          <>
            <button
              className="btn btn-soft flex-1"
              onClick={() => {
                setConfirmQuit(false)
                navigate(`/notes/${id}`)
              }}
            >
              {t(ui, 'common.back')}
            </button>
            <button className="btn btn-primary flex-1" onClick={() => setConfirmQuit(false)}>
              {t(ui, 'practice.keepPracticing')}
            </button>
          </>
        }
      >
        {t(ui, 'practice.quitBody')}
      </Sheet>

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

function SimplePracticeHeader({ onBack }: { onBack: () => void }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <header className="safe-top border-b border-line/60 bg-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-[680px] items-center gap-2 px-4">
        <button className="icon-btn -ml-1 border-transparent bg-transparent" onClick={onBack} aria-label={t(ui, 'common.back')}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="text-[15px] font-bold">{t(ui, 'practice.title')}</span>
      </div>
    </header>
  )
}
