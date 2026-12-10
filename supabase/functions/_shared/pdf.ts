// @ts-nocheck — pdfkit ships no Deno types; this module keeps the PDF layout in one place.
/**
 * A4 study-notes PDF in a clean, colourful "topper notes" layout.
 *
 * Design language (inspired by popular YouTube-note handouts):
 * - white paper, red title with a blue double underline
 * - QR + timestamp header on every content page, date and page number on the right
 * - dotted chapter index with red timestamp pills
 * - colour-cycled section headings, circled numbers, wavy underlines
 * - red/green arrow bullets, tinted definition/formula/Yaad Rakho boxes
 * - "Eg." MCQs with inline answers, checkbox Quick Revision
 * - clean Mukta print font (Devanagari + Latin) (Devanagari + Latin) so Hindi notes stay readable
 * - no video thumbnail
 * - every timestamp is a clickable `youtu.be/<id>?t=<seconds>` link
 */

import PDFDocument from 'npm:pdfkit@0.21.0';
import qrcode from 'npm:qrcode-generator@1.4.4';
import { FONT_BOLD, FONT_REGULAR } from './fonts.ts';
import type { Mcq, NotesData, Section } from './types.ts';

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 46;
const CONTENT_W = A4.width - MARGIN * 2;
const HEADER_TOP = 24;
const CONTENT_TOP = 86;
const FOOTER_Y = A4.height - 30;
const BOTTOM = A4.height - 58;

const COLOR = {
  paper: '#ffffff',
  ink: '#252a33',
  body: '#343943',
  muted: '#7c8595',
  brand: '#5c6a8d',
  blue: '#3b63c9',
  blueSoft: '#f2f7ff',
  blueBorder: '#9db9ea',
  red: '#cf2f2f',
  redSoft: '#fff5f5',
  redBorder: '#e7a3a3',
  pill: '#c92a2a',
  green: '#1c8a58',
  greenSoft: '#f1fbf5',
  greenBorder: '#9bd3b5',
  purple: '#6d43a6',
  purpleSoft: '#f8f4ff',
  purpleBorder: '#c2abe3',
  yellow: '#fff7d6',
  yellowBorder: '#e5c260',
  watermark: '#eef2f8',
  checkbox: '#6f7a8c',
  ruler: '#e6eaf1'
};

const ACCENTS = [
  { main: COLOR.red, soft: COLOR.redSoft, border: COLOR.redBorder },
  { main: COLOR.blue, soft: COLOR.blueSoft, border: COLOR.blueBorder },
  { main: COLOR.green, soft: COLOR.greenSoft, border: COLOR.greenBorder },
  { main: COLOR.purple, soft: COLOR.purpleSoft, border: COLOR.purpleBorder }
];

