import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download, Printer, Sparkles } from 'lucide-react'
import { api } from '@/lib/api'
import { openDownload } from '@/lib/download'
import { errorText } from '@/lib/errors'
import { formatDate, formatDuration, formatTime, notesLanguageLabel, youtubeUrlAt } from '@/lib/format'
import { t } from '@/lib/i18n'
import { mcqAnswerLetter } from '@/lib/notesText'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { Spinner } from '@/components/StateViews'

export function PrintScreen() {
  const { id = '' } = useParams()
  const ui = usePrefs((s) => s.uiLang)
  const navigate = useNavigate()
  const [downloading, setDownloading] = useState(false)

  const notesQuery = useQuery({
    queryKey: ['note', id],
    queryFn: () => api.getNotes(id),
    enabled: Boolean(id),
    staleTime: Infinity
  })

  useEffect(() => {
    document.title = notesQuery.data?.data.title ? `${notesQuery.data.data.title} — NoteTube AI` : 'NoteTube AI'
    return () => {
      document.title = 'NoteTube AI'
    }
  }, [notesQuery.data])

  const record = notesQuery.data
  const notes = record?.data

  const serverPdf = async () => {
    setDownloading(true)
    try {
      const res = await api.generatePdf(id)
      if (res.url) {
        openDownload(res.url)
      } else {
        window.print()
      }
    } catch {
      toast(t(ui, 'toast.pdfFailed'), 'error')
    } finally {
      setDownloading(false)
    }
  }

  if (notesQuery.isLoading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center">
        <Spinner className="h-6 w-6 text-accent" />
      </div>
    )
  }

  if (!notes || !record) {
    return (
      <div className="mx-auto max-w-[420px] px-5 py-16 text-center">
        <p className="text-[14px] font-bold">{errorText(ui, notesQuery.error)}</p>
        <button className="btn btn-primary mt-4 w-full" onClick={() => navigate('/')}>
          {t(ui, 'processing.backHome')}
        </button>
      </div>
    )
  }

  const created = new Date(record.createdAt)

  return (
    <div className="print-root">
      <div className="print-toolbar sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[820px] items-center gap-2 px-4">
          <button className="icon-btn -ml-1 border-transparent bg-transparent" onClick={() => navigate(`/notes/${id}`)} aria-label={t(ui, 'common.back')}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold leading-tight">{t(ui, 'print.title')}</p>
            <p className="truncate text-[10px] text-muted">{t(ui, 'print.hint')}</p>
          </div>
          <button className="btn btn-soft h-9 gap-1.5 px-3 text-[11.5px]" onClick={() => void serverPdf()} disabled={downloading}>
            {downloading ? <Spinner className="h-4 w-4" /> : <Download className="h-3.5 w-3.5" />}
            {t(ui, 'common.download')}
          </button>
          <button className="btn btn-primary h-9 gap-1.5 px-3 text-[11.5px]" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            {t(ui, 'print.button')}
          </button>
        </div>
      </div>

      <main className="print-doc print-paper mx-auto my-5 w-full max-w-[820px] text-[#1d2b49] shadow-xl print:my-0 print:max-w-none print:shadow-none">
        {/* cover */}
        <section className="print-cover px-8 pb-8 pt-10 sm:px-12 sm:pt-12">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#b33a2f] text-white">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none">
                  <path d="M8.6 5.8v12.4L18.4 12 8.6 5.8Z" fill="currentColor" />
                </svg>
              </span>
              <span className="text-[15px] font-extrabold tracking-tight text-[#1d2b49]">
                Note<span className="text-[#b33a2f]">Tube</span> AI
              </span>
            </div>
            <span className="print-stamp-label">
              {notesLanguageLabel(notes.language, ui)} · {notes.style === 'short' ? t(ui, 'home.styleShort') : t(ui, 'home.styleDetailed')}
            </span>
          </div>

          <div className="mt-10">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#b33a2f]">{t(ui, 'brand.tagline')}</p>
              <h1 className="print-title mt-2 text-[26px] font-black leading-[1.22] tracking-[-0.01em] sm:text-[31px]">{notes.title}</h1>
              <p className="mt-4 text-[12.5px] font-medium text-[#788193]">
                {notes.channel}
                {notes.durationSec ? ` · ${formatDuration(notes.durationSec, ui)}` : ''}
              </p>
              <p className="mt-1 text-[12.5px] font-medium text-[#788193]">{t(ui, 'print.coverDate', { date: formatDate(created, ui) })}</p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] font-semibold text-[#788193]">
                <span>
                  {notes.sections.length} {t(ui, 'notes.sections')}
                </span>
                <span>{notes.mcqs.length} MCQ</span>
                <a href={`https://youtu.be/${notes.videoId}`} className="text-[#b33a2f] underline decoration-wavy underline-offset-2">
                  youtu.be/{notes.videoId}
                </a>
              </div>
            </div>
          </div>

          <div className="print-overview mt-8">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#b33a2f]">{t(ui, 'notes.overview')}</p>
            <p className="mt-1.5 text-[12.5px] leading-[1.75]">{notes.overview}</p>
          </div>
          <p className="mt-4 flex gap-1.5 text-[10.5px] leading-relaxed text-[#788193]">
            <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#b33a2f]" />
            {t(ui, 'notes.verify')}
          </p>
        </section>

        {/* notes */}
        <section className="print-notes print-separator px-8 py-7 sm:px-12">
          <h2 className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#b33a2f]">{t(ui, 'notes.sections')}</h2>
          {notes.sections.map((section, i) => (
            <article key={i} className="print-section mt-5 break-inside-avoid-page">
              <div className="flex items-baseline gap-2">
                <span className="print-num">{i + 1}</span>
                <h3 className="print-section-title text-[15px] font-extrabold leading-snug">{section.heading}</h3>
                <a href={youtubeUrlAt(notes.videoId, section.startTime)} className="print-stamp">
                  {formatTime(section.startTime)}
                </a>
              </div>

              <ul className="mt-2 space-y-1.5 pl-1">
                {section.points.map((p, pi) => (
                  <li key={pi} className="flex gap-2 text-[11.5px] leading-[1.72]">
                    <span className="print-dot" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>

              {section.definitions?.length ? (
                <div className="print-box print-def mt-2.5">
                  <p className="text-[8.5px] font-extrabold uppercase tracking-[0.14em] text-[#b33a2f]">{t(ui, 'notes.definitions')}</p>
                  <dl className="mt-1 space-y-1.5">
                    {section.definitions.map((d, di) => (
                      <div key={di}>
                        <dt className="text-[11px] font-bold text-[#b33a2f]">{d.term}</dt>
                        <dd className="text-[10.5px] leading-[1.65] text-[#27354d]">{d.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}

              {section.formulas?.length ? (
                <div className="print-box print-formula mt-2">
                  <p className="text-[8.5px] font-extrabold uppercase tracking-[0.14em] text-[#b33a2f]">{t(ui, 'notes.formulas')}</p>
                  {section.formulas.map((f, fi) => (
                    <div key={fi} className="mt-1">
                      {f.name ? <p className="text-[9px] font-bold uppercase tracking-wide text-[#788193]">{f.name}</p> : null}
                      <p className="text-[11.5px] font-semibold leading-relaxed">{f.formula}</p>
                      {f.note ? <p className="text-[9.5px] text-[#788193]">{f.note}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {section.tables?.map((table, ti) => (
                <div key={ti} className="print-table mt-2.5 overflow-hidden">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr>
                        {table.headers.map((h, hi) => (
                          <th key={hi} className="px-2 py-1.5 text-[9.5px] font-bold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className={`px-2 py-1.5 text-[9.5px] leading-snug ${ci === 0 ? 'font-semibold' : 'text-[#27354d]'}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}

              {section.yaadRakho?.length ? (
                <div className="print-box print-yaad mt-2">
                  <p className="text-[8.5px] font-extrabold uppercase tracking-[0.14em] text-[#9a5a05]">{t(ui, 'notes.yaadRakho')}</p>
                  <ul className="mt-1 space-y-0.5">
                    {section.yaadRakho.map((y, yi) => (
                      <li key={yi} className="text-[10.5px] leading-[1.6]">★ {y}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {section.examTip ? (
                <div className="print-box print-tip mt-2">
                  <p className="text-[8.5px] font-extrabold uppercase tracking-[0.14em] text-[#2458a6]">{t(ui, 'notes.examTip')}</p>
                  <p className="mt-0.5 text-[10.5px] leading-[1.65]">{section.examTip}</p>
                </div>
              ) : null}
            </article>
          ))}

          <div className="print-box print-quick mt-6">
            <h3 className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#b33a2f]">{t(ui, 'notes.quickRevision')}</h3>
            <ol className="mt-2 space-y-1">
              {notes.summary.map((line, i) => (
                <li key={i} className="flex gap-2 text-[10.5px] leading-[1.65]">
                  <span className="w-3 shrink-0 font-bold text-[#b33a2f]">{i + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* mcqs */}
        <section className="print-mcqs print-separator break-before-page px-8 py-7 sm:px-12">
          <h2 className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#b33a2f]">{t(ui, 'notes.practice')}</h2>
          <p className="mt-1 text-[10px] text-[#788193]">{notes.mcqs.length} MCQs · {t(ui, 'result.answerKey')}</p>
          <ol className="mt-3 space-y-3">
            {notes.mcqs.map((q, i) => (
              <li key={i} className="print-mcq break-inside-avoid">
                <p className="text-[11.5px] font-bold leading-snug">
                  {i + 1}. {q.question}
                </p>
                <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5">
                  {q.options.map((opt, oi) => (
                    <p key={oi} className="text-[10.5px] leading-snug text-[#27354d]">
                      <span className="font-bold text-[#b33a2f]">{mcqAnswerLetter(oi)}.</span> {opt}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ol>

          <div className="print-box print-key mt-6 break-inside-avoid">
            <h3 className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#b33a2f]">{t(ui, 'result.answerKey')}</h3>
            <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-1.5 sm:grid-cols-4">
              {notes.mcqs.map((q, i) => (
                <div key={i} className="flex items-center justify-between gap-2 border-b border-dashed border-[#e4d9bd] pb-1 text-[10px]">
                  <span className="font-semibold text-[#788193]">Q{i + 1}</span>
                  <span className="font-extrabold text-[#b33a2f]">{mcqAnswerLetter(q.correctIndex)}</span>
                  <a href={youtubeUrlAt(notes.videoId, q.timestamp)} className="tabular-nums text-[#2458a6]">
                    {formatTime(q.timestamp)}
                  </a>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[9px] leading-relaxed text-[#788193]">{t(ui, 'notes.verify')}</p>
          </div>
        </section>

        <footer className="print-separator flex items-center justify-between px-8 py-4 text-[8.5px] font-semibold uppercase tracking-[0.12em] text-[#9a9aad] sm:px-12">
          <span>NoteTube AI</span>
          <span>{notes.title.slice(0, 48)}</span>
          <span>youtu.be/{notes.videoId}</span>
        </footer>
      </main>
    </div>
  )
}
