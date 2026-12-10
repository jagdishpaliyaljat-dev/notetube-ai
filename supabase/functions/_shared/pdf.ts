// @ts-nocheck — pdfkit ships no Deno types; this module keeps the PDF layout in one place.
/**
 * A4 handwritten study-notes PDF.
 *
 * - Kalam (Devanagari + Latin) gives the notebook handwriting feel. Its base64
 *   payload lives in `fonts.ts` because Edge Functions cannot read disk files.
 * - Every page gets cream paper, ruled lines and a red margin before content is
 *   drawn, so the notes look like a topper's notebook rather than a document.
 * - No video thumbnail: the cover is the first handwritten page.
 * - Every timestamp is a clickable `youtu.be/<id>?t=<seconds>` link.
 */

import PDFDocument from 'npm:pdfkit@0.21.0';
import { FONT_BOLD, FONT_REGULAR } from './fonts.ts';
import type { Mcq, NotesData, Section } from './types.ts';

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 52;
const CONTENT_W = A4.width - MARGIN * 2;
const FOOTER_H = 34;
const BOTTOM = A4.height - MARGIN - FOOTER_H;
const RULE_GAP = 27;

const COLOR = {
  paper: '#fffdf5',
  rule: '#dbe7f3',
  margin: '#eeb5b0',
  ink: '#1d2b49',
  body: '#27354d',
  muted: '#788193',
  accent: '#b33a2f',
  accentSoft: '#fbe9e5',
  highlight: '#f9e3a4',
  good: '#146b50',
  goodSoft: '#e4f5ed',
  warn: '#9a5a05',
  warnSoft: '#fdf2d4',
  tip: '#2458a6',
  tipSoft: '#e9f1ff',
  tableHead: '#fbecc3',
  soft: '#fffaeb',
  border: '#e4d9bd'
};

