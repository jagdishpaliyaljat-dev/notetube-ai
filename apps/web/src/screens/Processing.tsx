import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock3,
  FileText,
  ListChecks,
  Sparkles,
  Subtitles,
  X
} from 'lucide-react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { formatDuration, formatEta } from '@/lib/format'
import { t } from '@/lib/i18n'
import type { Job, JobStage } from '@/lib/types'
import { usePrefs } from '@/store/prefs'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StateViews'
import { Thumb } from '@/components/Thumb'
import { Screen } from '@/components/Screen'
import { BrandLink } from '@/components/Brand'
import { ThemeButton } from '@/components/ThemeButton'

const STAGE_ICONS = [Subtitles, FileText, ListChecks, FileText]

export function ProcessingScreen() {
  const { jobId = '' } = useParams()
  const ui = usePrefs((s) => s.uiLang)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [navigated, setNavigated] = useState(false)

  const jobQuery = useQuery<Job>({
    queryKey: ['job', jobId],
    queryFn: () => api.tickJob(jobId),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'done' || status === 'error' || status === 'cancelled' ? false : 650
    },
    refetchOnWindowFocus: true,
    retry: 2
  })

  const job = jobQuery.data

  useEffect(() => {
    if (!job) return
    if ((job.status === 'done' || job.status === 'cancelled') && job.notesId) {
      void qc.invalidateQueries({ queryKey: ['notes'] })
    }
    if (job.status === 'done' && job.notesId && !navigated) {
      setNavigated(true)
      void qc.invalidateQueries({ queryKey: ['stats'] })
      window.setTimeout(() => navigate(`/notes/${job.notesId}`, { replace: true }), 400)
    }
  }, [job, navigated, navigate, qc])

  const cancel = useMutation({
    mutationFn: () => api.cancelJob(jobId),
    onSuccess: () => {
      setConfirmCancel(false)
    }
  })

  const retry = useMutation({
    mutationFn: () => {
      if (!job) throw new Error('UNKNOWN')
      return api.startGeneration({
        videoId: job.videoId,
        url: `https://www.youtube.com/watch?v=${job.videoId}`,
        options: job.options
      })
    },
    onSuccess: (res) => {
      if (res.jobId) navigate(`/processing/${res.jobId}`, { replace: true })
      if (res.notesId) navigate(`/notes/${res.notesId}`, { replace: true })
    }
  })

  const stepIndex = useMemo(() => {
    if (!job) return 0
    switch (job.stage) {
      case 'transcript':
        return 0
      case 'notes':
      case 'summary':
        return 1
      case 'mcqs':
        return 2
      case 'pdf':
        return 3
      default:
        return 4
    }
  }, [job])

  const steps = [
    { title: t(ui, 'processing.stepTranscript'), sub: t(ui, 'processing.stageTranscriptSub'), icon: STAGE_ICONS[0] },
    { title: t(ui, 'processing.stepNotes'), sub: t(ui, 'processing.stageNotesSub'), icon: STAGE_ICONS[1] },
    { title: t(ui, 'processing.stepMcqs'), sub: t(ui, 'processing.stageMcqsSub'), icon: STAGE_ICONS[2] },
    { title: t(ui, 'processing.stepPdf'), sub: t(ui, 'processing.stagePdfSub'), icon: STAGE_ICONS[3] }
  ]

  const failed = job?.status === 'error' || jobQuery.isError
  const cancelled = job?.status === 'cancelled'
  const done = job?.status === 'done'
  const progress = done ? 100 : Math.max(2, job?.progress ?? 2)

  // Smoothly chase the polled progress so the ring/bar glide continuously
  // between 650ms polls instead of jumping. Instant under reduced motion.
  const [displayProgress, setDisplayProgress] = useState(progress)
  useEffect(() => {
    if (done) {
      setDisplayProgress(100)
      return
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplayProgress(progress)
      return
    }
    let current = displayProgress
    let raf = 0
    const tick = () => {
      const diff = progress - current
      if (Math.abs(diff) < 0.15) {
        if (current !== progress) {
          current = progress
          setDisplayProgress(current)
        }
        return
      }
      current += diff * 0.09
      setDisplayProgress(current)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress, done])
  const shownProgress = done ? 100 : displayProgress
  const errorMessage = job?.errorCode
    ? errorText(ui, job.errorCode)
    : jobQuery.isError
      ? errorText(ui, jobQuery.error)
      : t(ui, 'common.error')

  return (
    <>
      <header className="safe-top sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[680px] items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <button className="icon-btn -ml-1 border-transparent bg-transparent" onClick={() => navigate('/')} aria-label={t(ui, 'common.back')}>
              <ArrowLeft className="h-5 w-5" />
            </button>
            <BrandLink compact />
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeButton />
            {!done && !failed && !cancelled ? (
              <button className="icon-btn" onClick={() => setConfirmCancel(true)} aria-label={t(ui, 'processing.cancelYes')}>
                <X className="h-[18px] w-[18px]" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <Screen className="pt-4">
        {!job && jobQuery.isLoading ? (
          <div className="grid min-h-[50dvh] place-items-center">
            <div className="flex flex-col items-center gap-3 text-muted">
              <Spinner className="h-6 w-6 text-accent" />
              <p className="text-sm font-medium">{t(ui, 'common.loading')}</p>
            </div>
          </div>
        ) : null}

        {job ? (
          <div className="animate-fade-up">
            <div className="flex items-center gap-3">
              <Thumb src={job.thumbnail} alt={job.title} className="h-[58px] w-[102px]" rounded="rounded-[16px]" showPlay={false} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[13.5px] font-bold leading-snug">{job.title}</p>
                <p className="mt-1 text-[11px] font-medium text-muted">
                  {job.channel}
                  {job.durationSec > 0 ? ` · ${formatDuration(job.durationSec, ui)}` : ''}
                </p>
              </div>
            </div>

            {failed ? (
              <div className="card mt-5 p-5 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-line bg-bad-soft text-bad">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <h1 className="mt-3 text-lg font-extrabold">{t(ui, 'processing.failed')}</h1>
                <p className="mx-auto mt-1.5 max-w-[360px] text-[13px] leading-relaxed text-muted">{errorMessage}</p>
                {job?.errorMessage ? (
                  <p className="mx-auto mt-1 max-w-[360px] text-[11px] leading-relaxed text-muted/80">{job.errorMessage}</p>
                ) : null}
                <div className="mt-5 flex flex-col gap-2">
                  <button className="btn btn-primary w-full" onClick={() => retry.mutate()} disabled={retry.isPending}>
                    {retry.isPending ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                    {t(ui, 'processing.retry')}
                  </button>
                  <button className="btn btn-ghost w-full" onClick={() => navigate('/')}>
                    {t(ui, 'processing.backHome')}
                  </button>
                </div>
                {retry.isError ? <p className="mt-3 text-[12px] font-medium text-bad">{errorText(ui, retry.error)}</p> : null}
              </div>
            ) : cancelled ? (
              <div className="card mt-5 p-5 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-line bg-surface2 text-muted">
                  <X className="h-6 w-6" />
                </div>
                <h1 className="mt-3 text-lg font-extrabold">{t(ui, 'processing.cancelled')}</h1>
                <p className="mx-auto mt-1.5 max-w-[340px] text-[13px] leading-relaxed text-muted">{t(ui, 'processing.cancelledBody')}</p>
                <div className="mt-5 flex flex-col gap-2">
                  <button className="btn btn-primary w-full" onClick={() => retry.mutate()} disabled={retry.isPending}>
                    {retry.isPending ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                    {t(ui, 'processing.retry')}
                  </button>
                  <button className="btn btn-ghost w-full" onClick={() => navigate('/')}>
                    {t(ui, 'processing.backHome')}
                  </button>
                </div>
                {retry.isError ? <p className="mt-3 text-[12px] font-medium text-bad">{errorText(ui, retry.error)}</p> : null}
              </div>
            ) : (
              <>
                <div className="card relative mt-5 overflow-hidden p-5">
                  <div className="flex items-center gap-5">
                    <ProgressRing value={shownProgress} done={done} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.09em] text-accent">
                        {done ? t(ui, 'common.done') : t(ui, 'processing.title')}
                      </p>
                      <div key={done ? 'done' : stepIndex} className="animate-fade-up">
                      <h1 className="mt-1 text-[19px] font-extrabold leading-tight tracking-tight">
                        {done ? t(ui, 'toast.notesSaved') : steps[Math.min(stepIndex, 3)].title}
                      </h1>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                        {done
                          ? t(ui, 'processing.stagePdfSub')
                          : job.etaSec !== null && job.etaSec !== undefined
                            ? job.etaSec <= 3
                              ? t(ui, 'processing.etaSoon')
                              : t(ui, 'processing.eta', { time: formatEta(job.etaSec, ui) })
                            : t(ui, 'common.loading')}
                      </p>
                      </div>
                      {job.totalChunks > 1 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[10px] font-bold text-muted">
                            {t(ui, 'processing.chunk', { done: job.doneChunks, total: job.totalChunks })}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface2">
                    <div className="relative h-full overflow-hidden rounded-full bg-accent" style={{ width: `${shownProgress}%` }}>
                      <span aria-hidden="true" className="animate-shine absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                    </div>
                  </div>

                  {job.durationSec >= 30 * 60 ? (
                    <div className="mt-4 flex gap-2.5 rounded-2xl bg-warn-soft/70 p-3">
                      <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                      <p className="text-[11.5px] leading-relaxed text-ink/90">
                        {t(ui, 'processing.longVideo', { time: formatDuration(job.durationSec, ui) })}
                      </p>
                    </div>
                  ) : null}
                </div>

                <ol className="card mt-4 divide-y divide-line/70 p-1.5">
                  {steps.map((step, i) => {
                    const state = done || i < stepIndex ? 'done' : i === stepIndex ? 'active' : 'todo'
                    const Icon = state === 'done' ? Check : step.icon
                    return (
                      <li key={step.title} className="animate-fade-up flex items-center gap-3 p-3" style={{ animationDelay: `${i * 70}ms` }} aria-current={state === 'active' ? 'step' : undefined}>
                        <span
                          key={state}
                          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors ${state === 'done' ? 'animate-pop' : ''} ${
                            state === 'done'
                              ? 'bg-good-soft text-good'
                              : state === 'active'
                                ? 'bg-accent text-accent-ink'
                                : 'bg-surface2 text-muted'
                          }`}
                        >
                          {state === 'active' ? <Spinner className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[13.5px] font-bold ${state === 'todo' ? 'text-muted' : ''}`}>{step.title}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-muted">{step.sub}</span>
                        </span>
                        {state === 'done' ? <span className="text-[10px] font-bold uppercase tracking-wide text-good">{t(ui, 'common.done')}</span> : null}
                      </li>
                    )
                  })}
                </ol>

                <p className="mt-4 flex items-start gap-2 px-1 text-[11.5px] leading-relaxed text-muted">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  {t(ui, 'processing.canLeave')}
                </p>

                {job.transcriptSource ? (
                  <p className="mt-2 px-1 text-[10.5px] text-muted">
                    {t(ui, 'processing.transcriptSource', { source: job.transcriptSource })}
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {!job && jobQuery.isError ? (
          <div className="card p-5 text-center">
            <AlertTriangle className="mx-auto h-7 w-7 text-bad" />
            <p className="mt-3 text-[13.5px] font-semibold">{errorText(ui, jobQuery.error)}</p>
            <button className="btn btn-primary mt-4 w-full" onClick={() => navigate('/')}>
              {t(ui, 'processing.backHome')}
            </button>
          </div>
        ) : null}
      </Screen>

      <Sheet
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={t(ui, 'processing.cancelTitle')}
        closeLabel={t(ui, 'a11y.close')}
        footer={
          <>
            <button className="btn btn-soft flex-1" onClick={() => setConfirmCancel(false)}>
              {t(ui, 'processing.keepGoing')}
            </button>
            <button className="btn btn-primary flex-1 bg-bad shadow-none" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
              {cancel.isPending ? <Spinner className="h-4 w-4" /> : null}
              {t(ui, 'processing.cancelYes')}
            </button>
          </>
        }
      >
        {t(ui, 'processing.cancelBody')}
      </Sheet>
    </>
  )
}

function ProgressRing({ value, done }: { value: number; done: boolean }) {
  const size = 92
  const stroke = 7
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const offset = c - (Math.min(100, value) / 100) * c
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {!done ? <span aria-hidden="true" className="animate-ring-pulse absolute inset-0 rounded-full ring-2 ring-accent/35" /> : null}
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-[var(--c-surface-2)]" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className={`fill-none transition-[stroke-dashoffset] duration-700 ease-out ${done ? 'stroke-[var(--c-good)]' : 'stroke-[var(--c-accent)]'}`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        {done ? (
          <span className="animate-pop grid h-10 w-10 place-items-center rounded-full bg-good-soft text-good">
            <Check className="h-5 w-5" strokeWidth={3} />
          </span>
        ) : (
          <span className="text-center">
            <span className="block text-[20px] font-extrabold tabular-nums leading-none">{Math.round(value)}%</span>
          </span>
        )}
      </div>
    </div>
  )
}
