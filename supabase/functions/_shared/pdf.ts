// @ts-nocheck — pdfkit ships no Deno types; this module keeps the PDF layout in one place.
/**
 * A4 study-notes PDF renderer.
 *
 * - pdfkit + fontkit shape Devanagari correctly (fontkit auto-detects the script).
 * - Mukta is embedded from base64 because Edge Functions cannot
 *   read files from disk at runtime.
 * - Every timestamp becomes a clickable link to `youtu.be/<id>?t=<seconds>`.
 * - Page numbers are added after the body using buffered pages.
 */

import PDFDocument from 'npm:pdfkit@0.21.0';
import { FONT_BOLD, FONT_REGULAR } from './fonts.ts';
import type { Mcq, NotesData, Section } from './types.ts';

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 46;
const CONTENT_W = A4.width - MARGIN * 2;
const FOOTER_H = 34;
const BOTTOM = A4.height - MARGIN - FOOTER_H;

const COLOR = {
  ink: '#17161f',
  body: '#34313f',
  muted: '#6f6b80',
  line: '#e3dff0',
  accent: '#5f4bdb',
  accentSoft: '#efeaff',
  good: '#0e7a5f',
  goodSoft: '#e8f7f1',
  warn: '#8a5b00',
  warnSoft: '#fff6dd',
  tip: '#1d4f91',
  tipSoft: '#eaf2fd',
  tableHead: '#ece8fb',
  soft: '#f7f6fb'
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
  thumbnail?: Uint8Array | null;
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

  doc.registerFont('Mukta', decodeBase64(FONT_REGULAR));
  doc.registerFont('MuktaBold', decodeBase64(FONT_BOLD));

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

  doc.font('Mukta');
  activeHeader = null;
  const coverageFont = doc._font?.font;
  const notes = coverageFont ? sanitizeNotes(input.notes, makeSanitizer(coverageFont)) : input.notes;
  drawCover(doc, notes, labels, generatedAt, input.thumbnail ?? null);
  drawContent(doc, notes, labels);
  drawFooters(doc, notes, labels);
  doc.end();
  return done;
}

/* ------------------------------------------------------------------------- */
/*  Text helpers                                                             */
/* ------------------------------------------------------------------------- */

function setFont(doc: any, bold = false, size = 9.5, color = COLOR.body): void {
  doc.font(bold ? 'MuktaBold' : 'Mukta').fontSize(size).fillColor(color);
}

let activeHeader: (() => void) | null = null;

function ensureSpace(doc: any, height: number, header?: () => void): void {
  if (doc.y + height <= BOTTOM) return;
  doc.addPage();
  const draw = header ?? activeHeader;
  if (draw) draw();
}

function label(doc: any, text: string, color = COLOR.accent, size = 8): void {
  setFont(doc, true, size, color);
  doc.text(text.toUpperCase(), MARGIN, doc.y, { characterSpacing: 1.1 });
}

function paragraph(doc: any, text: string, opts: { size?: number; bold?: boolean; color?: string; gap?: number; x?: number; width?: number } = {}): void {
  setFont(doc, opts.bold ?? false, opts.size ?? 9.5, opts.color ?? COLOR.body);
  doc.text(text, opts.x ?? MARGIN, doc.y, {
    width: opts.width ?? CONTENT_W,
    lineGap: opts.gap ?? 2.4,
    align: 'left'
  });
}

function heading(doc: any, text: string, color = COLOR.ink, size = 15): void {
  setFont(doc, true, size, color);
  ensureSpace(doc, size + 18);
  doc.text(text, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2 });
}

function sectionRule(doc: any): void {
  const y = doc.y + 6;
  doc.moveTo(MARGIN, y).lineTo(A4.width - MARGIN, y).lineWidth(0.8).strokeColor(COLOR.line).stroke();
  doc.y = y + 10;
}

function box(doc: any, height: number, fill: string, stroke = fill): { x: number; y: number; w: number; h: number } {
  const y = doc.y;
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 9).fillAndStroke(fill, stroke);
  return { x: MARGIN, y, w: CONTENT_W, h: height };
}