const LABELS = {
  hi: {
    overview: 'ओवरव्यू',
    chapters: 'चैप्टर',
    quick: 'क्विक रिवीज़न',
    definitions: 'परिभाषाएँ',
    formulas: 'फ़ॉर्मूले',
    yaad: 'याद रखो',
    tip: 'एग्ज़ाम टिप',
    mcq: 'MCQ अभ्यास',
    key: 'उत्तर कुंजी',
    explanation: 'व्याख्या',
    keyNote: 'हर अक्षर उस प्रश्न के विकल्पों के क्रम से मिलता है।',
    verify: 'वीडियो से जाँचें',
    verifyNote: 'हर तथ्य, फ़ॉर्मूला और तारीख़ को वीडियो के संबंधित हिस्से से मिला लें।',
    notes: 'टॉपर नोट्स',
    page: 'पेज',
    difficulty: { easy: 'आसान', medium: 'मध्यम', hard: 'कठिन' }
  },
  en: {
    overview: 'Overview',
    chapters: 'Chapters',
    quick: 'Quick Revision',
    definitions: 'Definitions',
    formulas: 'Formulas',
    yaad: 'Yaad Rakho',
    tip: 'Exam Tip',
    mcq: 'MCQ Practice',
    key: 'Answer Key',
    explanation: 'Explanation',
    keyNote: 'Each letter matches the option order printed with that question.',
    verify: 'Verify with video',
    verifyNote: 'Cross-check every fact, formula and date against the linked part of the video.',
    notes: 'Topper Notes',
    page: 'Page',
    difficulty: { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
  },
  hinglish: {
    overview: 'Overview',
    chapters: 'Chapters',
    quick: 'Quick Revision',
    definitions: 'Definitions',
    formulas: 'Formulas',
    yaad: 'Yaad Rakho',
    tip: 'Exam Tip',
    mcq: 'MCQ Practice',
    key: 'Answer Key',
    explanation: 'Explanation',
    keyNote: 'Har letter us question ke option order se match karta hai.',
    verify: 'Verify with video',
    verifyNote: 'Har fact, formula aur date ko video ke linked part se cross-check karein.',
    notes: 'Topper Notes',
    page: 'Page',
    difficulty: { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
  }
} as const;

export type PdfLang = keyof typeof LABELS;

export interface PdfInput {
  notes: NotesData;
  generatedAt?: Date;
}

function clock(total: number): string {
  const s = Math.max(0, Math.round(total || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

function videoLink(videoId: string, seconds: number): string {
  return `https://youtu.be/${videoId}?t=${Math.max(0, Math.floor(seconds || 0))}`;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function langOf(notes: NotesData): PdfLang {
  return notes.language in LABELS ? (notes.language as PdfLang) : 'hinglish';
}

/**
 * Replacement glyphs for characters the bundled fonts do not cover.
 * Anything still missing (emoji, dingbats) is dropped so the PDF never shows tofu.
 */
const GLYPH_FALLBACK: Record<string, string> = {
  '⇒': '→', '⟶': '→', '➜': '→', '➔': '→', '➝': '→', '➞': '→', '➡': '→', '➢': '→', '➤': '→',
  '↦': '→', '⇢': '→', '⬅': '←', '⬆': '↑', '⬇': '↓',
  '✔': '✓', '☑': '✓', '✅': '✓', '✘': '✗', '✖': '✗', '❌': '✗', '❎': '✗',
  '🎯': '*', '📌': '•', '💡': '!', '⚡': '!', '🔥': '*', '📚': '*', '🧠': '*', '🚀': '→',
  'ₙ': 'n', '′': "'", '″': '"', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' '
};

function makeSanitizer(font: any): (value: string) => string {
  return (value: string): string => {
    if (!value) return '';
    let out = '';
    for (const char of value) {
      const cp = char.codePointAt(0) ?? 0;
      if (char === '\n' || char === '\r' || char === '\t') {
        out += char === '\r' ? '' : char;
        continue;
      }
      if (cp === 0x200d || cp === 0xfe0e || cp === 0xfe0f) continue;
      if (font.hasGlyphForCodePoint(cp)) {
        out += char;
        continue;
      }
      const mapped = GLYPH_FALLBACK[char];
      if (mapped) out += mapped;
    }
    return out.replace(/[ \t\u00a0]{2,}/g, ' ').trim();
  };
}

function sanitizeNotes(notes: NotesData, clean: (value: string) => string): NotesData {
  const opt = (value: string | undefined): string | undefined => (value === undefined ? undefined : clean(value));
  return {
    ...notes,
    title: clean(notes.title),
    channel: clean(notes.channel),
    overview: clean(notes.overview),
    sections: notes.sections.map((section) => ({
      ...section,
      heading: clean(section.heading),
      points: section.points.map(clean),
      definitions: section.definitions?.map((def) => ({ term: clean(def.term), meaning: clean(def.meaning) })),
      formulas: section.formulas?.map((formula) => ({
        ...formula,
        name: opt(formula.name),
        formula: clean(formula.formula),
        note: opt(formula.note)
      })),
      yaadRakho: section.yaadRakho?.map(clean),
      examTip: opt(section.examTip),
      tables: section.tables?.map((table) => ({
        ...table,
        title: opt(table.title),
        headers: table.headers.map(clean),
        rows: table.rows.map((row) => row.map((cell) => clean(String(cell ?? ''))))
      }))
    })),
    summary: notes.summary.map(clean),
    mcqs: notes.mcqs.map((mcq) => ({
      ...mcq,
      question: clean(mcq.question),
      options: mcq.options.map(clean),
      explanation: clean(mcq.explanation)
    }))
  };
}

export async function renderNotesPdf(input: PdfInput): Promise<Uint8Array> {
  const labels = LABELS[langOf(input.notes)];
  const generatedAt = input.generatedAt ?? new Date();

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: {
      Title: `${input.notes.title} — NoteTube AI`,
      Author: 'NoteTube AI',
      Subject: `${input.notes.language.toUpperCase()} · ${input.notes.style} notes`,
      Creator: 'NoteTube AI'
    }
  });

  doc.registerFont('Kalam', decodeBase64(FONT_REGULAR));
  doc.registerFont('KalamBold', decodeBase64(FONT_BOLD));

  const chunks: Uint8Array[] = [];
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on('data', (chunk: Uint8Array) => chunks.push(chunk));
    doc.on('end', () => {
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.length;
      }
      resolve(out);
    });
    doc.on('error', reject);
  });

  doc.font('Kalam');
  activeHeader = null;

  // The constructor has already created page 1; every later page gets paper
  // before its content through the pageAdded listener.
  drawPaper(doc);
  doc.on('pageAdded', () => drawPaper(doc));

  const coverageFont = doc._font?.font;
  const notes = coverageFont ? sanitizeNotes(input.notes, makeSanitizer(coverageFont)) : input.notes;

  drawCover(doc, notes, labels, generatedAt);
  drawContent(doc, notes, labels);
  drawFooters(doc, notes, labels);
  doc.end();
  return done;
}

/* ------------------------------------------------------------------------- */
/*  Paper and text helpers                                                   */
/* ------------------------------------------------------------------------- */

function drawPaper(doc: any): void {
  doc.save();
  doc.rect(0, 0, A4.width, A4.height).fill(COLOR.paper);

  // Ruled notebook lines.
  doc.lineWidth(0.55).strokeColor(COLOR.rule);
  for (let y = 118; y < A4.height - 24; y += RULE_GAP) {
    doc.moveTo(36, y).lineTo(A4.width - 28, y).stroke();
  }

  // Red margin line and punch holes.
  doc.moveTo(40, 38).lineTo(40, A4.height - 30).lineWidth(1).strokeColor(COLOR.margin).stroke();
  doc.fillColor('#f1ecdd');
  doc.circle(20, 250, 4).fill();
  doc.circle(20, 592, 4).fill();
  doc.restore();
}

function setFont(doc: any, bold = false, size = 11.2, color = COLOR.body): void {
  doc.font(bold ? 'KalamBold' : 'Kalam').fontSize(size).fillColor(color);
}

let activeHeader: (() => void) | null = null;

function ensureSpace(doc: any, height: number, header?: () => void): void {
  if (doc.y + height <= BOTTOM) return;
  doc.addPage();
  const draw = header ?? activeHeader;
  if (draw) draw();
}

function wavyRule(doc: any, x1: number, x2: number, y: number, color = COLOR.rule, width = 0.8): void {
  doc.save();
  doc.lineWidth(width).strokeColor(color);
  const step = 18;
  for (let x = x1; x < x2; x += step) {
    const end = Math.min(x + step, x2);
    doc.moveTo(x, y);
    doc.bezierCurveTo(x + (end - x) * 0.25, y - 2, x + (end - x) * 0.75, y + 2, end, y);
    doc.stroke();
  }
  doc.restore();
}

function handCircle(doc: any, x: number, y: number, radius: number, color = COLOR.accent): void {
  doc.save();
  doc.lineWidth(1.25).strokeColor(color);
  doc.ellipse(x, y, radius + 0.6, radius - 0.3).stroke();
  doc.restore();
}

function paragraph(doc: any, text: string, opts: { size?: number; bold?: boolean; color?: string; gap?: number; x?: number; width?: number } = {}): void {
  setFont(doc, opts.bold ?? false, opts.size ?? 11.2, opts.color ?? COLOR.body);
  doc.text(text, opts.x ?? MARGIN, doc.y, {
    width: opts.width ?? CONTENT_W,
    lineGap: opts.gap ?? 4,
    align: 'left'
  });
}

function heading(doc: any, text: string, color = COLOR.ink, size = 18): void {
  setFont(doc, true, size, color);
  const height = doc.heightOfString(text, { width: CONTENT_W, lineGap: 3 });
  ensureSpace(doc, height + 22);
  const y = doc.y;
  doc.text(text, MARGIN, y, { width: CONTENT_W, lineGap: 3 });
  const endX = Math.min(A4.width - MARGIN, MARGIN + Math.max(120, doc.widthOfString(text) + 12));
  wavyRule(doc, MARGIN, endX, y + height + 4, COLOR.accent, 1.2);
  doc.y = y + height + 16;
}

function timedHeading(doc: any, headingText: string, startTime: number, videoId: string): void {
  const size = 15;
  setFont(doc, true, size, COLOR.ink);
  const stamp = `▶ ${clock(startTime)}`;
  setFont(doc, false, 10, COLOR.accent);
  const stampWidth = doc.widthOfString(stamp);
  const textWidth = CONTENT_W - stampWidth - 18;
  const textHeight = doc.heightOfString(headingText, { width: textWidth, lineGap: 2 });
  ensureSpace(doc, Math.max(textHeight, 18) + 14);

  const top = doc.y;
  setFont(doc, true, size, COLOR.ink);
  doc.text(headingText, MARGIN, top, { width: textWidth, lineGap: 2 });

  const stampX = A4.width - MARGIN - stampWidth;
  const stampY = top + 3;
  setFont(doc, false, 10, COLOR.accent);
  doc.text(stamp, stampX, stampY, { lineBreak: false });
  const url = videoLink(videoId, startTime);
  doc.link(stampX - 3, stampY - 2, stampWidth + 6, 13, url);

  doc.y = Math.max(doc.y, top + textHeight) + 8;
}

/* ------------------------------------------------------------------------- */
/*  Cover                                                                    */
/* ------------------------------------------------------------------------- */

function drawCover(doc: any, notes: NotesData, labels: (typeof LABELS)[PdfLang], date: Date): void {
  // A strip of washi tape across the top.
  doc.save();
  doc.translate(A4.width / 2, 58);
  doc.rotate(-2);
  doc.rect(-46, -9, 92, 18).fill('#f1dcae');
  doc.restore();

  // Brand row.
  setFont(doc, true, 14, COLOR.accent);
  doc.text('NoteTube AI', MARGIN, 76, { lineBreak: false });
  setFont(doc, false, 9.5, COLOR.muted);
  doc.text(labels.notes.toUpperCase(), MARGIN, 78, {
    width: CONTENT_W,
    align: 'right',
    lineBreak: false,
    characterSpacing: 1.3
  });

  // Hand-drawn stamp.
  const stampW = 104;
  const stampH = 34;
  doc.save();
  doc.translate(A4.width - MARGIN - stampW, 108);
  doc.rotate(-5);
  doc.roundedRect(0, 0, stampW, stampH, 3).lineWidth(1.25).strokeColor(COLOR.accent).stroke();
  setFont(doc, true, 9.4, COLOR.accent);
  doc.text('HANDWRITTEN', 7, 5, { width: stampW - 14, align: 'center', lineBreak: false, characterSpacing: 0.7 });
  setFont(doc, false, 9, COLOR.accent);
  doc.text('STUDY NOTES', 7, 18, { width: stampW - 14, align: 'center', lineBreak: false, characterSpacing: 0.9 });
  doc.restore();

  // Title with a highlighter swipe.
  const titleY = 160;
  const titleWidth = CONTENT_W - 4;
  setFont(doc, true, 28, COLOR.ink);
  const titleHeight = doc.heightOfString(notes.title, { width: titleWidth, lineGap: 4 });
  doc.save();
  doc.fillColor(COLOR.highlight).fillOpacity(0.62);
  doc.rect(MARGIN - 4, titleY - 3, CONTENT_W - 2, Math.min(titleHeight + 8, 110)).fill();
  doc.restore();

  setFont(doc, true, 28, COLOR.ink);
  doc.text(notes.title, MARGIN, titleY, { width: titleWidth, lineGap: 4 });
  let y = titleY + titleHeight + 17;
  wavyRule(doc, MARGIN, MARGIN + Math.min(360, CONTENT_W), y, COLOR.accent, 1.5);

  // Meta line.
  y += 20;
  const meta = [notes.channel ?? '', notes.durationSec ? clock(notes.durationSec) : '', formatDate(date)]
    .filter(Boolean)
    .join('   ·   ');
  setFont(doc, false, 12.5, COLOR.muted);
  doc.text(meta, MARGIN, y, { width: CONTENT_W, lineGap: 3 });
  y = doc.y + 8;

  setFont(doc, false, 11.8, COLOR.body);
  const stats = [
    `${notes.sections.length} ${labels.chapters}`,
    `${notes.mcqs.length} MCQ`,
    `${notes.language.toUpperCase()} · ${notes.style}`
  ].join('   ·   ');
  doc.text(stats, MARGIN, y, { width: CONTENT_W, lineGap: 3 });
  y = doc.y + 24;

  // Overview in a taped note.
  if (notes.overview) {
    const innerW = CONTENT_W - 30;
    setFont(doc, false, 11.2, COLOR.body);
    const overviewHeight = doc.heightOfString(notes.overview, { width: innerW, lineGap: 4.2 });
    const boxHeight = overviewHeight + 44;
    doc.save();
    doc.dash(5, { space: 3 });
    doc.roundedRect(MARGIN, y, CONTENT_W, boxHeight, 5).fillAndStroke(COLOR.soft, COLOR.border);
    doc.undash();
    doc.restore();
    setFont(doc, true, 9, COLOR.accent);
    doc.text(labels.overview.toUpperCase(), MARGIN + 15, y + 11, { characterSpacing: 1.1 });
    setFont(doc, false, 11.2, COLOR.body);
    doc.text(notes.overview, MARGIN + 15, y + 26, { width: innerW, lineGap: 4.2 });
    y += boxHeight + 18;
  }

  // Footer — keep it above the bottom margin so PDFKit never adds a blank page.
  const footerY = A4.height - 116;
  wavyRule(doc, MARGIN, A4.width - MARGIN, footerY, COLOR.rule, 0.8);
  setFont(doc, true, 10.5, COLOR.accent);
  doc.text(labels.verify, MARGIN, footerY + 12, { lineBreak: false });
  setFont(doc, false, 10.5, COLOR.muted);
  doc.text(`youtube.com/watch?v=${notes.videoId}`, MARGIN, footerY + 12, {
    width: CONTENT_W,
    align: 'right',
    lineBreak: false
  });
  doc.link(MARGIN, footerY + 10, CONTENT_W, 14, `https://www.youtube.com/watch?v=${notes.videoId}`);
  setFont(doc, false, 9.2, COLOR.muted);
  doc.text(labels.verifyNote, MARGIN, footerY + 30, { width: CONTENT_W, lineGap: 2.8 });
}

/* ------------------------------------------------------------------------- */
/*  Content pages                                                            */
/* ------------------------------------------------------------------------- */

function drawContent(doc: any, notes: NotesData, labels: (typeof LABELS)[PdfLang]): void {
  doc.addPage();
  drawPageHeader(doc, notes);
  activeHeader = () => drawPageHeader(doc, notes);

  heading(doc, labels.chapters, COLOR.ink, 18);
  doc.moveDown(0.2);

  notes.sections.forEach((section, index) => {
    drawSection(doc, section, index + 1, notes.videoId, labels);
  });

  // Quick revision.
  if (notes.summary.length) {
    if (doc.y + 220 > BOTTOM) {
      doc.addPage();
      drawPageHeader(doc, notes);
    } else {
      doc.moveDown(0.9);
    }
    heading(doc, labels.quick, COLOR.ink, 18);
    notes.summary.forEach((line, index) => {
      setFont(doc, false, 11.2, COLOR.body);
      const height = doc.heightOfString(line, { width: CONTENT_W - 30, lineGap: 4 });
      ensureSpace(doc, height + 12);
      const y = doc.y;
      setFont(doc, true, 11, COLOR.accent);
      doc.text(String(index + 1).padStart(2, '0'), MARGIN, y, { width: 24, lineBreak: false });
      setFont(doc, false, 11.2, COLOR.body);
      doc.text(line, MARGIN + 30, y, { width: CONTENT_W - 30, lineGap: 4 });
      doc.y = Math.max(doc.y, y + height) + 6;
    });
  }

  // MCQs.
  if (notes.mcqs.length) {
    doc.addPage();
    drawPageHeader(doc, notes);
    heading(doc, `${labels.mcq} · ${notes.mcqs.length}`, COLOR.ink, 18);
    doc.moveDown(0.4);
    notes.mcqs.forEach((mcq, index) => drawMcq(doc, mcq, index + 1, notes, labels));

    const keyHeight = 100 + Math.ceil(notes.mcqs.length / 5) * 34;
    if (doc.y + keyHeight > BOTTOM) {
      doc.addPage();
      drawPageHeader(doc, notes);
    } else {
      doc.moveDown(1.0);
    }
    heading(doc, labels.key, COLOR.ink, 18);
    drawAnswerKey(doc, notes.mcqs, labels);
  }

  // Verify note.
  doc.moveDown(1.2);
  ensureSpace(doc, 66);
  const y = doc.y;
  doc.save();
  doc.dash(5, { space: 3 });
  doc.roundedRect(MARGIN, y, CONTENT_W, 58, 5).fillAndStroke(COLOR.tipSoft, '#b9cdea');
  doc.undash();
  doc.restore();
  setFont(doc, true, 9.4, COLOR.tip);
  doc.text(labels.verify.toUpperCase(), MARGIN + 15, y + 10, { characterSpacing: 0.7 });
  setFont(doc, false, 10, COLOR.tip);
  doc.text(labels.verifyNote, MARGIN + 15, y + 26, { width: CONTENT_W - 30, lineGap: 3 });
  doc.link(MARGIN + 15, y + 8, CONTENT_W - 30, 44, `https://www.youtube.com/watch?v=${notes.videoId}`);
  doc.y = y + 68;
}

function drawPageHeader(doc: any, notes: NotesData): void {
  const top = 52;
  setFont(doc, false, 9.8, COLOR.muted);
  doc.text(notes.title, MARGIN, top, {
    width: CONTENT_W - 90,
    lineBreak: false,
    ellipsis: true
  });
  setFont(doc, true, 10, COLOR.accent);
  doc.text('NoteTube AI', MARGIN, top, { width: CONTENT_W, align: 'right', lineBreak: false });
  wavyRule(doc, MARGIN, A4.width - MARGIN, top + 19, COLOR.rule, 0.8);
  doc.y = top + 38;
}

function drawSection(doc: any, section: Section, number: number, videoId: string, labels: (typeof LABELS)[PdfLang]): void {
  const stamp = `▶ ${clock(section.startTime)}`;
  setFont(doc, false, 10, COLOR.accent);
  const stampWidth = doc.widthOfString(stamp);
  const headingWidth = CONTENT_W - 28 - stampWidth - 14;
  setFont(doc, true, 15, COLOR.ink);
  const textHeight = doc.heightOfString(section.heading, { width: headingWidth, lineGap: 2 });
  let firstPointHeight = 0;
  if (section.points.length) {
    setFont(doc, false, 11.2, COLOR.body);
    firstPointHeight = doc.heightOfString(section.points[0], { width: CONTENT_W - 22, lineGap: 4 });
  }
  ensureSpace(doc, textHeight + firstPointHeight + 34);
  const top = doc.y;

  // Number in a hand-drawn circle.
  handCircle(doc, MARGIN + 10, top + 8, 10);
  setFont(doc, true, 10.5, COLOR.accent);
  doc.text(String(number), MARGIN + 5, top + 3, { width: 10, align: 'center', lineBreak: false });

  // Heading + timestamp.
  const textX = MARGIN + 30;
  setFont(doc, true, 15, COLOR.ink);
  doc.text(section.heading, textX, top, { width: headingWidth, lineGap: 2 });
  const stampX = A4.width - MARGIN - stampWidth;
  setFont(doc, false, 10, COLOR.accent);
  doc.text(stamp, stampX, top + 3, { lineBreak: false });
  doc.link(stampX - 3, top - 1, stampWidth + 6, 13, videoLink(videoId, section.startTime));
  doc.y = Math.max(doc.y, top + textHeight) + 5;
  wavyRule(doc, textX, Math.min(A4.width - MARGIN, textX + Math.max(120, doc.widthOfString(section.heading) + 14)), top + textHeight + 4, COLOR.margin, 1);
  doc.y += 13;

  // Bullets.
  for (const point of section.points) {
    setFont(doc, false, 11.2, COLOR.body);
    const height = doc.heightOfString(point, { width: CONTENT_W - 24, lineGap: 4 });
    ensureSpace(doc, height + 8);
    const y = doc.y;
    setFont(doc, true, 10.5, COLOR.accent);
    doc.text('•', MARGIN + 6, y, { lineBreak: false });
    setFont(doc, false, 11.2, COLOR.body);
    doc.text(point, MARGIN + 22, y, { width: CONTENT_W - 22, lineGap: 4 });
    doc.y += 4.5;
  }

  if (section.definitions?.length) {
    doc.moveDown(0.4);
    drawDefinitions(doc, section.definitions, labels.definitions);
  }

  if (section.formulas?.length) {
    doc.moveDown(0.4);
    drawFormulas(doc, section.formulas, labels.formulas);
  }

  if (section.yaadRakho?.length) {
    doc.moveDown(0.4);
    drawBulletBox(doc, labels.yaad, section.yaadRakho, COLOR.warnSoft, COLOR.warn);
  }

  if (section.examTip) {
    doc.moveDown(0.4);
    drawTip(doc, labels.tip, section.examTip);
  }

  for (const table of section.tables ?? []) {
    doc.moveDown(0.5);
    drawTable(doc, table, labels);
  }

  doc.moveDown(1);
  wavyRule(doc, MARGIN, A4.width - MARGIN, doc.y, COLOR.rule, 0.9);
  doc.y += 14;
}

function drawDefinitions(doc: any, definitions: Section['definitions'], title: string): void {
  if (!definitions?.length) return;
  const innerW = CONTENT_W - 32;
  let height = 34;
  for (const def of definitions) {
    setFont(doc, true, 11, COLOR.accent);
    const termH = doc.heightOfString(def.term, { width: innerW, lineGap: 3 });
    setFont(doc, false, 10.6, COLOR.body);
    const meaningH = doc.heightOfString(def.meaning, { width: innerW, lineGap: 3.4 });
    height += termH + meaningH + 10;
  }
  ensureSpace(doc, height + 8);

  const y = doc.y;
  doc.save();
  doc.dash(5, { space: 3 });
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 4).fillAndStroke(COLOR.accentSoft, '#e9c4bd');
  doc.undash();
  doc.restore();
  let cy = y + 12;
  setFont(doc, true, 9, COLOR.accent);
  doc.text(title.toUpperCase(), MARGIN + 15, cy, { characterSpacing: 0.7 });
  cy += 15;
  for (const def of definitions) {
    setFont(doc, true, 11, COLOR.accent);
    doc.text(def.term, MARGIN + 15, cy, { width: innerW, lineGap: 3 });
    cy = doc.y + 1;
    setFont(doc, false, 10.6, COLOR.body);
    doc.text(def.meaning, MARGIN + 15, cy, { width: innerW, lineGap: 3.4 });
    cy = doc.y + 6;
    if (cy > BOTTOM - 20) break;
  }
  doc.y = Math.max(doc.y, y + height) + 10;
}