const LABELS = {
  hi: {
    eyebrow: 'AI STUDY NOTES',
    inLecture: 'इस लेक्चर में',
    watch: 'लेक्चर देखें',
    chapters: 'चैप्टर',
    mcq: 'MCQ अभ्यास',
    answerKey: 'उत्तर कुंजी',
    quick: 'क्विक रिवीज़न',
    questions: 'वीडियो के प्रश्न',
    definitions: 'परिभाषाएँ',
    formulas: 'फ़ॉर्मूले',
    yaad: 'याद रखो',
    tip: 'एग्ज़ाम टिप',
    verify: 'वीडियो से जाँचें',
    verifyNote: 'हर तथ्य, फ़ॉर्मूला और तारीख़ को वीडियो के संबंधित हिस्से से मिला लें।',
    tagline: 'YouTube लेक्चर · AI स्टडी नोट्स',
    coverage: 'पूरे वीडियो के मुख्य कॉन्सेप्ट',
    scan: 'स्कैन करें',
    date: 'Date',
    page: 'Page',
    eg: 'उदा.',
    answer: 'उत्तर',
    solution: 'हल',
    keyNote: 'हर अक्षर उस प्रश्न के विकल्पों के क्रम से मिलता है।',
    footer: 'YouTube Notes',
    howTo: 'इन नोट्स का इस्तेमाल कैसे करें',
    howTo1: 'टाइमस्टैम्प पर टैप करके वीडियो का वह हिस्सा खोलें।',
    howTo2: 'उत्तर देखने से पहले MCQ खुद हल करें।',
    howTo3: 'आखिरी पेज की क्विक रिवीज़न चेकलिस्ट से रिवीज़न करें।',
    inside: 'इस PDF में',
    timestamps: 'क्लिक करने योग्य टाइमस्टैम्प',
    nextSteps: 'अगले कदम',
    next1: 'जिन प्रश्नों के टाइमस्टैम्प छूटे, वे हिस्से दोबारा देखें।',
    next2: 'हर चैप्टर को बिना नोट्स के एक मिनट में समझाएँ।',
    next3: '24 घंटे बाद MCQs दोबारा हल करें।',
    difficulty: { easy: 'आसान', medium: 'मध्यम', hard: 'कठिन' }
  },
  en: {
    eyebrow: 'AI STUDY NOTES',
    inLecture: 'In this lecture',
    watch: 'Watch the lecture',
    chapters: 'Chapters',
    mcq: 'MCQ Practice',
    answerKey: 'Answer Key',
    quick: 'Quick Revision',
    questions: 'Video Questions',
    definitions: 'Definitions',
    formulas: 'Formulas',
    yaad: 'Yaad Rakho',
    tip: 'Exam Tip',
    verify: 'Verify with video',
    verifyNote: 'Cross-check every fact, formula and date against the linked part of the video.',
    tagline: 'YouTube lecture · AI study notes',
    coverage: 'Key concepts from the full video',
    scan: 'Scan to watch',
    date: 'Date',
    page: 'Page',
    eg: 'Eg.',
    answer: 'Answer',
    solution: 'Solution',
    keyNote: 'Each letter matches the option order printed with that question.',
    footer: 'YouTube Notes',
    howTo: 'How to use these notes',
    howTo1: 'Tap any timestamp to jump to that part of the video.',
    howTo2: 'Attempt the MCQs before checking the answer key.',
    howTo3: 'Use the Quick Revision checklist on the last page.',
    inside: 'Inside this PDF',
    timestamps: 'Clickable timestamps',
    nextSteps: 'Next steps',
    next1: 'Re-watch the timestamps for the questions you missed.',
    next2: 'Explain each chapter aloud in one minute without notes.',
    next3: 'Retake the MCQs after 24 hours.',
    difficulty: { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
  },
  hinglish: {
    eyebrow: 'AI STUDY NOTES',
    inLecture: 'In this lecture',
    watch: 'Watch the lecture',
    chapters: 'Chapters',
    mcq: 'MCQ Practice',
    answerKey: 'Answer Key',
    quick: 'Quick Revision',
    questions: 'Video ke Questions',
    definitions: 'Definitions',
    formulas: 'Formulas',
    yaad: 'Yaad Rakho',
    tip: 'Exam Tip',
    verify: 'Verify with video',
    verifyNote: 'Har fact, formula aur date ko video ke linked part se cross-check karein.',
    tagline: 'YouTube lecture · AI study notes',
    coverage: 'Key concepts from the full video',
    scan: 'Scan to watch',
    date: 'Date',
    page: 'Page',
    eg: 'Eg.',
    answer: 'Answer',
    solution: 'Solution',
    keyNote: 'Har letter us question ke option order se match karta hai.',
    footer: 'YouTube Notes',
    howTo: 'How to use these notes',
    howTo1: 'Timestamp par tap karke video ka woh part kholo.',
    howTo2: 'Answer key dekhne se pehle MCQs khud solve karo.',
    howTo3: 'Last page ki Quick Revision checklist se revise karo.',
    inside: 'Inside this PDF',
    timestamps: 'Clickable timestamps',
    nextSteps: 'Next steps',
    next1: 'Jin questions ke timestamps chhoot gaye, unhe dobara dekho.',
    next2: 'Har chapter ko bina notes ke ek minute mein explain karo.',
    next3: '24 hours baad MCQs dobara solve karo.',
    difficulty: { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
  }
} as const;

export type PdfLang = keyof typeof LABELS;

export interface PdfInput {
  notes: NotesData;
  generatedAt?: Date;
}

type Labels = (typeof LABELS)[PdfLang];
type Accent = (typeof ACCENTS)[number];

interface PdfState {
  page: number;
  headerTime: number;
  notes: NotesData;
  labels: Labels;
  generatedAt: Date;
}

/* ------------------------------------------------------------------------- */
/*  Small helpers                                                            */
/* ------------------------------------------------------------------------- */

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

function shortDate(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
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

function accentFor(index: number): Accent {
  return ACCENTS[Math.abs(index) % ACCENTS.length];
}

function cleanTitle(title: string, max = 80): string {
  const trimmed = (title || '').trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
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
      questions: section.questions?.map((item) => ({ question: clean(item.question), answer: clean(item.answer) })),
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

/* ------------------------------------------------------------------------- */
/*  Entry point                                                              */
/* ------------------------------------------------------------------------- */

export async function renderNotesPdf(input: PdfInput): Promise<Uint8Array> {
  const labels = LABELS[langOf(input.notes)];
  const generatedAt = input.generatedAt ?? new Date();

  const doc = new PDFDocument({
    size: 'A4',
    // Top/bottom margins are handled manually: header and footer live outside
    // the text block, and PDFKit must not auto-add a page for footer text.
    margins: { top: 0, bottom: 0, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: {
      Title: `${input.notes.title} — NoteTube AI`,
      Author: 'NoteTube AI',
      Subject: `${input.notes.language.toUpperCase()} · ${input.notes.style} study notes`,
      Creator: 'NoteTube AI',
      Keywords: `YouTube notes, timestamps, MCQ, ${input.notes.videoId}`
    }
  });

  doc.registerFont('Notes', decodeBase64(FONT_REGULAR));
  doc.registerFont('NotesBold', decodeBase64(FONT_BOLD));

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

  // Page 1 exists from the constructor. Draw its chrome before content.
  const state: PdfState = {
    page: 1,
    headerTime: 0,
    notes: input.notes,
    labels,
    generatedAt
  };

  doc.on('pageAdded', () => {
    state.page += 1;
    drawChrome(doc, state, true);
    doc.x = MARGIN;
    doc.y = CONTENT_TOP;
  });

  // The font used by the sanitizer must be selected before coverage checks.
  doc.font('Notes');
  const coverageFont = doc._font?.font;
  const notes = coverageFont ? sanitizeNotes(input.notes, makeSanitizer(coverageFont)) : input.notes;
  state.notes = notes;

  drawChrome(doc, state, false);
  doc.x = MARGIN;
  doc.y = 104;

  drawCover(doc, state);
  drawContent(doc, state);
  drawFooters(doc, state);

  doc.end();
  return done;
}

/* ------------------------------------------------------------------------- */
/*  Page chrome: watermark, header, footer                                   */
/* ------------------------------------------------------------------------- */

function setFont(doc: any, bold = false, size = 10.4, color = COLOR.body): void {
  doc.font(bold ? 'NotesBold' : 'Notes').fontSize(size).fillColor(color);
}

function newPage(doc: any, state: PdfState, time: number): void {
  state.headerTime = Math.max(0, Math.floor(time || 0));
  doc.addPage();
  doc.x = MARGIN;
  doc.y = CONTENT_TOP;
}

function ensureSpace(doc: any, state: PdfState, height: number, time?: number): void {
  if (doc.y + height <= BOTTOM) return;
  newPage(doc, state, time ?? state.headerTime);
}

function drawChrome(doc: any, state: PdfState, showQr: boolean): void {
  drawWatermark(doc);
  drawHeader(doc, state, showQr);
}

function drawWatermark(doc: any): void {
  doc.save();
  doc.translate(A4.width / 2, A4.height / 2);
  doc.rotate(-29);
  doc.opacity(0.9);
  setFont(doc, true, 62, COLOR.watermark);
  doc.text('NOTETUBE AI', -220, -40, { width: 440, align: 'center', lineBreak: false });
  doc.restore();
}

function drawHeader(doc: any, state: PdfState, showQr: boolean): void {
  const top = HEADER_TOP;

  setFont(doc, true, 9.4, COLOR.brand);
  doc.text('NOTETUBE AI', MARGIN, top + 2, { characterSpacing: 1.15, lineBreak: false });
  doc.lineWidth(1).strokeColor(COLOR.blue);
  doc.moveTo(MARGIN, top + 15).lineTo(MARGIN + 57, top + 15).stroke();

  if (showQr) {
    const size = 38;
    const qx = A4.width / 2 - size / 2;
    drawQr(doc, videoLink(state.notes.videoId, state.headerTime), qx, top - 3, size);
    doc.link(qx - 2, top - 5, size + 4, size + 4, videoLink(state.notes.videoId, state.headerTime));

    const pillX = qx + size + 9;
    drawPill(doc, `▶ ${clock(state.headerTime)}`, pillX, top + 2, 52, 13, COLOR.pill, '#ffffff', 7.6);
    doc.link(pillX - 2, top, 56, 17, videoLink(state.notes.videoId, state.headerTime));
    setFont(doc, false, 7.1, COLOR.muted);
    doc.text(state.labels.scan, pillX, top + 18, { lineBreak: false });
  }

  const rightX = A4.width - MARGIN - 84;
  setFont(doc, false, 8.3, COLOR.brand);
  doc.text(`${state.labels.date} ${shortDate(state.generatedAt)}`, rightX, top, {
    width: 84,
    align: 'right',
    lineBreak: false
  });
  doc.lineWidth(0.9).strokeColor(COLOR.blue);
  doc.moveTo(rightX, top + 12).lineTo(A4.width - MARGIN, top + 12).stroke();

  setFont(doc, false, 8.3, COLOR.brand);
  doc.text(`${state.labels.page} ${state.page}`, rightX, top + 17, {
    width: 84,
    align: 'right',
    lineBreak: false
  });
  doc.moveTo(rightX + 44, top + 29).lineTo(A4.width - MARGIN, top + 29).stroke();
}

function drawFooters(doc: any, state: PdfState): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const pageNo = i + 1;

    doc.lineWidth(0.7).strokeColor(COLOR.ruler);
    doc.moveTo(MARGIN, FOOTER_Y - 9).lineTo(A4.width - MARGIN, FOOTER_Y - 9).stroke();

    setFont(doc, false, 8.1, COLOR.muted);
    doc.text(`notetube.ai  ·  ${state.labels.footer}`, MARGIN, FOOTER_Y, { lineBreak: false });

    const cx = A4.width - MARGIN - 8;
    doc.save();
    doc.circle(cx, FOOTER_Y + 4, 8).lineWidth(0.9).strokeColor(COLOR.red).stroke();
    doc.restore();
    setFont(doc, true, 8.4, COLOR.red);
    doc.text(String(pageNo), cx - 8, FOOTER_Y + 0.4, { width: 16, align: 'center', lineBreak: false });
  }
}

/* ------------------------------------------------------------------------- */
/*  Drawing primitives                                                       */
/* ------------------------------------------------------------------------- */

function wavyRule(doc: any, x1: number, x2: number, y: number, color: string, width = 1): void {
  if (x2 <= x1) return;
  doc.save();
  doc.lineWidth(width).strokeColor(color);
  const step = 4;
  doc.moveTo(x1, y);
  let up = true;
  for (let x = x1 + step; x <= x2; x += step) {
    doc.lineTo(x, y + (up ? -1.15 : 1.15));
    up = !up;
  }
  doc.stroke();
  doc.restore();
}

function dottedLine(doc: any, x1: number, x2: number, y: number, color = '#a8b0bf'): void {
  if (x2 <= x1) return;
  doc.save();
  doc.fillColor(color);
  for (let x = x1; x < x2; x += 5) doc.circle(x, y, 0.55).fill();
  doc.restore();
}

function drawPill(
  doc: any,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  color: string,
  size: number
): void {
  doc.save();
  doc.roundedRect(x, y, width, height, height / 2).fill(fill);
  doc.restore();
  setFont(doc, true, size, color);
  doc.text(text, x, y + (height - size * 1.35) / 2 + 0.4, { width, align: 'center', lineBreak: false });
}

function drawQr(doc: any, text: string, x: number, y: number, size: number): void {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 2;
  const cell = size / (count + quiet * 2);

  doc.save();
  doc.rect(x, y, size, size).fill('#ffffff');
  doc.fillColor('#111318');
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        doc.rect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell + 0.05, cell + 0.05).fill();
      }
    }
  }
  doc.restore();
}

