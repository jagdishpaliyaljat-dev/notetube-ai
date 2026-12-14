import { useState, type ReactNode } from 'react'
import {
  BookOpen,
  FunctionSquare,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Quote,
  Sparkles,
  Target
} from 'lucide-react'
import { formatTime, youtubeUrlAt } from '@/lib/format'
import type { Definition, Formula, NoteTable, NotesData, Section, SectionVisual, VideoQuestion } from '@/lib/types'
import { usePlayer } from './VideoPlayer'
import { Reveal } from './Reveal'
import { usePrefs } from '@/store/prefs'
import { t } from '@/lib/i18n'

/* ----------------------------- highlight ----------------------------- */

export function Highlight({ text, query }: { text: string; query?: string }) {
  const q = query?.trim()
  if (!q || q.length < 2) return <>{text}</>
  const lower = text.toLocaleLowerCase()
  const needle = q.toLocaleLowerCase()
  const parts: ReactNode[] = []
  let cursor = 0
  let idx = lower.indexOf(needle)
  let guard = 0
  while (idx >= 0 && guard < 60) {
    if (idx > cursor) parts.push(text.slice(cursor, idx))
    parts.push(
      <mark key={`m${guard}`} className="rounded-[3px] bg-accent/25 px-0.5 text-ink">
        {text.slice(idx, idx + q.length)}
      </mark>
    )
    cursor = idx + q.length
    idx = lower.indexOf(needle, cursor)
    guard++
  }
  parts.push(text.slice(cursor))
  return <>{parts}</>
}

export function RichText({ text, query }: { text: string; query?: string }) {
  const chunks = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return (
    <>
      {chunks.map((chunk, i) => {
        if (chunk.startsWith('**') && chunk.endsWith('**') && chunk.length > 4) {
          return (
            <strong key={i} className="font-bold text-ink">
              <Highlight text={chunk.slice(2, -2)} query={query} />
            </strong>
          )
        }
        if (chunk.startsWith('`') && chunk.endsWith('`') && chunk.length > 2) {
          return (
            <code key={i} className="rounded bg-surface2 px-1 py-0.5 font-mono text-[0.9em]">
              {chunk.slice(1, -1)}
            </code>
          )
        }
        return <Highlight key={i} text={chunk} query={query} />
      })}
    </>
  )
}

/* --------------------------- timestamp chip --------------------------- */

export function TimestampChip({
  seconds,
  videoId,
  onSeek,
  subtle = false
}: {
  seconds: number
  videoId: string
  onSeek?: (sec: number) => void
  subtle?: boolean
}) {
  const player = usePlayer()
  const ui = usePrefs((s) => s.uiLang)
  const label = formatTime(seconds)

  const handle = () => {
    if (onSeek) {
      onSeek(seconds)
      return
    }
    if (player) {
      player.seek(seconds, true)
      document.getElementById('in-app-player')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    window.open(youtubeUrlAt(videoId, seconds), '_blank', 'noopener')
  }

  return (
    <button
      onClick={handle}
      className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border py-1 pl-2.5 pr-3 font-mono text-[11.5px] font-bold tabular-nums transition-[background-color,border-color,color,transform] active:scale-95 ${
        subtle
          ? 'border-line bg-surface text-muted hover:border-accent/50 hover:text-accent'
          : 'border-accent/35 bg-accent-soft text-accent hover:border-accent'
      }`}
      aria-label={t(ui, 'a11y.timestamp', { time: label })}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${subtle ? 'bg-muted' : 'bg-accent'}`} />
      {label}
    </button>
  )
}

/* ------------------------------ boxes ------------------------------- */