function timedHeading(doc: any, headingText: string, startTime: number, videoId: string): void {
  const size = 12.5;
  setFont(doc, true, size, COLOR.ink);
  const stamp = `▶ ${clock(startTime)}`;
  setFont(doc, false, 8.8, COLOR.accent);
  const stampWidth = doc.widthOfString(stamp);
  const textWidth = CONTENT_W - stampWidth - 14;
  const textHeight = doc.heightOfString(headingText, { width: textWidth, lineGap: 1.5 });
  ensureSpace(doc, Math.max(textHeight, 16) + 12);

  const top = doc.y;
  setFont(doc, true, size, COLOR.ink);
  doc.text(headingText, MARGIN, top, { width: textWidth, lineGap: 1.5 });

  const stampX = A4.width - MARGIN - stampWidth;
  const stampY = top + 1.5;
  setFont(doc, false, 8.8, COLOR.accent);
  doc.text(stamp, stampX, stampY, { lineBreak: false });
  const url = videoLink(videoId, startTime);
  doc.link(stampX - 3, stampY - 2, stampWidth + 6, 12, url);

  doc.y = Math.max(doc.y, top + textHeight) + 8;
}

/* ------------------------------------------------------------------------- */
/*  Cover                                                                    */
/* ------------------------------------------------------------------------- */

function drawCover(doc: any, notes: NotesData, labels: (typeof LABELS)[PdfLang], date: Date, thumbnail: Uint8Array | null): void {
  // Top accent band.
  doc.rect(0, 0, A4.width, 10).fill(COLOR.accent);

  // Brand row.
  setFont(doc, true, 12, COLOR.accent);
  doc.text('NoteTube AI', MARGIN, 48, { lineBreak: false });
  setFont(doc, false, 8.5, COLOR.muted);
  doc.text(`${labels.notes.toUpperCase()} · ${notes.language.toUpperCase()} · ${notes.style.toUpperCase()}`, MARGIN, 49, {
    width: CONTENT_W,
    align: 'right'
  });

  // Thumbnail.
  let y = 92;
  if (thumbnail) {
    const w = CONTENT_W;
    const h = Math.min(250, w * 0.52);
    try {
      doc.save();
      doc.roundedRect(MARGIN, y, w, h, 14).clip();
      doc.image(thumbnail, MARGIN, y, { fit: [w, h], align: 'center', valign: 'center' });
      doc.restore();
      doc.roundedRect(MARGIN, y, w, h, 14).lineWidth(0.8).strokeColor(COLOR.line).stroke();
      y += h + 24;
    } catch {
      y += 4;
    }
  }

  // Title.
  setFont(doc, true, 25, COLOR.ink);
  const titleHeight = doc.heightOfString(notes.title, { width: CONTENT_W, lineGap: 3 });
  doc.text(notes.title, MARGIN, y, { width: CONTENT_W, lineGap: 3 });
  y += titleHeight + 10;

  // Meta line.
  const meta = [notes.channel, notes.durationSec ? clock(notes.durationSec) : '', formatDate(date)]
    .filter(Boolean)
    .join('  ·  ');
  setFont(doc, false, 9.5, COLOR.muted);
  doc.text(meta, MARGIN, y, { width: CONTENT_W });
  y += 26;

  // Stat pills.
  const stats = [
    `${notes.sections.length} ${labels.chapters}`,
    `${notes.mcqs.length} MCQ`,
    notes.transcriptSource === 'captions' ? 'Captions' : 'AI transcript'
  ];
  let x = MARGIN;
  for (const stat of stats) {
    setFont(doc, true, 8.2, COLOR.accent);
    const w = doc.widthOfString(stat) + 20;
    doc.roundedRect(x, y, w, 22, 11).fill(COLOR.accentSoft);
    doc.fillColor(COLOR.accent).text(stat, x + 10, y + 6.5, { lineBreak: false });
    x += w + 8;
  }
  y += 44;

  // Overview.
  if (notes.overview) {
    setFont(doc, true, 8, COLOR.accent);
    doc.text(labels.overview.toUpperCase(), MARGIN, y, { characterSpacing: 1 });
    y += 15;
    setFont(doc, false, 9.3, COLOR.body);
    const overviewHeight = doc.heightOfString(notes.overview, { width: CONTENT_W - 28, lineGap: 3 });
    doc.roundedRect(MARGIN, y, CONTENT_W, overviewHeight + 26, 10).fill(COLOR.soft);
    doc.fillColor(COLOR.body);
    doc.text(notes.overview, MARGIN + 14, y + 13, { width: CONTENT_W - 28, lineGap: 3 });
    y += overviewHeight + 36;
  }

  // Bottom note.
  const footerY = A4.height - 88;
  doc.moveTo(MARGIN, footerY).lineTo(A4.width - MARGIN, footerY).lineWidth(0.8).strokeColor(COLOR.line).stroke();
  setFont(doc, false, 8, COLOR.muted);
  doc.text(`${labels.verify}: youtube.com/watch?v=${notes.videoId}`, MARGIN, footerY + 10, { width: CONTENT_W });
  doc.link(MARGIN, footerY + 8, CONTENT_W, 12, `https://www.youtube.com/watch?v=${notes.videoId}`);
  setFont(doc, false, 8, COLOR.muted);
  doc.text(labels.verifyNote, MARGIN, footerY + 24, { width: CONTENT_W, lineGap: 2 });
}