function drawCircleNumber(doc: any, x: number, y: number, number: number | string, accent: Accent): void {
  doc.save();
  doc.circle(x, y, 8.4).lineWidth(1.05).strokeColor(accent.main).stroke();
  doc.restore();
  setFont(doc, true, 9.4, accent.main);
  doc.text(String(number), x - 8, y - 4.3, { width: 16, align: 'center', lineBreak: false });
}

/** A soft circular tick used as the bullet marker for note lines. */
function drawTickChip(doc: any, x: number, y: number, accent: Accent, size = 9.2): void {
  const r = size / 2;
  doc.save();
  doc.circle(x + r, y + r, r).lineWidth(0.65).fillAndStroke(accent.soft, accent.border);
  doc.lineWidth(1.15).strokeColor(accent.main);
  doc.moveTo(x + r - 2.3, y + r + 0.1);
  doc.lineTo(x + r - 0.6, y + r + 1.9);
  doc.lineTo(x + r + 2.6, y + r - 1.9);
  doc.stroke();
  doc.restore();
}

/** Small rounded label such as Q1 used by the MCQ section. */
function drawQBadge(doc: any, x: number, y: number, label: string, accent: Accent, width = 24): void {
  doc.save();
  doc.roundedRect(x, y, width, 14, 3.4).lineWidth(0.7).fillAndStroke(accent.soft, accent.border);
  doc.restore();
  setFont(doc, true, 7.8, accent.main);
  doc.text(label, x, y + 3.2, { width, align: 'center', lineBreak: false });
}

function drawStar(doc: any, x: number, y: number, color = COLOR.red, size = 7): void {
  // A small hand-drawn five-point star, drawn as a path so we never depend on a glyph.
  const points: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? size : size * 0.44;
    points.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]);
  }
  doc.save();
  doc.fillColor(color);
  doc.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) doc.lineTo(points[i][0], points[i][1]);
  doc.closePath().fill();
  doc.restore();
}

function drawLightning(doc: any, x: number, y: number, color = COLOR.red): void {
  doc.save();
  doc.fillColor(color);
  doc.moveTo(x + 4, y);
  doc.lineTo(x - 3, y + 9);
  doc.lineTo(x + 1.4, y + 9);
  doc.lineTo(x - 1, y + 16);
  doc.lineTo(x + 7, y + 5.5);
  doc.lineTo(x + 2.8, y + 5.5);
  doc.closePath().fill();
  doc.restore();
}

function drawRoundBox(doc: any, x: number, y: number, w: number, h: number, fill: string, border: string, radius = 5): void {
  doc.save();
  doc.roundedRect(x, y, w, h, radius).lineWidth(1.05).fillAndStroke(fill, border);
  doc.restore();
}

/* ------------------------------------------------------------------------- */
/*  Cover                                                                    */
/* ------------------------------------------------------------------------- */

