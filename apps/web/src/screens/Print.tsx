import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download, Printer } from 'lucide-react'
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
  const duration = notes.durationSec ? formatDuration(notes.durationSec, ui) : ''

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

      <main className="print-doc print-paper mx-auto my-5 w-full max-w-[820px] text-[#252a33] shadow-xl print:my-0 print:max-w-none print:shadow-none">
        {/* cover */}
        <section className="print-cover px-8 pb-8 pt-8 sm:px-12">
          <div className="print-brandbar flex items-center justify-between pb-2">
            <span className="text-[12px] font-extrabold tracking-[0.16em] text-[#5c6a8d]">NOTETUBE AI</span>
            <span className="text-[9.5px] font-semibold text-[#7c8595]">
              {formatDate(created, ui)} · {notesLanguageLabel(notes.language, ui)} · {notes.style === 'short' ? t(ui, 'home.styleShort') : t(ui, 'home.styleDetailed')}
            </span>
          </div>

          <h1 className="print-title mt-10 text-center text-[26px] font-extrabold leading-[1.25] tracking-[-0.01em] text-[#cf2f2f] sm:text-[31px]">
            {notes.title}
          </h1>
          <div className="print-title-rule" />
          <p className="mt-4 text-center text-[11.5px] font-medium text-[#7c8595]">
            {notes.channel}
            {duration ? ` · ${duration}` : ''} · {t(ui, 'brand.tagline')}
          </p>

          <div className="print-inlecture mt-8">
            <h2 className="print-inlecture-title">
              <span className="print-bang">!</span>
              {t(ui, 'print.inLecture')}
            </h2>
            <div className="print-watchbox">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-[#252a33]">
                  {notes.sections.length} {t(ui, 'notes.sections')} · {notes.mcqs.length} MCQs
                </p>
                <p className="mt-0.5 text-[9.5px] text-[#7c8595]">{t(ui, 'notes.verify')}</p>
              </div>
              <a href={youtubeUrlAt(notes.videoId, 0)} className="print-watch-pill">
                ▶ {t(ui, 'print.watch')} · 0:00
              </a>
            </div>
          </div>

          <p className="mt-6 text-[11.5px] leading-[1.85]">{notes.overview}</p>

          <div className="print-index mt-6">
            <p className="print-kicker">{t(ui, 'notes.sections')}</p>
            <ol className="mt-2 space-y-1.5">
              {notes.sections.map((section, i) => (
                <li key={i} className="print-index-row">
                  <span className={`print-index-num print-sec-${i % 4}`}>{i + 1}.</span>
                  <span className="print-index-title">{section.heading}</span>
                  <span className="print-leader" />
                  <a href={youtubeUrlAt(notes.videoId, section.startTime)} className="print-stamp">
                    ▶ {formatTime(section.startTime)}
                  </a>
                </li>
              ))}
            </ol>
          </div>

          <div className="print-howto mt-6">
            <p className="print-kicker text-[#3b63c9]">{t(ui, 'print.howTo')}</p>
            <ol className="mt-2 space-y-1.5">
              {[t(ui, 'print.howTo1'), t(ui, 'print.howTo2'), t(ui, 'print.howTo3')].map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 text-[10.5px] leading-[1.6]">
                  <span className="print-step">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-6">
            <p className="print-kicker">{t(ui, 'print.inside')}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <span className="print-tile print-tile-0">{notes.sections.length} {t(ui, 'notes.sections')}</span>
              <span className="print-tile print-tile-1">{notes.mcqs.length} MCQs + {t(ui, 'result.answerKey')}</span>
              <span className="print-tile print-tile-2">{t(ui, 'print.clickableTimestamps')}</span>
              <span className="print-tile print-tile-3">{t(ui, 'notes.quickRevision')}</span>
            </div>
          </div>
        </section>

        {/* notes */}
        <section className="print-notes px-8 py-7 sm:px-12">
          {notes.sections.map((section, i) => (
            <article key={i} className="print-section mt-6 first:mt-0 break-inside-avoid-page">
              <div className="print-section-head">
                <span className={`print-num print-sec-${i % 4}`}>{i + 1}</span>
                <h3 className={`print-section-title print-sec-${i % 4} text-[15px] font-extrabold leading-snug`}>{section.heading}</h3>
                <a href={youtubeUrlAt(notes.videoId, section.startTime)} className="print-stamp">
                  ▶ {formatTime(section.startTime)}
                </a>
              </div>

              <ul className="mt-3 space-y-2">
                {section.points.map((p, pi) => (
                  <li key={pi} className="flex gap-2.5 text-[11.5px] leading-[1.75]">
                    <span className={`print-tick ${pi % 2 === 0 ? 'print-tick-red' : 'print-tick-green'}`}>✓</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>

              {section.questions?.length ? (
                <div className="print-box print-questions mt-3">
                  <p className="print-box-label text-[#6d43a6]">{t(ui, 'notes.questions')}</p>
                  <div className="mt-1.5 space-y-2">
                    {section.questions.map((qa, qi) => (
                      <div key={qi}>
                        <p className="flex gap-2 text-[11px] font-semibold leading-[1.65]">
                          <span className="print-qbadge print-qbadge-q">Q</span>
                          <span>{qa.question}</span>
                        </p>
                        <p className="mt-0.5 flex gap-2 text-[10.5px] leading-[1.65] text-[#343943]">
                          <span className="print-qbadge print-qbadge-a">A</span>
                          <span>{qa.answer}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {section.definitions?.length ? (
                <div className="print-box print-def mt-3">
                  <p className="print-box-label">{t(ui, 'notes.definitions')}</p>
                  <dl className="mt-1.5 space-y-1.5">
                    {section.definitions.map((d, di) => (
                      <div key={di} className="flex flex-wrap items-baseline gap-x-2">
                        <dt className="text-[11px] font-bold text-[#6d43a6]">{d.term}</dt>
                        <span className="text-[11px] font-bold text-[#6d43a6]">→</span>
                        <dd className="min-w-[60%] flex-1 text-[10.5px] leading-[1.7] text-[#343943]">{d.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}

              {section.formulas?.length ? (
                <div className="print-box print-formula mt-3">
                  <p className="print-box-label text-[#9a6a05]">{t(ui, 'notes.formulas')}</p>
                  {section.formulas.map((f, fi) => (
                    <div key={fi} className="mt-1">
                      {f.name ? <p className="text-[8.5px] font-bold uppercase tracking-wide text-[#9a6a05]">{f.name}</p> : null}
                      <p className="text-[11.5px] font-bold leading-relaxed text-[#252a33]">{f.formula}</p>
                      {f.note ? <p className="text-[9.5px] text-[#7c8595]">{f.note}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {section.tables?.map((table, ti) => (
                <div key={ti} className="print-table mt-3 overflow-hidden">
                  {table.title ? <p className="px-2 pt-1.5 text-[8.5px] font-bold uppercase tracking-wide text-[#7c8595]">{table.title}</p> : null}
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
                            <td key={ci} className={`px-2 py-1.5 text-[9.5px] leading-snug ${ci === 0 ? 'font-semibold' : 'text-[#343943]'}`}>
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
                <div className="print-box print-yaad mt-3">
                  <p className="print-box-label text-[#1c8a58]">★ {t(ui, 'notes.yaadRakho')}</p>
                  <ul className="mt-1.5 space-y-1">
                    {section.yaadRakho.map((y, yi) => (
                      <li key={yi} className="flex gap-2 text-[10.5px] leading-[1.65]">
                        <span className="font-bold text-[#1c8a58]">→</span>
                        <span>{y}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {section.examTip ? (
                <div className="print-tip mt-2.5">
                  <span className="text-[#cf2f2f]">★</span>
                  <b className="text-[#cf2f2f]">{t(ui, 'notes.examTip')}</b>
                  <span className="text-[10.5px] leading-[1.7]">{section.examTip}</span>
                </div>
              ) : null}
            </article>
          ))}

          <div className="print-quick mt-7 break-inside-avoid">
            <h3 className="print-quick-banner">⚡ {t(ui, 'notes.quickRevision')}</h3>
            <ul className="mt-3 space-y-1.5">
              {notes.summary.map((line, i) => (
                <li key={i} className="flex gap-2.5 text-[10.5px] leading-[1.7]">
                  <span className="print-check" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {!notes.mcqs.length ? (
            <div className="print-verify mt-5">
              <p className="print-box-label text-[#3b63c9]">{t(ui, 'notes.verify')}</p>
              <a href={`https://youtu.be/${notes.videoId}`} className="text-[10px] font-bold text-[#3b63c9]">
                youtu.be/{notes.videoId}
              </a>
            </div>
          ) : null}
        </section>

        {/* mcqs */}
        <section className="print-mcqs print-separator px-8 py-7 sm:px-12">
          <div className="print-section-head">
            <span className="print-num print-sec-0">?</span>
            <h2 className="print-section-title print-sec-0 text-[16px] font-extrabold">
              {t(ui, 'notes.practice')} · {notes.mcqs.length}
            </h2>
          </div>

          <ol className="mt-4 space-y-4">
            {notes.mcqs.map((q, i) => (
              <li key={i} className="print-mcq break-inside-avoid">
                <p className="text-[11.5px] leading-snug">
                  <span className="mr-1.5 font-extrabold text-[#1c8a58]">
                    {t(ui, 'print.eg')} {i + 1}
                  </span>
                  <span className="font-semibold text-[#252a33]">{q.question}</span>
                </p>
                <div className="mt-1.5 space-y-0.5 pl-4">
                  {q.options.map((opt, oi) => (
                    <p key={oi} className="text-[10.5px] leading-snug text-[#343943]">
                      <span className="font-bold text-[#7c8595]">{mcqAnswerLetter(oi)}.</span> {opt}
                    </p>
                  ))}
                </div>
                <p className="print-answer mt-1.5">
                  <span>
                    {t(ui, 'print.answer')}: {mcqAnswerLetter(q.correctIndex)}. {q.options[q.correctIndex] ?? ''}
                  </span>
                  <a href={youtubeUrlAt(notes.videoId, q.timestamp)} className="print-stamp">
                    ▶ {formatTime(q.timestamp)}
                  </a>
                </p>
                <p className="mt-1 text-[9.5px] leading-[1.65] text-[#7c8595]">
                  <b>{t(ui, 'print.solution')}:</b> {q.explanation}
                </p>
              </li>
            ))}
          </ol>

          <div className="print-box print-key mt-6 break-inside-avoid">
            <h3 className="print-box-label text-[#9a6a05]">{t(ui, 'result.answerKey')}</h3>
            <div className="mt-2 grid grid-cols-4 gap-x-6 gap-y-1.5 sm:grid-cols-5">
              {notes.mcqs.map((q, i) => (
                <div key={i} className="flex items-baseline justify-between gap-2 border-b border-dashed border-[#e5c260] pb-1 text-[10px]">
                  <span className="font-semibold text-[#7c8595]">{i + 1}</span>
                  <span className="font-extrabold text-[#1c8a58]">{mcqAnswerLetter(q.correctIndex)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="print-verify mt-5">
            <p className="print-box-label text-[#3b63c9]">{t(ui, 'notes.verify')}</p>
            <a href={`https://youtu.be/${notes.videoId}`} className="text-[10px] font-bold text-[#3b63c9]">
              youtu.be/{notes.videoId}
            </a>
          </div>
        </section>

        <footer className="print-separator flex items-center justify-between px-8 py-4 text-[8.5px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b4] sm:px-12">
          <span>notetube.ai · YouTube Notes</span>
          <span>{notes.title.slice(0, 48)}</span>
          <a href={`https://youtu.be/${notes.videoId}`} className="text-[#9aa3b4]">
            youtu.be/{notes.videoId}
          </a>
        </footer>
      </main>
    </div>
  )
}
