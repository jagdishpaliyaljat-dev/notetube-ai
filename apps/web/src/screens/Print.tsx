import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download } from 'lucide-react'
import { api } from '@/lib/api'
import { errorText } from '@/lib/errors'
import { formatDate, formatDuration, formatTime, notesLanguageLabel, youtubeUrlAt } from '@/lib/format'
import { t } from '@/lib/i18n'
import { mcqAnswerLetter } from '@/lib/notesText'
import { savePdf } from '@/lib/print'
import { usePrefs } from '@/store/prefs'
import { toast } from '@/store/toasts'
import { QrCode } from '@/components/QrCode'
import { Spinner } from '@/components/StateViews'

function renderPointText(text: string): ReactNode {
  const arrowIdx = text.indexOf(' → ')
  if (arrowIdx > 0 && arrowIdx <= 48) {
    return (
      <>
        <span className="print-kv-key">{text.slice(0, arrowIdx)}</span>
        {' → '}
        <span>{text.slice(arrowIdx + 3)}</span>
      </>
    )
  }
  const colonIdx = text.indexOf(': ')
  if (colonIdx > 0 && colonIdx <= 38) {
    return (
      <>
        <span className="print-kv-key">{text.slice(0, colonIdx)}</span>
        {' → '}
        <span>{text.slice(colonIdx + 2)}</span>
      </>
    )
  }
  return text
}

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

  const save = async () => {
    setDownloading(true)
    try {
      window.scrollTo({ top: 0 })
      await savePdf(notes?.title ? `NoteTube — ${notes.title.slice(0, 60)}` : undefined)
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
  const watchUrl = `https://youtu.be/${notes.videoId}`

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
          <button className="btn btn-primary h-9 gap-1.5 px-3 text-[11.5px]" onClick={() => void save()} disabled={downloading}>
            {downloading ? <Spinner className="h-4 w-4" /> : <Download className="h-3.5 w-3.5" />}
            {t(ui, 'print.button')}
          </button>
        </div>
      </div>

      <main className="print-doc print-paper mx-auto my-5 w-full max-w-[820px] text-[#1f2937] shadow-xl print:my-0 print:max-w-none print:shadow-none">
        <div className="print-watermark" aria-hidden="true">
          <span>NOTETUBE.AI</span>
        </div>

        {/* screen-preview running header (replaced by @page margin boxes in print) */}
        <header className="print-page-header">
          <span className="print-header-brand">NOTETUBE AI</span>
          <div className="print-header-meta">
            <span className="print-header-field">Date {formatDate(created, ui)}</span>
            <span className="print-header-field">Page 1</span>
          </div>
        </header>

        {/* cover */}
        <section className="print-cover px-8 pb-8 pt-4 sm:px-12">
          <h1 className="print-title mt-4 text-center text-[25px] leading-[1.25] tracking-[-0.01em] sm:text-[30px]">
            {notes.title}
          </h1>
          <div className="print-title-rule" />
          <p className="mt-3 text-center text-[11.5px] font-medium text-[#4b5b76]">
            {notes.channel}
            {duration ? ` · ${duration}` : ''} · {notesLanguageLabel(notes.language, ui)} ·{' '}
            {notes.style === 'short' ? t(ui, 'home.styleShort') : t(ui, 'home.styleDetailed')}
          </p>

          <div className="mt-7">
            <div className="print-section-head">
              <span className="print-num print-sec-0">i</span>
              <h2 className="print-section-title print-sec-0 print-wave-0 text-[16px] font-bold">
                {t(ui, 'print.inLecture')}
              </h2>
            </div>

            <div className="print-watchbox">
              <a href={watchUrl} className="print-qr-wrap" aria-label={t(ui, 'print.watch')}>
                <QrCode value={watchUrl} size={74} />
              </a>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-bold uppercase tracking-[0.02em] text-[#1f2937]">
                  {notes.sections.length} {t(ui, 'notes.sections')} · {notes.mcqs.length} MCQs
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#4b5b76]">
                  {duration || t(ui, 'notes.verify')}
                </p>
                <a href={youtubeUrlAt(notes.videoId, 0)} className="print-watch-pill mt-2">
                  ▶ {t(ui, 'print.watch')} · 0:00
                </a>
              </div>
            </div>
          </div>

          <p className="mt-5 text-[12px] leading-[1.8] text-[#1f2937]">{notes.overview}</p>

          <div className="print-index mt-5">
            <ol className="space-y-1.5">
              {notes.sections.map((section, i) => (
                <li key={i} className="print-index-row">
                  <span className="print-index-num">{i + 1}.</span>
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
            <p className="print-kicker text-[#2f55b8]">{t(ui, 'print.howTo')}</p>
            <ol className="mt-2 space-y-1.5">
              {[t(ui, 'print.howTo1'), t(ui, 'print.howTo2'), t(ui, 'print.howTo3')].map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 text-[11px] leading-[1.6]">
                  <span className="print-step">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-5">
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
          {notes.sections.map((section, i) => {
            const colorIdx = i % 4
            return (
              <article key={i} className="print-section mt-6 first:mt-0 break-inside-avoid-page">
                <div className="print-section-head">
                  <span className={`print-num print-sec-${colorIdx}`}>{i + 1}</span>
                  <h3 className={`print-section-title print-sec-${colorIdx} print-wave-${colorIdx} text-[16px] font-bold leading-snug`}>
                    {section.heading}
                  </h3>
                  <a href={youtubeUrlAt(notes.videoId, section.startTime)} className="print-stamp">
                    ▶ {formatTime(section.startTime)}
                  </a>
                </div>

                <ul className="mt-3 space-y-1.5">
                  {section.points.map((p, pi) => (
                    <li key={pi} className="flex gap-2.5 text-[12px] leading-[1.7]">
                      <span className={`print-bullet-arrow ${pi % 2 === 0 ? 'print-arrow-red' : 'print-arrow-green'}`}>
                        ➜
                      </span>
                      <span>{renderPointText(p)}</span>
                    </li>
                  ))}
                </ul>

                {section.questions?.length ? (
                  <div className="print-box print-questions mt-3">
                    <p className="print-box-label text-[#6d28d9]">{t(ui, 'notes.questions')}</p>
                    <div className="mt-1.5 space-y-2">
                      {section.questions.map((qa, qi) => (
                        <div key={qi}>
                          <p className="flex gap-2 text-[11.5px] font-bold leading-[1.6]">
                            <span className="print-qbadge print-qbadge-q">Q</span>
                            <span>{qa.question}</span>
                          </p>
                          <p className="mt-0.5 flex gap-2 text-[11px] leading-[1.6] text-[#334155]">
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
                          <dt className="text-[11.5px] font-bold text-[#6d28d9]">{d.term}</dt>
                          <span className="text-[11.5px] font-bold text-[#6d28d9]">→</span>
                          <dd className="min-w-[60%] flex-1 text-[11px] leading-[1.65] text-[#334155]">{d.meaning}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}

                {section.formulas?.length ? (
                  <div className="print-box print-formula mt-3">
                    <p className="print-box-label text-[#b45309]">{t(ui, 'notes.formulas')}</p>
                    {section.formulas.map((f, fi) => (
                      <div key={fi} className="mt-1">
                        {f.name ? <p className="text-[9.5px] font-bold uppercase tracking-wide text-[#b45309]">{f.name}</p> : null}
                        <p className="text-[12px] font-bold leading-relaxed text-[#1f2937]">{f.formula}</p>
                        {f.note ? <p className="text-[10px] text-[#64748b]">{f.note}</p> : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {section.tables?.map((table, ti) => (
                  <div key={ti} className="print-table mt-3 overflow-hidden">
                    {table.title ? <p className="bg-[#fef9c3] px-2.5 pt-1.5 text-[9px] font-bold uppercase tracking-wide text-[#92400e]">{table.title}</p> : null}
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr>
                          {table.headers.map((h, hi) => (
                            <th key={hi} className="px-2.5 py-1.5 text-[10.5px]">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {table.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci} className={`px-2.5 py-1.5 text-[10.5px] leading-snug ${ci === 0 ? 'font-bold text-[#1f2937]' : 'text-[#334155]'}`}>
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
                    <p className="print-box-label text-[#15803d]">★ {t(ui, 'notes.yaadRakho')}</p>
                    <ul className="mt-1.5 space-y-1">
                      {section.yaadRakho.map((y, yi) => (
                        <li key={yi} className="flex gap-2 text-[11px] leading-[1.6]">
                          <span className="font-bold text-[#15803d]">→</span>
                          <span>{y}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {section.examTip ? (
                  <div className="print-tip mt-2.5">
                    <span className="text-[#cf2f2f]">★</span>
                    <span className="print-tip-pill">{t(ui, 'notes.examTip')}</span>
                    <span className="leading-[1.65]">{section.examTip}</span>
                  </div>
                ) : null}
              </article>
            )
          })}

          <div className="print-quick mt-8 break-inside-avoid">
            <div className="print-quick-wrap">
              <h3 className="print-quick-banner">⚡ {t(ui, 'notes.quickRevision')}</h3>
            </div>
            <ul className="mt-4 space-y-2">
              {notes.summary.map((line, i) => (
                <li key={i} className="flex gap-2.5 text-[11.5px] leading-[1.65]">
                  <span className="print-check" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {!notes.mcqs.length ? (
            <div className="print-verify mt-5">
              <p className="print-box-label text-[#2f55b8]">{t(ui, 'notes.verify')}</p>
              <a href={watchUrl} className="text-[10.5px] font-bold text-[#2f55b8]">
                youtu.be/{notes.videoId}
              </a>
            </div>
          ) : null}
        </section>

        {/* mcqs */}
        {notes.mcqs.length ? (
          <section className="print-mcqs print-separator px-8 py-7 sm:px-12">
            <div className="print-section-head">
              <span className="print-num print-sec-0">?</span>
              <h2 className="print-section-title print-sec-0 print-wave-0 text-[16px] font-bold">
                {t(ui, 'notes.practice')} · {notes.mcqs.length}
              </h2>
            </div>

            <ol className="mt-4 space-y-4">
              {notes.mcqs.map((q, i) => (
                <li key={i} className="print-mcq break-inside-avoid">
                  <p className="text-[12px] leading-snug">
                    <span className="mr-1.5 font-bold text-[#15803d]">
                      {t(ui, 'print.eg')} {i + 1}.
                    </span>
                    <span className="font-bold text-[#1f2937]">{q.question}</span>
                  </p>
                  <div className="mt-1.5 space-y-0.5 pl-4">
                    {q.options.map((opt, oi) => (
                      <p key={oi} className="flex gap-1.5 text-[11px] leading-snug text-[#334155]">
                        <span className="font-bold text-[#15803d]">→</span>
                        <span>
                          <b className="text-[#475569]">{mcqAnswerLetter(oi)}.</b> {opt}
                        </span>
                      </p>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10.5px] italic leading-[1.6] text-[#475569]">
                    <b className="not-italic text-[#334155]">{t(ui, 'print.solution')}:</b> {q.explanation}
                  </p>
                  <p className="print-answer mt-1.5">
                    <span>
                      {t(ui, 'print.answer')}: {mcqAnswerLetter(q.correctIndex)}. {q.options[q.correctIndex] ?? ''}
                    </span>
                    <a href={youtubeUrlAt(notes.videoId, q.timestamp)} className="print-stamp">
                      ▶ {formatTime(q.timestamp)}
                    </a>
                  </p>
                </li>
              ))}
            </ol>

            <div className="print-box print-key mt-6 break-inside-avoid">
              <h3 className="print-box-label text-[#b45309]">{t(ui, 'result.answerKey')}</h3>
              <div className="mt-2 grid grid-cols-4 gap-x-6 gap-y-1.5 sm:grid-cols-5">
                {notes.mcqs.map((q, i) => (
                  <div key={i} className="flex items-baseline justify-between gap-2 border-b border-dashed border-[#eab308] pb-1 text-[10.5px]">
                    <span className="font-bold text-[#64748b]">{i + 1}</span>
                    <span className="font-bold text-[#15803d]">{mcqAnswerLetter(q.correctIndex)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="print-verify mt-5">
              <p className="print-box-label text-[#2f55b8]">{t(ui, 'notes.verify')}</p>
              <a href={watchUrl} className="text-[10.5px] font-bold text-[#2f55b8]">
                youtu.be/{notes.videoId}
              </a>
            </div>
          </section>
        ) : null}

        <footer className="print-page-footer print-separator">
          <span>notetube.ai · YouTube Notes</span>
          <span className="print-page-circle">1</span>
        </footer>
      </main>
    </div>
  )
}