function drawCover(doc: any, state: PdfState): void {
  const { notes, labels } = state;

  // Small blue eyebrow gives the cover a designed, editorial feel.
  setFont(doc, true, 7.4, COLOR.blue);
  doc.text(labels.eyebrow, MARGIN, doc.y + 2, {
    width: CONTENT_W,
    align: 'center',
    characterSpacing: 2.4,
    lineBreak: false
  });
  doc.y += 20;

  // Title.
  setFont(doc, true, 23, COLOR.red);
  const titleWidth = CONTENT_W - 26;
  const titleHeight = doc.heightOfString(notes.title, { width: titleWidth, lineGap: 2, align: 'center' });
  doc.text(notes.title, MARGIN + 13, doc.y, { width: titleWidth, align: 'center', lineGap: 2 });
  const titleBottom = doc.y;

  // Blue double underline.
  const lineX1 = MARGIN + 30;
  const lineX2 = A4.width - MARGIN - 30;
  doc.lineWidth(1.8).strokeColor(COLOR.blue);
  doc.moveTo(lineX1, titleBottom + 5).lineTo(lineX2, titleBottom + 5).stroke();
  doc.lineWidth(0.65);
  doc.moveTo(lineX1, titleBottom + 9).lineTo(lineX2, titleBottom + 9).stroke();
  doc.y = titleBottom + 18;

  // Subtitle.
  const duration = notes.durationSec ? clock(notes.durationSec) : '';
  const subtitle = [notes.channel, duration, labels.tagline].filter(Boolean).join('  ·  ');
  setFont(doc, false, 9.4, COLOR.muted);
  doc.text(subtitle, MARGIN, doc.y, { width: CONTENT_W, align: 'center', lineGap: 3 });
  doc.y += 13;

  // "In this lecture" heading.
  const headingY = doc.y;
  doc.save();
  doc.circle(MARGIN + 9, headingY + 5.5, 7.6).lineWidth(1).strokeColor(COLOR.red).stroke();
  doc.restore();
  setFont(doc, true, 8.6, COLOR.red);
  doc.text('i', MARGIN + 5.5, headingY + 1.8, { width: 7, align: 'center', lineBreak: false });

  setFont(doc, true, 12.2, COLOR.red);
  doc.text(labels.inLecture, MARGIN + 23, headingY, { lineBreak: false });
  const lectureW = doc.widthOfString(labels.inLecture);
  wavyRule(doc, MARGIN + 23, MARGIN + 23 + lectureW + 18, headingY + 18, COLOR.red, 1);
  doc.y = headingY + 27;

  // Red "in this lecture" box with QR, stats and watch pill.
  const boxY = doc.y;
  const boxH = 64;
  drawRoundBox(doc, MARGIN, boxY, CONTENT_W, boxH, COLOR.redSoft, COLOR.redBorder, 5);

  const qrSize = 40;
  drawQr(doc, videoLink(notes.videoId, 0), MARGIN + 8, boxY + 9, qrSize);
  doc.link(MARGIN + 6, boxY + 7, qrSize + 4, qrSize + 4, videoLink(notes.videoId, 0));

  const textX = MARGIN + 58;
  setFont(doc, true, 9.6, COLOR.ink);
  doc.text(`${notes.sections.length} ${labels.chapters}  ·  ${notes.mcqs.length} MCQs`, textX, boxY + 8, {
    width: CONTENT_W - 68,
    lineBreak: false
  });
  setFont(doc, false, 8.6, COLOR.muted);
  doc.text(labels.coverage, textX, boxY + 23, { width: CONTENT_W - 68, lineBreak: false });
  drawPill(doc, `▶ ${labels.watch} - 0:00`, textX, boxY + 39, 168, 14, COLOR.pill, '#ffffff', 7.2);
  doc.link(textX - 2, boxY + 37, 172, 18, videoLink(notes.videoId, 0));
  doc.y = boxY + boxH + 12;

  // Overview.
  setFont(doc, false, 10.2, COLOR.body);
  const overviewH = doc.heightOfString(notes.overview, { width: CONTENT_W, lineGap: 4 });
  ensureSpace(doc, state, overviewH + 8, 0);
  doc.text(notes.overview, MARGIN, doc.y, { width: CONTENT_W, lineGap: 4 });
  doc.y += 13;

  // Chapter index with dotted leaders and timestamp pills.
  const pillW = 56;
  notes.sections.forEach((section, index) => {
    ensureSpace(doc, state, 18, 0);
    const y = doc.y;
    const accent = accentFor(index);

    setFont(doc, true, 9.6, accent.main);
    doc.text(`${index + 1}.`, MARGIN + 2, y, { width: 18, lineBreak: false });

    const titleX = MARGIN + 24;
    const pillX = A4.width - MARGIN - pillW;
    const maxTitleW = pillX - titleX - 16;
    setFont(doc, true, 9.5, COLOR.ink);
    const fullTitleW = doc.widthOfString(section.heading);
    const shownW = Math.min(fullTitleW, maxTitleW);
    doc.text(section.heading, titleX, y, { width: maxTitleW, lineBreak: false, ellipsis: true });

    dottedLine(doc, titleX + shownW + 6, pillX - 7, y + 7.6);
    drawPill(doc, `▶ ${clock(section.startTime)}`, pillX, y - 1.5, pillW, 13, COLOR.pill, '#ffffff', 7.4);
    doc.link(pillX - 2, y - 3.5, pillW + 4, 17, videoLink(notes.videoId, section.startTime));

    doc.y = y + 17;
  });

  // "How to use these notes" — fills the cover and teaches the timestamp click.
  const steps = [labels.howTo1, labels.howTo2, labels.howTo3];
  const stepH = 15;
  const howH = 22 + steps.length * stepH + 8;
  if (doc.y + howH + 8 <= BOTTOM) {
    doc.y += 10;
    const y = doc.y;
    drawRoundBox(doc, MARGIN, y, CONTENT_W, howH, COLOR.blueSoft, COLOR.blueBorder, 5);
    setFont(doc, true, 9.2, COLOR.blue);
    doc.text(labels.howTo.toUpperCase(), MARGIN + 13, y + 7, { characterSpacing: 0.7, lineBreak: false });

    let cy = y + 23;
    steps.forEach((step, index) => {
      drawCircleNumber(doc, MARGIN + 20, cy + 5, index + 1, ACCENTS[1]);
      setFont(doc, false, 9.4, COLOR.body);
      doc.text(step, MARGIN + 38, cy, { width: CONTENT_W - 52, lineGap: 2.6, lineBreak: false, ellipsis: true });
      cy += stepH;
    });
    doc.y = y + howH + 8;
  }

  // "Inside this PDF" — 2x2 coloured tiles fill the cover with real value.
  const tiles = [
    { text: `${notes.sections.length} ${labels.chapters}`, accent: ACCENTS[0] },
    { text: `${notes.mcqs.length} MCQs + ${labels.answerKey}`, accent: ACCENTS[1] },
    { text: labels.timestamps, accent: ACCENTS[2] },
    { text: labels.quick, accent: ACCENTS[3] }
  ];
  const tileW = (CONTENT_W - 8) / 2;
  const tileH = 30;
  const gridH = 24 + tileH * 2 + 8;
  if (doc.y + gridH <= BOTTOM) {
    doc.y += 8;
    const gy = doc.y;
    setFont(doc, true, 9.2, COLOR.muted);
    doc.text(labels.inside.toUpperCase(), MARGIN, gy, { characterSpacing: 0.8, lineBreak: false });
    let ty = gy + 19;
    tiles.forEach((tile, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const tx = MARGIN + col * (tileW + 8);
      const yy = ty + row * (tileH + 6);
      drawRoundBox(doc, tx, yy, tileW, tileH, tile.accent.soft, tile.accent.border, 4);
      doc.save();
      doc.roundedRect(tx, yy, 3.2, tileH, 1.6).fill(tile.accent.main);
      doc.restore();
      setFont(doc, true, 9.2, tile.accent.main);
      doc.text(tile.text, tx + 12, yy + 9, { width: tileW - 20, lineBreak: false, ellipsis: true });
    });
    doc.y = ty + tileH * 2 + 6 + 8;
  }

}