function drawFormulas(doc: any, formulas: Section['formulas'], title: string): void {
  if (!formulas?.length) return;
  const innerW = CONTENT_W - 32;
  let height = 34;
  for (const formula of formulas) {
    setFont(doc, true, 11, COLOR.ink);
    height += doc.heightOfString(formula.formula, { width: innerW, lineGap: 3 }) + 14;
    if (formula.note) {
      setFont(doc, false, 9.8, COLOR.muted);
      height += doc.heightOfString(formula.note, { width: innerW, lineGap: 3 }) + 2;
    }
  }
  ensureSpace(doc, height + 8);

  const y = doc.y;
  doc.save();
  doc.dash(5, { space: 3 });
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 4).fillAndStroke('#fff7d6', '#e7c96d');
  doc.undash();
  doc.restore();
  let cy = y + 12;
  setFont(doc, true, 9, COLOR.accent);
  doc.text(title.toUpperCase(), MARGIN + 15, cy, { characterSpacing: 0.7 });
  cy += 15;
  for (const formula of formulas) {
    setFont(doc, true, 11, COLOR.ink);
    const prefix = formula.name ? `${formula.name}: ` : '';
    doc.text(prefix + formula.formula, MARGIN + 15, cy, { width: innerW, lineGap: 3 });
    cy = doc.y + 1;
    if (formula.note) {
      setFont(doc, false, 9.8, COLOR.muted);
      doc.text(formula.note, MARGIN + 15, cy, { width: innerW, lineGap: 3 });
      cy = doc.y + 1;
    }
    cy += 7;
    if (cy > BOTTOM - 20) break;
  }
  doc.y = Math.max(doc.y, y + height) + 10;
}