/* ------------------------------------------------------------------------- */
/*  Content pages                                                            */
/* ------------------------------------------------------------------------- */

function drawContent(doc: any, notes: NotesData, labels: (typeof LABELS)[PdfLang]): void {
  doc.addPage();
  drawPageHeader(doc, notes);
  activeHeader = () => drawPageHeader(doc, notes);

  // Overview
  label(doc, labels.overview);
  paragraph(doc, notes.overview, { size: 9.5, gap: 3 });
  doc.moveDown(0.9);

  // Chapters
  notes.sections.forEach((section, index) => {
    drawSection(doc, section, index + 1, notes.videoId, labels);
  });

  // Quick revision — continue on the current page when there is room.
  if (notes.summary.length) {
    if (doc.y + 240 > BOTTOM) {
      doc.addPage();
      drawPageHeader(doc, notes);
    } else {
      doc.moveDown(0.9);
    }
    heading(doc, labels.quick, COLOR.ink, 16);
    sectionRule(doc);
    doc.moveDown(0.3);
    notes.summary.forEach((line, index) => {
      setFont(doc, false, 9.5, COLOR.body);
      const height = doc.heightOfString(line, { width: CONTENT_W - 26, lineGap: 2.6 });
      ensureSpace(doc, height + 12);
      const y = doc.y;
      setFont(doc, true, 9, COLOR.accent);
      doc.text(String(index + 1).padStart(2, '0'), MARGIN, y, { width: 22, lineBreak: false });
      setFont(doc, false, 9.5, COLOR.body);
      doc.text(line, MARGIN + 26, y, { width: CONTENT_W - 26, lineGap: 2.6 });
      doc.y = Math.max(doc.y, y + height) + 5;
    });
  }

  // MCQs
  if (notes.mcqs.length) {
    doc.addPage();
    drawPageHeader(doc, notes);
    heading(doc, `${labels.mcq} · ${notes.mcqs.length}`, COLOR.ink, 16);
    sectionRule(doc);
    doc.moveDown(0.4);
    notes.mcqs.forEach((mcq, index) => drawMcq(doc, mcq, index + 1, notes, labels));

    // Answer key — keep it on the last MCQ page when the grid fits.
    const keyHeight = 86 + Math.ceil(notes.mcqs.length / 5) * 30;
    if (doc.y + keyHeight > BOTTOM) {
      doc.addPage();
      drawPageHeader(doc, notes);
    } else {
      doc.moveDown(1.0);
    }
    heading(doc, labels.key, COLOR.ink, 16);
    sectionRule(doc);
    doc.moveDown(0.5);
    drawAnswerKey(doc, notes.mcqs, labels);
  }

  // Verify note
  doc.moveDown(1.2);
  ensureSpace(doc, 60);
  const y = doc.y;
  doc.roundedRect(MARGIN, y, CONTENT_W, 54, 9).fill(COLOR.tipSoft);
  setFont(doc, true, 8.4, COLOR.tip);
  doc.text(labels.verify.toUpperCase(), MARGIN + 14, y + 11, { characterSpacing: 0.8 });
  setFont(doc, false, 8.6, COLOR.tip);
  doc.text(labels.verifyNote, MARGIN + 14, y + 26, { width: CONTENT_W - 28, lineGap: 2 });
  const linkUrl = `https://www.youtube.com/watch?v=${notes.videoId}`;
  doc.link(MARGIN + 14, y + 10, CONTENT_W - 28, 40, linkUrl);
  doc.y = y + 64;
}