/* ------------------------------------------------------------------------- */
/*  Content pages                                                            */
/* ------------------------------------------------------------------------- */

function drawContent(doc: any, state: PdfState): void {
  const { notes, labels } = state;
  if (!notes.sections.length) return;

  newPage(doc, state, notes.sections[0].startTime);

  notes.sections.forEach((section, index) => {
    drawSection(doc, state, section, index + 1);
  });

  drawMcqs(doc, state);
  // Keep the Quick Revision checklist and the verify box together on the last
  // page instead of leaving the verify box stranded on a page of its own.
  ensureSpace(doc, state, 560, notes.sections[notes.sections.length - 1]?.startTime ?? 0);
  drawQuickRevision(doc, state);
  drawNextSteps(doc, state);
  drawVerifyBox(doc, state, notes);
}

function drawSection(doc: any, state: PdfState, section: Section, number: number): void {
  const { notes, labels } = state;
  const accent = accentFor(number - 1);

  ensureSpace(doc, state, 64, section.startTime);
  doc.y += 4;
  const top = doc.y;

  drawCircleNumber(doc, MARGIN + 9, top + 6, number, accent);

  const pillW = 54;
  const pillX = A4.width - MARGIN - pillW;
  const headingX = MARGIN + 24;
  const headingW = pillX - headingX - 12;
  setFont(doc, true, 14.2, accent.main);
  const headingH = doc.heightOfString(section.heading, { width: headingW, lineGap: 2 });
  doc.text(section.heading, headingX, top, { width: headingW, lineGap: 2 });
  const headingBottom = top + Math.max(headingH, 14);
  wavyRule(doc, headingX, headingX + headingW, headingBottom + 6, accent.main, 0.95);

  drawPill(doc, `▶ ${clock(section.startTime)}`, pillX, top - 1, pillW, 13, COLOR.pill, '#ffffff', 7.4);
  doc.link(pillX - 2, top - 3, pillW + 4, 17, videoLink(notes.videoId, section.startTime));

  doc.y = headingBottom + 15;

  // Tick bullets: a soft round check before every key point.
  section.points.forEach((point, index) => {
    setFont(doc, false, 10.4, COLOR.body);
    const height = doc.heightOfString(point, { width: CONTENT_W - 20, lineGap: 3.4 });
    ensureSpace(doc, state, height + 8, section.startTime);
    const y = doc.y;
    const pointAccent = ACCENTS[index % 2 === 0 ? 0 : 2];

    drawTickChip(doc, MARGIN + 1, y - 0.4, pointAccent);
    setFont(doc, false, 10.4, COLOR.body);
    doc.text(point, MARGIN + 20, y, { width: CONTENT_W - 20, lineGap: 3.4 });
    doc.y = Math.max(doc.y, y + height) + 4;
  });

  if (section.questions?.length) {
    doc.y += 4;
    drawVideoQuestions(doc, state, section.questions, section.startTime);
  }

  if (section.definitions?.length) {
    doc.y += 3;
    drawDefinitions(doc, state, section.definitions, accent, section.startTime);
  }

  if (section.formulas?.length) {
    doc.y += 3;
    drawFormulas(doc, state, section.formulas, section.startTime);
  }

  if (section.yaadRakho?.length) {
    doc.y += 3;
    drawYaadBox(doc, state, section.yaadRakho, section.startTime);
  }

  if (section.examTip) {
    doc.y += 2;
    drawExamTip(doc, state, section.examTip, section.startTime);
  }

  for (const table of section.tables ?? []) {
    doc.y += 3;
    drawTable(doc, state, table, accent, section.startTime);
  }

  // A light divider between chapters.
  if (number < notes.sections.length) {
    doc.y += 7;
    dottedLine(doc, MARGIN, A4.width - MARGIN, doc.y, '#dfe4ec');
    doc.y += 9;
  }
}

/* ------------------------------------------------------------------------- */
/*  Definition / formula / Yaad Rakho / Exam Tip boxes                       */
/* ------------------------------------------------------------------------- */

/** Q&A blocks used when the video itself asks and answers questions. */
function drawVideoQuestions(
  doc: any,
  state: PdfState,
  questions: NonNullable<Section['questions']>,
  time: number
): void {
  const { labels } = state;
  const textX = MARGIN + 31;
  const textW = CONTENT_W - 44;

  ensureSpace(doc, state, 104, time);
  const labelY = doc.y;
  setFont(doc, true, 8, COLOR.purple);
  doc.text(labels.questions.toUpperCase(), MARGIN + 1, labelY, {
    characterSpacing: state.notes.language === 'hi' ? 0.2 : 0.8,
    lineBreak: false
  });
  doc.y = labelY + 18;

  for (const item of questions) {
    setFont(doc, true, 10.1, COLOR.ink);
    const questionH = doc.heightOfString(item.question, { width: textW, lineGap: 3 });
    setFont(doc, false, 9.8, COLOR.body);
    const answerH = doc.heightOfString(item.answer, { width: textW, lineGap: 3.2 });
    const cardH = 9 + questionH + 7 + answerH + 9;

    ensureSpace(doc, state, cardH + 6, time);
    const y = doc.y;
    drawRoundBox(doc, MARGIN, y, CONTENT_W, cardH, COLOR.purpleSoft, COLOR.purpleBorder, 5);
    doc.save();
    doc.roundedRect(MARGIN, y, 3.2, cardH, 1.6).fill(COLOR.purple);
    doc.restore();

    drawCircleNumber(doc, MARGIN + 17, y + 13.5, 'Q', ACCENTS[3]);
    setFont(doc, true, 10.1, COLOR.ink);
    doc.text(item.question, textX, y + 8, { width: textW, lineGap: 3 });

    const answerY = y + 8 + questionH + 6;
    drawCircleNumber(doc, MARGIN + 17, answerY + 4.7, 'A', ACCENTS[2]);
    setFont(doc, false, 9.8, COLOR.body);
    doc.text(item.answer, textX, answerY, { width: textW, lineGap: 3.2 });

    doc.y = y + cardH + 6;
  }
}