function drawBulletBox(doc: any, title: string, lines: string[], fill: string, ink: string): void {
  const innerW = CONTENT_W - 34;
  let height = 34;
  for (const line of lines) {
    setFont(doc, false, 10.6, COLOR.body);
    height += doc.heightOfString(line, { width: innerW - 14, lineGap: 3.4 }) + 6;
  }
  ensureSpace(doc, height + 8);

  const y = doc.y;
  doc.save();
  doc.dash(5, { space: 3 });
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 4).fillAndStroke(fill, '#e8cc8a');
  doc.undash();
  doc.restore();
  setFont(doc, true, 9, ink);
  doc.text(title.toUpperCase(), MARGIN + 15, y + 11, { characterSpacing: 0.7 });
  let cy = y + 26;
  for (const line of lines) {
    setFont(doc, true, 10.5, ink);
    doc.text('★', MARGIN + 15, cy, { lineBreak: false });
    setFont(doc, false, 10.6, COLOR.body);
    doc.text(line, MARGIN + 29, cy, { width: innerW - 14, lineGap: 3.4 });
    cy = doc.y + 3;
    if (cy > BOTTOM - 20) break;
  }
  doc.y = Math.max(doc.y, y + height) + 10;
}

function drawTip(doc: any, title: string, text: string): void {
  const innerW = CONTENT_W - 46;
  setFont(doc, false, 10.6, COLOR.body);
  const textH = doc.heightOfString(text, { width: innerW, lineGap: 3.4 });
  const height = 34 + textH + 10;
  ensureSpace(doc, height + 8);
  const y = doc.y;
  doc.save();
  doc.dash(5, { space: 3 });
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 4).fillAndStroke(COLOR.tipSoft, '#b9cdea');
  doc.undash();
  doc.restore();

  handCircle(doc, MARGIN + 19, y + 17, 8, COLOR.tip);
  setFont(doc, true, 10, COLOR.tip);
  doc.text('!', MARGIN + 16, y + 12, { width: 6, align: 'center', lineBreak: false });

  setFont(doc, true, 9, COLOR.tip);
  doc.text(title.toUpperCase(), MARGIN + 34, y + 11, { characterSpacing: 0.7 });
  setFont(doc, false, 10.6, COLOR.body);
  doc.text(text, MARGIN + 34, y + 27, { width: innerW, lineGap: 3.4 });
  doc.y = y + height + 10;
}