function drawPageHeader(doc: any, notes: NotesData): void {
  const top = MARGIN - 14;
  setFont(doc, true, 8.2, COLOR.accent);
  doc.text('NoteTube AI', MARGIN, top, { lineBreak: false });
  setFont(doc, false, 7.6, COLOR.muted);
  doc.text(notes.title, MARGIN, top, { width: CONTENT_W, align: 'right', lineBreak: false, ellipsis: true });
  doc.moveTo(MARGIN, top + 13).lineTo(A4.width - MARGIN, top + 13).lineWidth(0.7).strokeColor(COLOR.line).stroke();
  doc.y = top + 26;
}

function drawSection(doc: any, section: Section, number: number, videoId: string, labels: (typeof LABELS)[PdfLang]): void {
  // Measure the heading and first bullet so the heading never sits alone at a page bottom.
  const stamp = `▶ ${clock(section.startTime)}`;
  setFont(doc, false, 8.6, COLOR.accent);
  const stampWidth = doc.widthOfString(stamp);
  const headingWidth = CONTENT_W - 24 - stampWidth - 12;
  setFont(doc, true, 12.3, COLOR.ink);
  const textHeight = doc.heightOfString(section.heading, { width: headingWidth, lineGap: 1.5 });
  let firstPointHeight = 0;
  if (section.points.length) {
    setFont(doc, false, 9.4, COLOR.body);
    firstPointHeight = doc.heightOfString(section.points[0], { width: CONTENT_W - 16, lineGap: 2.4 });
  }
  ensureSpace(doc, textHeight + firstPointHeight + 30);
  const top = doc.y;

  // Number badge.
  doc.circle(MARGIN + 8.5, top + 6, 8.5).fill(COLOR.accent);
  setFont(doc, true, 8, '#ffffff');
  doc.text(String(number), MARGIN + 4.5, top + 2.2, { width: 8, align: 'center', lineBreak: false });

  // Heading + timestamp.
  const textX = MARGIN + 24;
  setFont(doc, true, 12.3, COLOR.ink);
  doc.text(section.heading, textX, top, { width: headingWidth, lineGap: 1.5 });
  const stampX = A4.width - MARGIN - stampWidth;
  setFont(doc, false, 8.6, COLOR.accent);
  doc.text(stamp, stampX, top + 1.5, { lineBreak: false });
  const stampUrl = videoLink(videoId, section.startTime);
  doc.link(stampX - 3, top - 1, stampWidth + 6, 12, stampUrl);
  doc.y = Math.max(doc.y, top + textHeight) + 6;

  // Bullets.
  for (const point of section.points) {
    setFont(doc, false, 9.4, COLOR.body);
    const height = doc.heightOfString(point, { width: CONTENT_W - 18, lineGap: 2.4 });
    ensureSpace(doc, height + 7);
    const y = doc.y;
    setFont(doc, true, 9, COLOR.accent);
    doc.text('•', MARGIN + 3, y, { lineBreak: false });
    setFont(doc, false, 9.4, COLOR.body);
    doc.text(point, MARGIN + 16, y, { width: CONTENT_W - 16, lineGap: 2.4 });
    doc.y += 3.5;
  }

  // Definitions.
  if (section.definitions?.length) {
    doc.moveDown(0.35);
    drawDefinitions(doc, section.definitions, labels.definitions);
  }

  // Formulas.
  if (section.formulas?.length) {
    doc.moveDown(0.35);
    drawFormulas(doc, section.formulas, labels.formulas);
  }

  // Yaad Rakho.
  if (section.yaadRakho?.length) {
    doc.moveDown(0.35);
    drawBulletBox(doc, labels.yaad, section.yaadRakho, COLOR.warnSoft, COLOR.warn);
  }

  // Exam tip.
  if (section.examTip) {
    doc.moveDown(0.35);
    drawTip(doc, labels.tip, section.examTip);
  }

  // Tables.
  for (const table of section.tables ?? []) {
    doc.moveDown(0.5);
    drawTable(doc, table, labels);
  }

  doc.moveDown(0.9);
  sectionRule(doc);
}