function drawDefinitions(
  doc: any,
  state: PdfState,
  definitions: NonNullable<Section['definitions']>,
  accent: Accent,
  time: number
): void {
  const { labels } = state;
  const innerX = MARGIN + 12;
  const innerW = CONTENT_W - 24;

  const items = definitions.map((def) => {
    setFont(doc, true, 10, accent.main);
    const termW = doc.widthOfString(def.term);
    const sameLine = termW < innerW * 0.48;
    const meaningW = sameLine ? innerW - termW - 16 : innerW - 14;
    setFont(doc, false, 9.9, COLOR.body);
    const meaningH = doc.heightOfString(def.meaning, { width: Math.max(80, meaningW), lineGap: 3.2 });
    return { def, termW, sameLine, meaningH };
  });

  let height = 10;
  for (const item of items) height += (item.sameLine ? Math.max(13, item.meaningH) : 13 + item.meaningH) + 6;
  height += 3;

  ensureSpace(doc, state, height + 6, time);
  const y = doc.y;
  drawRoundBox(doc, MARGIN, y, CONTENT_W, height, accent.soft, accent.border, 5);

  setFont(doc, true, 7.4, accent.main);
  doc.text(labels.definitions.toUpperCase(), innerX, y + 5, { characterSpacing: 0.8, lineBreak: false });

  let cy = y + 15;
  for (const item of items) {
    setFont(doc, true, 10, accent.main);
    doc.text(item.def.term, innerX, cy, { lineBreak: false });

    if (item.sameLine) {
      setFont(doc, true, 9.8, accent.main);
      doc.text('→', innerX + item.termW + 4, cy, { lineBreak: false });
      setFont(doc, false, 9.9, COLOR.body);
      doc.text(item.def.meaning, innerX + item.termW + 16, cy, {
        width: Math.max(80, innerW - item.termW - 16),
        lineGap: 3.2
      });
      cy += Math.max(13, item.meaningH) + 6;
    } else {
      setFont(doc, true, 9.8, accent.main);
      doc.text('→', innerX, cy + 12, { lineBreak: false });
      setFont(doc, false, 9.9, COLOR.body);
      doc.text(item.def.meaning, innerX + 13, cy + 12, { width: innerW - 13, lineGap: 3.2 });
      cy += 13 + item.meaningH + 6;
    }
  }

  doc.y = y + height + 7;
}

function drawFormulas(doc: any, state: PdfState, formulas: NonNullable<Section['formulas']>, time: number): void {
  const { labels } = state;
  const innerX = MARGIN + 12;
  const innerW = CONTENT_W - 24;

  const items = formulas.map((formula) => {
    setFont(doc, true, 10.2, COLOR.ink);
    const formulaH = doc.heightOfString(formula.formula, { width: innerW, lineGap: 2.6 });
    setFont(doc, false, 9.1, COLOR.muted);
    const noteH = formula.note ? doc.heightOfString(formula.note, { width: innerW, lineGap: 2.8 }) : 0;
    const nameH = formula.name ? 12 : 0;
    return { formula, formulaH, noteH, nameH };
  });

  let height = 21;
  for (const item of items) height += item.nameH + item.formulaH + item.noteH + 7;
  height += 2;

  ensureSpace(doc, state, height + 6, time);
  const y = doc.y;
  drawRoundBox(doc, MARGIN, y, CONTENT_W, height, COLOR.yellow, COLOR.yellowBorder, 5);

  setFont(doc, true, 7.4, '#9a6a05');
  doc.text(labels.formulas.toUpperCase(), innerX, y + 5, { characterSpacing: 0.8, lineBreak: false });

  let cy = y + 16;
  for (const item of items) {
    if (item.formula.name) {
      setFont(doc, true, 8.2, '#9a6a05');
      doc.text(item.formula.name.toUpperCase(), innerX, cy, { characterSpacing: 0.5, lineBreak: false });
      cy += item.nameH;
    }
    setFont(doc, true, 10.2, COLOR.ink);
    doc.text(item.formula.formula, innerX, cy, { width: innerW, lineGap: 2.6 });
    cy = doc.y + 1;
    if (item.formula.note) {
      setFont(doc, false, 9.1, COLOR.muted);
      doc.text(item.formula.note, innerX, cy, { width: innerW, lineGap: 2.8 });
      cy = doc.y + 1;
    }
    cy += 6;
  }

  doc.y = y + height + 7;
}

function drawYaadBox(doc: any, state: PdfState, lines: string[], time: number): void {
  const { labels } = state;
  const innerX = MARGIN + 12;
  const innerW = CONTENT_W - 28;

  let height = 23;
  for (const line of lines) {
    setFont(doc, false, 9.8, COLOR.body);
    height += doc.heightOfString(line, { width: innerW - 12, lineGap: 3.2 }) + 5;
  }

  ensureSpace(doc, state, height + 6, time);
  const y = doc.y;
  drawRoundBox(doc, MARGIN, y, CONTENT_W, height, COLOR.greenSoft, COLOR.greenBorder, 5);

  setFont(doc, true, 7.6, COLOR.green);
  doc.text(`★ ${labels.yaad.toUpperCase()}`, innerX, y + 5, { characterSpacing: 0.6, lineBreak: false });

  let cy = y + 17;
  for (const line of lines) {
    drawTickChip(doc, innerX, cy - 0.2, ACCENTS[2], 8.4);
    setFont(doc, false, 9.8, COLOR.body);
    doc.text(line, innerX + 13, cy, { width: innerW - 11, lineGap: 3.2 });
    cy = doc.y + 4;
  }

  doc.y = y + height + 7;
}

function drawExamTip(doc: any, state: PdfState, text: string, time: number): void {
  const { labels } = state;
  const textX = MARGIN + 17;
  const textW = CONTENT_W - 17;

  setFont(doc, false, 10, COLOR.body);
  const textH = doc.heightOfString(text, { width: textW, lineGap: 3.4 });
  ensureSpace(doc, state, textH + 20, time);

  const y = doc.y;
  drawStar(doc, MARGIN + 5, y + 6, COLOR.red, 6.4);
  setFont(doc, true, 9.2, COLOR.red);
  doc.text(labels.tip, MARGIN + 14, y, { lineBreak: false });
  const labelW = doc.widthOfString(labels.tip);
  setFont(doc, false, 10, COLOR.body);
  doc.text(text, Math.max(textX, MARGIN + 14 + labelW + 7), y, {
    width: CONTENT_W - 14 - labelW - 7,
    lineGap: 3.4
  });
  doc.y = Math.max(doc.y, y + textH) + 9;
}

/* ------------------------------------------------------------------------- */
/*  Tables                                                                   */
/* ------------------------------------------------------------------------- */