function Box({
  tone,
  icon,
  title,
  children
}: {
  tone: 'accent' | 'warn' | 'good'
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  const styles = {
    accent: 'border-accent/30 bg-accent-soft/60 text-accent',
    warn: 'border-warn/25 bg-warn-soft/70 text-warn',
    good: 'border-good/25 bg-good-soft/70 text-good'
  }[tone]
  return (
    <div className={`mt-3 rounded-[16px] border p-3.5 ${styles}`}>
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wide">
        {icon}
        <span>{title}</span>
      </div>
      <div className="text-ink">{children}</div>
    </div>
  )
}

function Definitions({ items, query }: { items: Definition[]; query?: string }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Box tone="accent" icon={<BookOpen className="h-3.5 w-3.5" />} title={t(ui, 'notes.definitions')}>
      <dl className="space-y-2.5">
        {items.map((d, i) => (
          <div key={i} className="rounded-[18px] bg-surface/85 p-3 ring-1 ring-line/50">
            <dt className="text-[13.5px] font-bold leading-snug">
              <RichText text={d.term} query={query} />
            </dt>
            <dd className="mt-1 text-[13px] leading-[1.65] text-muted">
              <RichText text={d.meaning} query={query} />
            </dd>
          </div>
        ))}
      </dl>
    </Box>
  )
}

function Formulas({ items, query }: { items: Formula[]; query?: string }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Box tone="good" icon={<FunctionSquare className="h-3.5 w-3.5" />} title={t(ui, 'notes.formulas')}>
      <div className="space-y-2">
        {items.map((f, i) => (
          <div key={i} className="rounded-[18px] bg-surface/85 px-3.5 py-3 ring-1 ring-line/50">
            {f.name ? <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">{f.name}</p> : null}
            <p className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[13.5px] font-semibold leading-relaxed text-ink">
              <RichText text={f.formula} query={query} />
            </p>
            {f.note ? (
              <p className="mt-1 text-[11.5px] leading-snug text-muted">
                <RichText text={f.note} query={query} />
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </Box>
  )
}

function VideoQuestions({ items, query }: { items: VideoQuestion[]; query?: string }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Box tone="accent" icon={<HelpCircle className="h-3.5 w-3.5" />} title={t(ui, 'notes.questions')}>
      <div className="space-y-2.5">
        {items.map((item, i) => (
          <div key={i} className="rounded-[18px] bg-surface/85 p-3 ring-1 ring-line/50">
            <p className="flex gap-2 text-[13.5px] font-semibold leading-snug text-ink">
              <span className="mt-[1px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-accent/12 text-[9px] font-extrabold text-accent">
                Q
              </span>
              <span>
                <RichText text={item.question} query={query} />
              </span>
            </p>
            <p className="mt-1.5 flex gap-2 text-[13px] leading-[1.65] text-muted">
              <span className="mt-[1px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-good/12 text-[9px] font-extrabold text-good">
                A
              </span>
              <span>
                <RichText text={item.answer} query={query} />
              </span>
            </p>
          </div>
        ))}
      </div>
    </Box>
  )
}

function YaadRakho({ items, query }: { items: string[]; query?: string }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Box tone="warn" icon={<Lightbulb className="h-3.5 w-3.5" />} title={t(ui, 'notes.yaadRakho')}>
      <ul className="space-y-1.5">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2 text-[13.5px] leading-[1.65]">
            <Sparkles className="mt-[3px] h-3.5 w-3.5 shrink-0 text-warn" />
            <span>
              <RichText text={item} query={query} />
            </span>
          </li>
        ))}
      </ul>
    </Box>
  )
}

function ExamTip({ text, query }: { text: string; query?: string }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <Box tone="accent" icon={<Target className="h-3.5 w-3.5" />} title={t(ui, 'notes.examTip')}>
      <p className="text-[13.5px] leading-[1.7]">
        <Quote className="mr-1 inline h-3.5 w-3.5 text-accent/60" />
        <RichText text={text} query={query} />
      </p>
    </Box>
  )
}