function drawTable(doc: any, table: NonNullable<Section['tables']>[number], labels: (typeof LABELS)[PdfLang]): void {
  if (!table?.headers?.length) return;
  const cols = table.headers.length;
  const colW = CONTENT_W / cols;
  const pad = 6;
  const fontSize = 9.4;

  const headerHeight = (() => {
    setFont(doc, true, fontSize, COLOR.ink);
    return Math.max(...table.headers.map((h) => doc.heightOfString(h, { width: colW - pad * 2, lineGap: 2 }))) + pad * 2;
  })();

  const rowHeights = table.rows.map((row) => {
    setFont(doc, false, fontSize, COLOR.body);
    return (
      Math.max(...row.map((cell) => doc.heightOfString(String(cell ?? ''), { width: colW - pad * 2, lineGap: 2.4 }))) +
      pad * 2
    );
  });

  const drawHeader = (): void => {
    const y = doc.y;
    doc.rect(MARGIN, y, CONTENT_W, headerHeight).fill(COLOR.tableHead);
    setFont(doc, true, fontSize, COLOR.ink);
    table.headers.forEach((h, i) => {
      doc.text(h, MARGIN + i * colW + pad, y + pad, { width: colW - pad * 2, lineGap: 2 });
    });
    doc.y = y + headerHeight;
    strokeRow(y, headerHeight);
  };

  const strokeRow = (y: number, height: number): void => {
    doc.lineWidth(0.6).strokeColor('#d8cdb2');
    doc.rect(MARGIN, y, CONTENT_W, height).stroke();
    for (let i = 1; i < cols; i++) {
      doc.moveTo(MARGIN + i * colW, y).lineTo(MARGIN + i * colW, y + height).stroke();
    }
  };

  ensureSpace(doc, headerHeight + 28);
  if (table.title) {
    setFont(doc, true, 9.5, COLOR.muted);
    doc.text(table.title, MARGIN, doc.y, { width: CONTENT_W });
    doc.y += 3;
  }
  drawHeader();

  table.rows.forEach((row, rowIndex) => {
    const height = rowHeights[rowIndex] ?? headerHeight;
    if (doc.y + height > BOTTOM) {
      doc.addPage();
      if (activeHeader) activeHeader();
      drawHeader();
    }
    const y = doc.y;
    if (rowIndex % 2 === 1) doc.rect(MARGIN, y, CONTENT_W, height).fill(COLOR.soft);
    setFont(doc, false, fontSize, COLOR.body);
    row.forEach((cell, i) => {
      doc.text(String(cell ?? ''), MARGIN + i * colW + pad, y + pad, { width: colW - pad * 2, lineGap: 2.4 });
    });
    doc.y = y + height;
    strokeRow(y, height);
  });

  doc.y += 10;
  void labels;
}