function drawTable(
  doc: any,
  state: PdfState,
  table: NonNullable<Section['tables']>[number],
  accent: Accent,
  time: number
): void {
  if (!table?.headers?.length) return;
  const cols = table.headers.length;
  const colW = CONTENT_W / cols;
  const pad = 5;
  const fontSize = 8.8;

  const headerHeight = (() => {
    setFont(doc, true, fontSize, COLOR.ink);
    return Math.max(...table.headers.map((h) => doc.heightOfString(h, { width: colW - pad * 2, lineGap: 2 }))) + pad * 2;
  })();

  const rowHeights = table.rows.map((row) => {
    setFont(doc, false, fontSize, COLOR.body);
    return (
      Math.max(...row.map((cell) => doc.heightOfString(String(cell ?? ''), { width: colW - pad * 2, lineGap: 2.2 }))) +
      pad * 2
    );
  });

  const drawHeader = (): void => {
    const y = doc.y;
    doc.save();
    doc.rect(MARGIN, y, CONTENT_W, headerHeight).fill(accent.soft);
    doc.restore();
    setFont(doc, true, fontSize, accent.main);
    table.headers.forEach((header, index) => {
      doc.text(header, MARGIN + index * colW + pad, y + pad, { width: colW - pad * 2, lineGap: 2 });
    });
    doc.y = y + headerHeight;
    strokeRow(y, headerHeight);
  };

  const strokeRow = (y: number, height: number): void => {
    doc.save();
    doc.lineWidth(0.6).strokeColor(accent.border);
    doc.rect(MARGIN, y, CONTENT_W, height).stroke();
    for (let index = 1; index < cols; index++) {
      doc.moveTo(MARGIN + index * colW, y).lineTo(MARGIN + index * colW, y + height).stroke();
    }
    doc.restore();
  };

  ensureSpace(doc, state, headerHeight + 30, time);
  if (table.title) {
    setFont(doc, true, 8.4, COLOR.muted);
    doc.text(table.title, MARGIN, doc.y, { width: CONTENT_W, lineBreak: false });
    doc.y += 3;
  }
  drawHeader();

  table.rows.forEach((row, rowIndex) => {
    const height = rowHeights[rowIndex] ?? headerHeight;
    if (doc.y + height > BOTTOM) {
      newPage(doc, state, time);
      drawHeader();
    }
    const y = doc.y;
    if (rowIndex % 2 === 1) {
      doc.save();
      doc.rect(MARGIN, y, CONTENT_W, height).fill('#fafbfd');
      doc.restore();
    }
    setFont(doc, false, fontSize, COLOR.body);
    row.forEach((cell, index) => {
      doc.text(String(cell ?? ''), MARGIN + index * colW + pad, y + pad, {
        width: colW - pad * 2,
        lineGap: 2.2
      });
    });
    doc.y = y + height;
    strokeRow(y, height);
  });

  doc.y += 8;
}

/* ------------------------------------------------------------------------- */
/*  MCQs                                                                     */
/* ------------------------------------------------------------------------- */

function drawMcqs(doc: any, state: PdfState): void {
  const { notes, labels } = state;
  if (!notes.mcqs.length) return;

  // Start practice on a new page unless at least two full questions fit below
  // the heading. This keeps the last MCQ from being stranded alone.
  if (BOTTOM - doc.y < 330) newPage(doc, state, notes.mcqs[0].timestamp);
  const headingY = doc.y;
  drawCircleNumber(doc, MARGIN + 9, headingY + 7, '?', ACCENTS[0]);
  setFont(doc, true, 15, COLOR.red);
  doc.text(`${labels.mcq} · ${notes.mcqs.length}`, MARGIN + 24, headingY, { lineBreak: false });
  wavyRule(doc, MARGIN + 24, A4.width - MARGIN, headingY + 25, COLOR.red, 1);
  doc.y = headingY + 38;

  notes.mcqs.forEach((mcq, index) => {
    drawMcq(doc, state, mcq, index + 1);
  });

  drawAnswerKey(doc, state);
}

function drawMcq(doc: any, state: PdfState, mcq: Mcq, number: number): void {
  const { notes, labels } = state;
  const badgeW = 24;

  // Mukta ships a tall default line box; a negative lineGap keeps MCQ blocks
  // compact like the reference while still allowing wrapped options.
  const MCQ_GAP = -6.5;
  setFont(doc, false, 10.3, COLOR.ink);
  const questionW = CONTENT_W - badgeW - 10;
  const questionH = doc.heightOfString(mcq.question, { width: questionW, lineGap: MCQ_GAP });
  const optionWidth = CONTENT_W - 29;
  setFont(doc, false, 10.1, COLOR.body);
  const optionHeights = mcq.options.map((option) =>
    Math.max(13, doc.heightOfString(option || ' ', { width: optionWidth, lineGap: MCQ_GAP }))
  );
  const optionsH = optionHeights.reduce((sum, height) => sum + height + 1.5, 4);

  const answerLetter = String.fromCharCode(65 + mcq.correctIndex);
  const answerText = `${labels.answer}: ${answerLetter}. ${mcq.options[mcq.correctIndex] ?? ''}`;
  const pillW = 50;
  const answerW = CONTENT_W - pillW - 14;
  setFont(doc, true, 9.9, COLOR.green);
  const answerH = doc.heightOfString(answerText, { width: answerW - 10, lineGap: MCQ_GAP });

  setFont(doc, true, 9.2, COLOR.muted);
  const solutionLabel = `${labels.solution}:`;
  const labelW = doc.widthOfString(solutionLabel);
  setFont(doc, false, 9.6, COLOR.muted);
  const explW = CONTENT_W - labelW - 8;
  const explH = doc.heightOfString(mcq.explanation, { width: explW, lineGap: MCQ_GAP });

  // Keep one whole question (with its answer and explanation) on a single page.
  const blockH = questionH + 5 + optionsH + 6 + answerH + 6 + explH + 24;
  ensureSpace(doc, state, blockH, mcq.timestamp);
  const top = doc.y;

  drawQBadge(doc, MARGIN, top, `Q${number}`, ACCENTS[2], badgeW);
  setFont(doc, false, 10.3, COLOR.ink);
  doc.text(mcq.question, MARGIN + badgeW + 10, top, { width: questionW, lineGap: MCQ_GAP });
  doc.y = Math.max(doc.y, top + questionH) + 6;

  mcq.options.forEach((option, index) => {
    const letter = String.fromCharCode(65 + index);
    const y = doc.y;
    setFont(doc, true, 10.1, COLOR.muted);
    doc.text(`${letter}.`, MARGIN + 13, y, { lineBreak: false });
    setFont(doc, false, 10.1, COLOR.body);
    doc.text(option, MARGIN + 29, y, { width: optionWidth, lineGap: MCQ_GAP });
    doc.y = Math.max(doc.y, y + (optionHeights[index] ?? 14)) + 1.5;
  });

  // Answer line with a soft green highlight + timestamp pill.
  const answerY = doc.y + 4;
  doc.save();
  doc.roundedRect(MARGIN, answerY - 2.5, answerW, answerH + 6, 3).fill(COLOR.greenSoft);
  doc.restore();
  setFont(doc, true, 9.9, COLOR.green);
  doc.text(answerText, MARGIN + 5, answerY, { width: answerW - 10, lineGap: MCQ_GAP });
  drawPill(doc, `▶ ${clock(mcq.timestamp)}`, A4.width - MARGIN - pillW, answerY - 1, pillW, 12.5, COLOR.pill, '#ffffff', 7);
  doc.link(A4.width - MARGIN - pillW - 2, answerY - 3, pillW + 4, 17, videoLink(notes.videoId, mcq.timestamp));
  doc.y = Math.max(doc.y, answerY + answerH) + 6;

  // Explanation.
  const explY = doc.y;
  setFont(doc, true, 9.2, COLOR.muted);
  doc.text(solutionLabel, MARGIN, explY, { lineBreak: false });
  setFont(doc, false, 9.6, COLOR.muted);
  doc.text(mcq.explanation, MARGIN + labelW + 8, explY, { width: explW, lineGap: MCQ_GAP });
  doc.y = Math.max(doc.y, explY + explH) + 9;

  dottedLine(doc, MARGIN, A4.width - MARGIN, doc.y, '#e1e5ec');
  doc.y += 10;
}