function drawDefinitions(doc: any, definitions: Section['definitions'], title: string): void {
  if (!definitions?.length) return;
  const innerW = CONTENT_W - 28;
  let height = 30;
  for (const def of definitions) {
    setFont(doc, true, 8.8, COLOR.accent);
    const termH = doc.heightOfString(def.term, { width: innerW });
    setFont(doc, false, 8.8, COLOR.body);
    const meaningH = doc.heightOfString(def.meaning, { width: innerW, lineGap: 2 });
    height += termH + meaningH + 8;
  }
  ensureSpace(doc, height + 8);

  const y = doc.y;
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 9).fillAndStroke(COLOR.accentSoft, COLOR.accentSoft);
  let cy = y + 12;
  setFont(doc, true, 7.6, COLOR.accent);
  doc.text(title.toUpperCase(), MARGIN + 14, cy, { characterSpacing: 0.8 });
  cy += 13;
  for (const def of definitions) {
    setFont(doc, true, 8.8, COLOR.accent);
    doc.text(def.term, MARGIN + 14, cy, { width: innerW });
    cy = doc.y + 1;
    setFont(doc, false, 8.8, COLOR.body);
    doc.text(def.meaning, MARGIN + 14, cy, { width: innerW, lineGap: 2 });
    cy = doc.y + 5;
    if (cy > BOTTOM - 20) break;
  }
  doc.y = Math.max(doc.y, y + height) + 10;
}

function drawFormulas(doc: any, formulas: Section['formulas'], title: string): void {
  if (!formulas?.length) return;
  const innerW = CONTENT_W - 28;
  let height = 30;
  for (const formula of formulas) {
    setFont(doc, true, 9, COLOR.ink);
    const fH = doc.heightOfString(formula.formula, { width: innerW, lineGap: 2 });
    height += fH + 12;
    if (formula.note) {
      setFont(doc, false, 8, COLOR.muted);
      height += doc.heightOfString(formula.note, { width: innerW, lineGap: 2 }) + 2;
    }
  }
  ensureSpace(doc, height + 8);

  const y = doc.y;
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 9).fillAndStroke('#f4f2ff', '#e6e1ff');
  let cy = y + 12;
  setFont(doc, true, 7.6, COLOR.accent);
  doc.text(title.toUpperCase(), MARGIN + 14, cy, { characterSpacing: 0.8 });
  cy += 13;
  for (const formula of formulas) {
    setFont(doc, true, 9, COLOR.ink);
    const prefix = formula.name ? `${formula.name}: ` : '';
    doc.text(prefix + formula.formula, MARGIN + 14, cy, { width: innerW, lineGap: 2 });
    cy = doc.y + 1;
    if (formula.note) {
      setFont(doc, false, 8, COLOR.muted);
      doc.text(formula.note, MARGIN + 14, cy, { width: innerW, lineGap: 2 });
      cy = doc.y + 1;
    }
    cy += 6;
    if (cy > BOTTOM - 20) break;
  }
  doc.y = Math.max(doc.y, y + height) + 10;
}

function drawBulletBox(doc: any, title: string, lines: string[], fill: string, ink: string): void {
  const innerW = CONTENT_W - 28;
  let height = 30;
  for (const line of lines) {
    setFont(doc, false, 8.8, COLOR.body);
    height += doc.heightOfString(line, { width: innerW - 12, lineGap: 2 }) + 5;
  }
  ensureSpace(doc, height + 8);

  const y = doc.y;
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 9).fill(fill);
  setFont(doc, true, 7.6, ink);
  doc.text(title.toUpperCase(), MARGIN + 14, y + 11, { characterSpacing: 0.8 });
  let cy = y + 24;
  for (const line of lines) {
    setFont(doc, true, 8.6, ink);
    doc.text('•', MARGIN + 14, cy, { lineBreak: false });
    setFont(doc, false, 8.8, COLOR.body);
    doc.text(line, MARGIN + 25, cy, { width: innerW - 12, lineGap: 2 });
    cy = doc.y + 3;
    if (cy > BOTTOM - 20) break;
  }
  doc.y = Math.max(doc.y, y + height) + 10;
}

function drawTip(doc: any, title: string, text: string): void {
  const innerW = CONTENT_W - 28;
  setFont(doc, false, 8.8, COLOR.body);
  const textH = doc.heightOfString(text, { width: innerW, lineGap: 2 });
  const height = 26 + textH + 10;
  ensureSpace(doc, height + 8);
  const y = doc.y;
  doc.roundedRect(MARGIN, y, CONTENT_W, height, 9).fill(COLOR.tipSoft);
  setFont(doc, true, 7.6, COLOR.tip);
  doc.text(title.toUpperCase(), MARGIN + 14, y + 10, { characterSpacing: 0.8 });
  setFont(doc, false, 8.8, COLOR.body);
  doc.text(text, MARGIN + 14, y + 23, { width: innerW, lineGap: 2 });
  doc.y = y + height + 10;
}