function VisualBlock({ visual }: { visual: SectionVisual }) {
  const steps = visual.steps.slice(0, 6)
  const title = visual.title || (visual.kind === 'flow' ? 'Flow' : visual.kind === 'cycle' ? 'Cycle' : visual.kind === 'compare' ? 'Compare' : 'Key points')
  const palette = ['#7045D8', '#2563EB', '#B45309', '#9333EA', '#059669', '#DC2626']
  if (visual.kind === 'compare') {
    const mid = Math.ceil(steps.length / 2)
    const left = steps.slice(0, mid)
    const right = steps.slice(mid)
    return (
      <div className="mt-3 rounded-[16px] border border-line bg-surface2/60 p-3.5">
        <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted">{title}</p>
        <div className="grid grid-cols-2 gap-2">
          {[left, right].map((col, ci) => (
            <div key={ci} className="space-y-1.5 rounded-xl bg-surface p-2.5 ring-1 ring-line/70">
              {col.map((s, i) => (
                <div key={i} className="flex items-start gap-2 text-[12px] leading-snug text-ink/90">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: palette[(ci * 2 + i) % palette.length] }} />
                  <span>{s}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (visual.kind === 'cycle') {
    return (
      <div className="mt-3 rounded-[16px] border border-line bg-surface2/60 p-3.5">
        <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted">{title}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {steps.map((s, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="rounded-full border border-accent/25 bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-ink">{s}</span>
              {i < steps.length - 1 ? <span className="text-accent">→</span> : <span className="text-accent">↺</span>}
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="mt-3 rounded-2xl border border-line bg-surface2/40 p-3">
      <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted">{title}</p>
      <div className="space-y-2">
        {steps.map((s, i) => (
          <div key={i} className="flex items-start gap-2.5">
            <div className="flex flex-col items-center">
              <span className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-extrabold text-white" style={{ background: palette[i % palette.length] }}>{i + 1}</span>
              {i < steps.length - 1 ? <span className="mt-1 h-full min-h-3 w-px bg-line" /> : null}
            </div>
            <div className="rounded-xl bg-surface px-3 py-2 text-[12px] leading-snug text-ink/90 ring-1 ring-line/70 flex-1">{s}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function NotesTableBlock({ table, query }: { table: NoteTable; query?: string }) {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-line">
      <div className="flex items-center gap-1.5 border-b border-line bg-surface2 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-muted">
        <ListChecks className="h-3.5 w-3.5" />
        {table.title || t(ui, 'notes.table')}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[440px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="bg-surface2/60">
              {table.headers.map((h, i) => (
                <th key={i} className="border-b border-line px-3 py-2 font-bold text-ink">
                  <RichText text={h} query={query} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr key={ri} className="odd:bg-surface even:bg-surface2/30">
                {row.map((cell, ci) => (
                  <td key={ci} className={`px-3 py-2 align-top leading-snug ${ci === 0 ? 'font-semibold text-ink' : 'text-muted'}`}>
                    <RichText text={cell} query={query} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ----------------------------- sections ----------------------------- */

function PointList({ points, query }: { points: string[]; query?: string }) {
  return (
    <ul className="mt-3 space-y-2.5">
      {points.map((p, i) => (
        <li key={i} className="relative pl-4 text-[14.5px] leading-[1.78] text-ink/90">
          <span className="absolute left-0 top-[0.72em] h-2 w-2 rounded-full bg-accent" />
          <RichText text={p} query={query} />
        </li>
      ))}
    </ul>
  )
}

function SectionBlock({ section, index, videoId, query, onSeek }: { section: Section; index: number; videoId: string; query?: string; onSeek?: (s: number) => void }) {
  return (
    <section
      id={`section-${index + 1}`}
      className="scroll-mt-24 rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-[11.5px] font-black text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)] ">
          {String(index + 1).padStart(2, '0')}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="min-w-0 text-[18px] font-extrabold leading-snug tracking-[-0.015em] text-ink">
              <RichText text={section.heading} query={query} />
            </h2>
            <TimestampChip seconds={section.startTime} videoId={videoId} onSeek={onSeek} />
          </div>
        </div>
      </div>

      <div className="mt-3 h-px bg-line/70" />
      {section.visual ? <VisualBlock visual={section.visual} /> : null}
      <PointList points={section.points} query={query} />
      {section.questions?.length ? <VideoQuestions items={section.questions} query={query} /> : null}

      {section.subsections?.map((sub, i) => (
        <div key={i} className="mt-4 rounded-[16px] border border-accent/15 bg-surface2/60 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-bold text-ink">
              <RichText text={sub.heading} query={query} />
            </h3>
            {typeof sub.startTime === 'number' ? (
              <TimestampChip seconds={sub.startTime} videoId={videoId} onSeek={onSeek} subtle />
            ) : null}
          </div>
          <PointList points={sub.points} query={query} />
        </div>
      ))}

      {section.definitions?.length ? <Definitions items={section.definitions} query={query} /> : null}
      {section.formulas?.length ? <Formulas items={section.formulas} query={query} /> : null}
      {section.tables?.map((table, i) => <NotesTableBlock key={i} table={table} query={query} />)}
      {section.yaadRakho?.length ? <YaadRakho items={section.yaadRakho} query={query} /> : null}
      {section.examTip ? <ExamTip text={section.examTip} query={query} /> : null}
    </section>
  )
}

function matches(value: unknown, q: string): boolean {
  return JSON.stringify(value ?? '').toLocaleLowerCase().includes(q)
}

export function NotesView({
  notes,
  query = '',
  onSeek,
  showOverview = false,
  showSummary = true
}: {
  notes: NotesData
  query?: string
  onSeek?: (sec: number) => void
  showOverview?: boolean
  showSummary?: boolean
}) {
  const ui = usePrefs((s) => s.uiLang)
  const q = query.trim().toLocaleLowerCase()
  const sections = q ? notes.sections.filter((s) => matches(s, q)) : notes.sections
  const summary = q ? notes.summary.filter((line) => line.toLocaleLowerCase().includes(q)) : notes.summary
  const overviewMatch = !q || notes.overview.toLocaleLowerCase().includes(q)

  if (q && !sections.length && !summary.length && !overviewMatch) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm font-medium text-muted">{t(ui, 'notes.noMatches')}</p>
      </div>
    )
  }

  return (
    <div className="note-prose">
      {showOverview && (!q || overviewMatch) ? (
        <Reveal className="mb-3">
        <div className="rounded-[20px] border border-accent/20 bg-accent-soft/40 p-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-accent">
            <BookOpen className="h-3.5 w-3.5" /> {t(ui, 'notes.overview')}
          </div>
          <p className="text-[14px] leading-[1.75] text-ink/90">
            <RichText text={notes.overview} query={q} />
          </p>
        </div>
        </Reveal>
      ) : null}

      <div className="space-y-3">
        {sections.map((section) => {
          const index = notes.sections.indexOf(section)
          return (
            <Reveal key={`${section.heading}-${index}`}>
              <SectionBlock section={section} index={index} videoId={notes.videoId} query={q} onSeek={onSeek} />
            </Reveal>
          )
        })}
      </div>

      {showSummary && summary.length ? (
        <Reveal className="mt-4">
        <div className="rounded-[20px] border border-accent/25 border-l-4 border-l-accent bg-accent-soft/60 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_8px_16px_-8px_var(--c-accent)]">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-[12px] font-extrabold uppercase tracking-[0.1em] text-accent">{t(ui, 'notes.quickRevision')}</p>
              <p className="text-[10.5px] text-muted">{ui === 'hi' ? 'आख़िरी मिनट रिवीज़न' : 'Last-minute revision'}</p>
            </div>
          </div>
          <ol className="stagger space-y-2">
            {summary.map((line, i) => (
              <li key={i} className="flex gap-2.5 text-[13.5px] leading-[1.7]">
                <span className="mt-[2px] grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface text-[10.5px] font-extrabold tabular-nums text-accent ring-1 ring-accent/30">
                  {i + 1}
                </span>
                <span className="text-ink/90">
                  <RichText text={line} query={q} />
                </span>
              </li>
            ))}
          </ol>
        </div>
        </Reveal>
      ) : null}
    </div>
  )
}

/* --------------------------- misc helpers --------------------------- */

export function useLocalSearch(initial = '') {
  const [query, setQuery] = useState(initial)
  return { query, setQuery, active: query.trim().length > 0 }
}