function drawAnswerKey(doc: any, state: PdfState): void {
  const { notes, labels } = state;
  if (!notes.mcqs.length) return;

  const cols = 5;
  const cellW = CONTENT_W / cols;
  const cellH = 22;
  const rows = Math.ceil(notes.mcqs.length / cols);
  const height = 35 + rows * cellH + 16;

  ensureSpace(doc, state, height + 8, notes.mcqs[notes.mcqs.length - 1]?.timestamp ?? 0);
  const y = doc.y;
  drawRoundBox(doc, MARGIN, y, CONTENT_W, height, COLOR.yellow, COLOR.yellowBorder, 5);

  setFont(doc, true, 10.8, '#9a6a05');
  doc.text(labels.answerKey, MARGIN + 12, y + 8, { lineBreak: false });
  setFont(doc, false, 7.8, '#9a6a05');
  doc.text(labels.keyNote, MARGIN + 12, y + 21, { width: CONTENT_W - 24, lineGap: 2.4 });

  let cy = y + 35;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const index = row * cols + col;
      if (index >= notes.mcqs.length) break;
      const mcq = notes.mcqs[index];
      const x = MARGIN + col * cellW + 14;
      const letter = String.fromCharCode(65 + mcq.correctIndex);
      setFont(doc, false, 8.6, COLOR.muted);
      const numberW = doc.widthOfString(`${index + 1}`);
      doc.text(`${index + 1}`, x, cy + 3, { lineBreak: false });
      setFont(doc, true, 10.2, COLOR.green);
      doc.text(letter, x + numberW + 6, cy + 1, { lineBreak: false });
    }
    cy += cellH;
  }

  doc.y = y + height + 8;
}

/* ------------------------------------------------------------------------- */
/*  Quick Revision + verify box                                              */
/* ------------------------------------------------------------------------- */

function drawQuickRevision(doc: any, state: PdfState): void {
  const { notes, labels } = state;
  if (!notes.summary.length) return;

  ensureSpace(doc, state, 150, notes.sections[notes.sections.length - 1]?.startTime ?? 0);
  const bannerY = doc.y;
  const bannerW = 170;
  const bannerH = 26;
  doc.save();
  doc.roundedRect(MARGIN, bannerY, bannerW, bannerH, 3).lineWidth(1.1).fillAndStroke('#fff3b0', '#e2a400');
  doc.restore();
  drawLightning(doc, MARGIN + 14, bannerY + 5, COLOR.red);
  setFont(doc, true, 14.2, COLOR.red);
  doc.text(labels.quick, MARGIN + 30, bannerY + 2, { lineBreak: false });
  doc.y = bannerY + bannerH + 14;

  notes.summary.forEach((line) => {
    setFont(doc, false, 9.9, COLOR.body);
    const textW = CONTENT_W - 24;
    const height = doc.heightOfString(line, { width: textW, lineGap: 3.6 });
    ensureSpace(doc, state, height + 8, state.headerTime);
    const y = doc.y;

    doc.save();
    doc.lineWidth(0.8).strokeColor(COLOR.checkbox).fillColor('#fbfcfe');
    doc.roundedRect(MARGIN + 1, y + 2, 7.6, 7.6, 1.6).fillAndStroke();
    doc.restore();

    setFont(doc, false, 9.9, COLOR.body);
    doc.text(line, MARGIN + 20, y, { width: textW, lineGap: 3.6 });
    doc.y = Math.max(doc.y, y + height) + 6;
  });
}

function drawNextSteps(doc: any, state: PdfState): void {
  const { labels } = state;
  const steps = [labels.next1, labels.next2, labels.next3];
  const height = 20 + steps.length * 17 + 6;

  ensureSpace(doc, state, height + 10, state.headerTime);
  const y = doc.y + 4;
  drawRoundBox(doc, MARGIN, y, CONTENT_W, height, COLOR.blueSoft, COLOR.blueBorder, 5);

  setFont(doc, true, 7.4, COLOR.blue);
  doc.text(labels.nextSteps.toUpperCase(), MARGIN + 13, y + 6, { characterSpacing: 0.8, lineBreak: false });

  let cy = y + 18;
  for (const step of steps) {
    doc.save();
    doc.circle(MARGIN + 17, cy + 5, 4.6).lineWidth(0.8).strokeColor(COLOR.blue).stroke();
    doc.restore();
    setFont(doc, false, 9.4, COLOR.body);
    doc.text(step, MARGIN + 30, cy, { width: CONTENT_W - 44, lineGap: 2.6, lineBreak: false, ellipsis: true });
    cy += 17;
  }

  doc.y = y + height + 8;
}

function drawVerifyBox(doc: any, state: PdfState, notes: NotesData): void {
  const { labels } = state;
  const height = 58;
  ensureSpace(doc, state, height + 10, state.headerTime);
  const y = doc.y + 4;
  drawRoundBox(doc, MARGIN, y, CONTENT_W, height, COLOR.blueSoft, COLOR.blueBorder, 5);

  setFont(doc, true, 9.2, COLOR.blue);
  doc.text(labels.verify.toUpperCase(), MARGIN + 13, y + 8, { characterSpacing: 0.8, lineBreak: false });
  setFont(doc, false, 8.8, COLOR.muted);
  doc.text(labels.verifyNote, MARGIN + 13, y + 21, { width: CONTENT_W - 26, lineGap: 2.8 });

  const url = `youtu.be/${notes.videoId}`;
  setFont(doc, true, 9.2, COLOR.blue);
  doc.text(url, MARGIN + 13, y + 40, { lineBreak: false });
  const urlW = doc.widthOfString(url);
  doc.link(MARGIN + 11, y + 38, urlW + 4, 13, `https://youtu.be/${notes.videoId}`);
  doc.y = y + height + 8;
}