function drawTable(doc: any, table: NonNullable<Section['tables']>[number], labels: (typeof LABELS)[PdfLang]): void {
  if (!table?.headers?.length) return;
  const cols = table.headers.length;
  const colW = CONTENT_W / cols;
  const pad = 5;
  const fontSize = 8.2;

  const headerHeight = (() => {
    setFont(doc, true, fontSize, COLOR.ink);
    return Math.max(...table.headers.map((h) => doc.heightOfString(h, { width: colW - pad * 2 }))) + pad * 2;
  })();

  const rowHeights = table.rows.map((row) => {
    setFont(doc, false, fontSize, COLOR.body);
    return (
      Math.max(...row.map((cell) => doc.heightOfString(String(cell ?? ''), { width: colW - pad * 2, lineGap: 1.5 }))) +
      pad * 2
    );
  });

  const drawHeader = (): void => {
    const y = doc.y;
    doc.rect(MARGIN, y, CONTENT_W, headerHeight).fill(COLOR.tableHead);
    setFont(doc, true, fontSize, COLOR.ink);
    table.headers.forEach((h, i) => {
      doc.text(h, MARGIN + i * colW + pad, y + pad, { width: colW - pad * 2, lineGap: 1.5 });
    });
    doc.y = y + headerHeight;
    strokeRow(y, headerHeight);
  };

  const strokeRow = (y: number, height: number): void => {
    doc.lineWidth(0.5).strokeColor(COLOR.line);
    doc.rect(MARGIN, y, CONTENT_W, height).stroke();
    for (let i = 1; i < cols; i++) {
      doc.moveTo(MARGIN + i * colW, y).lineTo(MARGIN + i * colW, y + height).stroke();
    }
  };

  ensureSpace(doc, headerHeight + 26);
  if (table.title) {
    setFont(doc, true, 8, COLOR.muted);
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
      doc.text(String(cell ?? ''), MARGIN + i * colW + pad, y + pad, { width: colW - pad * 2, lineGap: 1.5 });
    });
    doc.y = y + height;
    strokeRow(y, height);
  });

  doc.y += 10;
  void labels;
}

function drawMcq(doc: any, mcq: Mcq, number: number, notes: NotesData, labels: (typeof LABELS)[PdfLang]): void {
  const innerW = CONTENT_W;
  const chipText = mcq.difficulty ? labels.difficulty[mcq.difficulty].toUpperCase() : '';
  setFont(doc, true, 6.8, COLOR.muted);
  const chipW = chipText ? doc.widthOfString(chipText) + 10 : 0;
  const qWidth = CONTENT_W - (chipW ? chipW + 10 : 8);
  setFont(doc, true, 9.2, COLOR.ink);
  const qH = doc.heightOfString(`${number}. ${mcq.question}`, { width: qWidth, lineGap: 2.4 });
  const optionWidth = CONTENT_W - 44;
  setFont(doc, false, 8.6, COLOR.body);
  const optionHeights = mcq.options.map((option) =>
    Math.max(14, doc.heightOfString(option || ' ', { width: optionWidth, lineGap: 1.5 }))
  );
  const optionH = optionHeights.reduce((sum, height) => sum + height + 4, 12);
  setFont(doc, false, 8.2, COLOR.muted);
  const explH = doc.heightOfString(mcq.explanation, { width: CONTENT_W - 32, lineGap: 2 });
  ensureSpace(doc, qH + optionH + explH + 44);

  const top = doc.y;
  setFont(doc, true, 9.2, COLOR.ink);
  doc.text(`${number}. ${mcq.question}`, MARGIN, top, { width: qWidth, lineGap: 2.4 });

  if (chipText) {
    setFont(doc, true, 6.8, COLOR.muted);
    const x = A4.width - MARGIN - chipW;
    doc.roundedRect(x, top, chipW, 12, 6).fill(COLOR.soft);
    doc.fillColor(COLOR.muted).text(chipText, x + 5, top + 2.5, { lineBreak: false });
  }

  doc.y = Math.max(doc.y, top + qH) + 5;
  const optionsTop = doc.y;
  doc.roundedRect(MARGIN, optionsTop, CONTENT_W, optionH, 8).fill(COLOR.soft);
  let cy = optionsTop + 6;
  mcq.options.forEach((option, index) => {
    const letter = String.fromCharCode(65 + index);
    setFont(doc, true, 8.2, COLOR.accent);
    doc.text(letter, MARGIN + 12, cy, { lineBreak: false });
    setFont(doc, false, 8.6, COLOR.body);
    doc.text(option, MARGIN + 28, cy, { width: optionWidth, lineGap: 1.5 });
    cy += (optionHeights[index] ?? 14) + 4;
  });
  doc.y = optionsTop + optionH + 6;

  // Explanation
  setFont(doc, false, 8.2, COLOR.muted);
  ensureSpace(doc, explH + 16);
  const ey = doc.y;
  setFont(doc, true, 7.4, COLOR.muted);
  doc.text(labels.explanation.toUpperCase(), MARGIN + 8, ey, { characterSpacing: 0.6, lineBreak: false });
  setFont(doc, false, 8.2, COLOR.muted);
  doc.text(mcq.explanation, MARGIN + 8, ey + 10, { width: CONTENT_W - 32, lineGap: 2 });

  // Timestamp link
  const stamp = `▶ ${clock(mcq.timestamp)}`;
  setFont(doc, false, 8, COLOR.accent);
  const stampW = doc.widthOfString(stamp);
  const stampY = doc.y + 4;
  doc.text(stamp, A4.width - MARGIN - stampW, stampY, { lineBreak: false });
  doc.link(A4.width - MARGIN - stampW - 2, stampY - 2, stampW + 4, 11, videoLink(notes.videoId, mcq.timestamp));
  doc.y = stampY + 14;
  doc.moveTo(MARGIN, doc.y).lineTo(A4.width - MARGIN, doc.y).lineWidth(0.5).strokeColor(COLOR.line).stroke();
  doc.y += 9;
}