function drawMcq(doc: any, mcq: Mcq, number: number, notes: NotesData, labels: (typeof LABELS)[PdfLang]): void {
  const chipText = mcq.difficulty ? labels.difficulty[mcq.difficulty].toUpperCase() : '';
  setFont(doc, true, 8.5, COLOR.muted);
  const chipW = chipText ? doc.widthOfString(chipText) + 12 : 0;
  const qWidth = CONTENT_W - (chipW ? chipW + 12 : 8);
  setFont(doc, true, 11.8, COLOR.ink);
  const qH = doc.heightOfString(`${number}. ${mcq.question}`, { width: qWidth, lineGap: 3 });
  const optionWidth = CONTENT_W - 34;
  setFont(doc, false, 10.8, COLOR.body);
  const optionHeights = mcq.options.map((option) =>
    Math.max(16, doc.heightOfString(option || ' ', { width: optionWidth, lineGap: 3 }))
  );
  const optionH = optionHeights.reduce((sum, height) => sum + height + 5, 10);
  setFont(doc, false, 10.2, COLOR.muted);
  const explH = doc.heightOfString(mcq.explanation, { width: CONTENT_W - 46, lineGap: 3 });
  ensureSpace(doc, qH + optionH + explH + 54);

  const top = doc.y;
  setFont(doc, true, 11.8, COLOR.ink);
  doc.text(`${number}. ${mcq.question}`, MARGIN, top, { width: qWidth, lineGap: 3 });

  if (chipText) {
    setFont(doc, true, 8.5, COLOR.muted);
    const x = A4.width - MARGIN - chipW;
    doc.text(`(${chipText.toLowerCase()})`, x, top + 1, { width: chipW, align: 'right', lineBreak: false });
  }

  doc.y = Math.max(doc.y, top + qH) + 7;
  let cy = doc.y;
  mcq.options.forEach((option, index) => {
    const letter = String.fromCharCode(65 + index);
    const height = optionHeights[index] ?? 16;
    setFont(doc, true, 10.8, COLOR.accent);
    doc.text(letter, MARGIN + 7, cy, { lineBreak: false });
    setFont(doc, false, 10.8, COLOR.body);
    doc.text(option, MARGIN + 26, cy, { width: optionWidth, lineGap: 3 });
    cy += height + 5;
  });
  doc.y = cy + 2;

  // Explanation with a highlighter tick in the margin.
  setFont(doc, false, 10.2, COLOR.muted);
  ensureSpace(doc, explH + 22);
  const ey = doc.y;
  doc.rect(MARGIN + 2, ey, 3, explH + 10).fill(COLOR.highlight);
  setFont(doc, true, 8.6, COLOR.accent);
  doc.text(labels.explanation.toUpperCase(), MARGIN + 16, ey, { characterSpacing: 0.6, lineBreak: false });
  setFont(doc, false, 10.2, COLOR.muted);
  doc.text(mcq.explanation, MARGIN + 16, ey + 12, { width: CONTENT_W - 46, lineGap: 3 });

  const stamp = `▶ ${clock(mcq.timestamp)}`;
  setFont(doc, false, 10, COLOR.accent);
  const stampW = doc.widthOfString(stamp);
  const stampY = doc.y + 7;
  doc.text(stamp, A4.width - MARGIN - stampW, stampY, { lineBreak: false });
  doc.link(A4.width - MARGIN - stampW - 2, stampY - 2, stampW + 4, 13, videoLink(notes.videoId, mcq.timestamp));
  doc.y = stampY + 15;
  wavyRule(doc, MARGIN, A4.width - MARGIN, doc.y, COLOR.rule, 0.7);
  doc.y += 11;
}