function drawAnswerKey(doc: any, mcqs: Mcq[], labels: (typeof LABELS)[PdfLang]): void {
  const cols = 5;
  const cellW = CONTENT_W / cols;
  const cellH = 30;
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
      setFont(doc, true, 8.4, COLOR.muted);
      const numW = doc.widthOfString(num);
      setFont(doc, true, 9.8, COLOR.accent);
      const letterW = doc.widthOfString(letter);
      const pairW = numW + 8 + letterW;
      const startX = x + Math.max(8, (cellW - pairW) / 2);
      setFont(doc, true, 8.4, COLOR.muted);
      doc.text(num, startX, rowY + 7, { lineBreak: false });
      setFont(doc, true, 9.8, COLOR.accent);
      doc.text(letter, startX + numW + 8, rowY + 5.5, { lineBreak: false });
      if (col < cols - 1) {
        doc.moveTo(x + cellW, rowY + 3).lineTo(x + cellW, rowY + 23).lineWidth(0.4).strokeColor(COLOR.line).stroke();
      }
    }
    doc.y = rowY + cellH;
  }
  doc.y += 4;
  setFont(doc, false, 7.8, COLOR.muted);
  doc.text(labels.keyNote, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2 });
}

/* ------------------------------------------------------------------------- */
/*  Footers                                                                  */
/* ------------------------------------------------------------------------- */

function drawFooters(doc: any, notes: NotesData, labels: (typeof LABELS)[PdfLang]): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    if (i === range.start) continue; // cover has its own footer

    // Keep the footer above pdfkit's bottom-margin boundary, otherwise every
    // text() call auto-inserts a blank page.
    const y = A4.height - MARGIN - 22;
    doc.moveTo(MARGIN, y - 6).lineTo(A4.width - MARGIN, y - 6).lineWidth(0.5).strokeColor(COLOR.line).stroke();

    setFont(doc, true, 7.2, COLOR.accent);
    doc.text('NoteTube AI', MARGIN, y, { lineBreak: false });
    setFont(doc, false, 7.2, COLOR.muted);
    doc.text(`${labels.page} ${i + 1} / ${range.count}`, MARGIN, y, { width: CONTENT_W, align: 'center', lineBreak: false });
    const right = `youtu.be/${notes.videoId}`;
    setFont(doc, false, 7.2, COLOR.muted);
    doc.text(right, MARGIN, y, { width: CONTENT_W, align: 'right', lineBreak: false });
    doc.link(A4.width - MARGIN - doc.widthOfString(right), y - 2, doc.widthOfString(right), 10, `https://youtu.be/${notes.videoId}`);
    doc.y = y;
  }
}

export { clock as pdfClock };