function drawAnswerKey(doc: any, mcqs: Mcq[], labels: (typeof LABELS)[PdfLang]): void {
  const cols = 5;
  const cellW = CONTENT_W / cols;
  const cellH = 34;
  const rows = Math.ceil(mcqs.length / cols);
  for (let row = 0; row < rows; row++) {
    ensureSpace(doc, cellH);
    const rowY = doc.y;
    for (let col = 0; col < cols; col++) {
      const index = row * cols + col;
      if (index >= mcqs.length) break;
      const mcq = mcqs[index];
      const x = MARGIN + col * cellW;
      const num = `${index + 1}`;
      const letter = String.fromCharCode(65 + mcq.correctIndex);
      setFont(doc, true, 9.5, COLOR.muted);
      const numW = doc.widthOfString(num);
      setFont(doc, true, 12.5, COLOR.accent);
      const letterW = doc.widthOfString(letter);
      const pairW = numW + 9 + letterW;
      const startX = x + Math.max(10, (cellW - pairW) / 2);
      setFont(doc, true, 9.5, COLOR.muted);
      doc.text(num, startX, rowY + 9, { lineBreak: false });
      setFont(doc, true, 12.5, COLOR.accent);
      doc.text(letter, startX + numW + 9, rowY + 6, { lineBreak: false });
      if (col < cols - 1) {
        doc.save();
        doc.dash(3, { space: 3 });
        doc.moveTo(x + cellW, rowY + 4).lineTo(x + cellW, rowY + 25).lineWidth(0.5).strokeColor(COLOR.border).stroke();
        doc.undash();
        doc.restore();
      }
    }
    doc.y = rowY + cellH;
  }
  doc.y += 6;
  setFont(doc, false, 9.6, COLOR.muted);
  doc.text(labels.keyNote, MARGIN, doc.y, { width: CONTENT_W, lineGap: 3 });
}

/* ------------------------------------------------------------------------- */
/*  Footers                                                                  */
/* ------------------------------------------------------------------------- */

function drawFooters(doc: any, notes: NotesData, labels: (typeof LABELS)[PdfLang]): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    if (i === range.start) continue; // cover has its own footer

    const y = A4.height - MARGIN - 18;
    wavyRule(doc, MARGIN, A4.width - MARGIN, y - 8, COLOR.rule, 0.6);

    setFont(doc, true, 8.6, COLOR.accent);
    doc.text('NoteTube AI', MARGIN, y, { lineBreak: false });
    setFont(doc, false, 8.6, COLOR.muted);
    doc.text(`${labels.page} ${i + 1} / ${range.count}`, MARGIN, y, {
      width: CONTENT_W,
      align: 'center',
      lineBreak: false
    });
    const right = `youtu.be/${notes.videoId}`;
    setFont(doc, false, 8.6, COLOR.muted);
    doc.text(right, MARGIN, y, { width: CONTENT_W, align: 'right', lineBreak: false });
    doc.link(A4.width - MARGIN - doc.widthOfString(right), y - 2, doc.widthOfString(right), 11, `https://youtu.be/${notes.videoId}`);
    doc.y = y;
  }
}
