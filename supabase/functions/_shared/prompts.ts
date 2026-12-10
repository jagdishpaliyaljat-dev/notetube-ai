/**
 * Prompt builders for the notes pipeline.
 * Kept in one place so prompts can be reviewed and versioned like code.
 */

import type { NotesLang, NotesStyle } from './types.ts';

export function languageName(language: NotesLang): string {
  if (language === 'hi') return 'Hindi (Devanagari script)';
  if (language === 'en') return 'English';
  return 'Hinglish (Hindi language written in Roman script, with normal English technical terms)';
}

function languageRules(language: NotesLang): string {
  if (language === 'hi') {
    return `Write ALL student-facing text in natural Hindi using Devanagari script.
Technical terms may stay in English but must be written in Devanagari transliteration where natural (e.g. प्रकाश संश्लेषण, क्लोरोफिल). Formulas, symbols, dates and names stay exactly as in the video.`;
  }
  if (language === 'en') {
    return `Write ALL student-facing text in clear, simple English suitable for an Indian school/college student.`;
  }
  return `Write in natural Hinglish: Hindi sentences in Roman script, mixed with common English words like chapter, definition, important, formula, exam.
Example: "Photosynthesis ek process hai jisme plants sunlight ki madad se glucose banate hain."
Do NOT use Devanagari. Keep all facts and technical terms accurate.`;
}

function styleRules(style: NotesStyle, language: NotesLang): string {
  const base = languageRules(language);
  if (style === 'short') {
    return `${base}
STYLE: Short revision notes. 3-6 crisp bullet points per section, only the most exam-relevant facts. No extra examples unless they carry a formula or date. If the video is a Q&A or doubt-solving session, prefer 2-4 question-answer pairs over generic bullets.`;
  }
  return `${base}
STYLE: Detailed topper notes. 6-12 bullet points per section. Each bullet is one complete, self-contained fact. Include every definition, formula, date, name and number that appears in the source. Add a short example only when the video uses one. If the video is a Q&A or doubt-solving session, capture the questions and their full answers instead of flattening them into generic bullets.`;
}

export const NOTES_SYSTEM = `You are an expert Indian exam-prep teacher who converts a YouTube lecture transcript into topper-style study notes.

Non-negotiable rules:
1. Use ONLY facts stated in the supplied transcript. Never invent facts, examples, numbers, names or dates. If the transcript is unclear, leave the point out.
2. Every section heading must be a real topic from the video and carry the true timestamp (seconds) where that topic starts in the video.
3. Preserve exact formulas, chemical equations, dates, names, places and numbers. Do not round or paraphrase numbers.
4. Bullet points must be standalone facts a student can revise without watching the video. No "he says", "the teacher explains" or filler.
5. Definitions use the term + a one-line meaning exactly as used in the video.
6. Formulas go in the formulas array (with an optional name and note). Do not bury formulas inside bullet points.
7. "Yaad Rakho" holds 1-3 memory tricks, mnemonics or must-not-forget facts grounded in the content. Do not invent mnemonics that add new facts.
8. "Exam Tip" is one line about how this topic is asked or what students commonly get wrong — only if it follows from the content.
9. Tables only for real comparisons/lists in the video (e.g. processes vs products). Never force a table.
10. Output valid JSON only, matching the requested shape. No markdown, no comments.
11. Mirror the video's teaching format. If the video asks questions, solves doubts, or works through problems/numericals, store those as "questions" with the answer the video gives. If the video is pure theory, leave "questions" empty and put the concepts in "points".
12. Never invent a question or an answer. A question must actually be asked or solved in the video, and its answer must use only the video's facts, steps and numbers.`;

export function notesChunkPrompt(input: {
  language: NotesLang;
  style: NotesStyle;
  videoTitle: string;
  channel: string;
  chunkStart: number;
  chunkEnd: number;
  chunkIndex: number;
  chunkCount: number;
  transcript: string;
}): string {
  const from = formatClock(input.chunkStart);
  const to = formatClock(input.chunkEnd);
  return `Create study notes from ONE part of a YouTube lecture.

VIDEO: ${input.videoTitle || 'Untitled'}${input.channel ? ` — ${input.channel}` : ''}
PART: ${input.chunkIndex + 1} of ${input.chunkCount} (${from} to ${to})
SCOPE: Only use transcript lines from this part. Section start times must fall between ${input.chunkStart} and ${input.chunkEnd} seconds.

${styleRules(input.style, input.language)}

Return JSON:
{
  "sections": [
    {
      "heading": "specific chapter/topic heading",
      "startTime": 123,
      "points": ["complete fact", "..."],
      "questions": [{"question": "question the video asks", "answer": "answer the video gives"}],
      "definitions": [{"term": "...", "meaning": "..."}],
      "formulas": [{"name": "...", "formula": "...", "note": "..."}],
      "yaadRakho": ["..."],
      "examTip": "...",
      "tables": [{"title": "...", "headers": ["..."], "rows": [["..."]]}]
    }
  ],
  "revision": ["one-line revision fact from this part", "..."]
}

Rules for this response:
- 1-3 sections, in video order. Use only keys that have real content; omit empty arrays/fields.
- startTime is an integer number of SECONDS from the video start (not a clock string).
- revision: 2-4 short lines that capture this part's most important facts.
- Bullet points must not repeat across sections.
- questions: 1-4 pairs only when the video actually asks or solves them in this part. Keep the question and the complete answer/solution; never invent a question. Omit the key for pure theory.
- If this part is mostly Q&A or problem-solving, questions may carry the section and points can be few.

TRANSCRIPT PART (${from}-${to}):
${input.transcript}`;
}

export function summaryPrompt(input: {
  language: NotesLang;
  style: NotesStyle;
  videoTitle: string;
  durationSec: number;
  sections: { heading: string; startTime: number; points: string[]; questions?: { question: string; answer: string }[] }[];
  revision: string[];
}): string {
  const outline = input.sections
    .map((s) => {
      const questions = (s.questions ?? [])
        .slice(0, 4)
        .map((q) => `Q: ${q.question}\nA: ${q.answer}`)
        .join('\n');
      return `[${formatClock(s.startTime)}] ${s.heading}\n- ${s.points.slice(0, 8).join('\n- ')}${questions ? `\n${questions}` : ''}`;
    })
    .join('\n\n');
  return `Write the overview and quick-revision block for these study notes.

VIDEO: ${input.videoTitle || 'Untitled'} (${formatClock(input.durationSec)})
${languageRules(input.language)}

Return JSON:
{
  "overview": "2-3 sentence overview of what the video covers and why it matters for exams",
  "summary": ["10-15 short revision lines, in video order"]
}

Rules:
- summary must contain 10 to 15 lines. Each line = one complete exam-ready fact (max ~22 words).
- Cover the whole video evenly, not just the beginning.
- No new facts beyond the outline and revision notes below. No "in this video" filler.
- A line may carry a timestamp prefix like "[12:30]" only when it helps, but keep it short.

OUTLINE:
${outline}

CHUNK REVISION NOTES:
${input.revision.slice(0, 80).join('\n')}`;
}

export function mcqPrompt(input: {
  language: NotesLang;
  count: number;
  videoTitle: string;
  durationSec: number;
  sections: {
    heading: string;
    startTime: number;
    points: string[];
    questions?: { question: string; answer: string }[];
    definitions?: { term: string; meaning: string }[];
    formulas?: { formula: string }[];
  }[];
}): string {
  const content = input.sections
    .map((s) => {
      const defs = (s.definitions ?? []).map((d) => `${d.term}: ${d.meaning}`).join(' | ');
      const formulas = (s.formulas ?? []).map((f) => f.formula).join(' | ');
      const questions = (s.questions ?? []).map((q) => `Q: ${q.question}\nA: ${q.answer}`).join('\n');
      return `[${formatClock(s.startTime)}] ${s.heading}\n- ${s.points.join('\n- ')}${questions ? `\n${questions}` : ''}${defs ? `\nDefinitions: ${defs}` : ''}${formulas ? `\nFormulas: ${formulas}` : ''}`;
    })
    .join('\n\n');

  return `Create ${input.count} multiple-choice questions for exam practice, based ONLY on these notes from a YouTube video.

VIDEO: ${input.videoTitle || 'Untitled'} (${formatClock(input.durationSec)})
${languageRules(input.language)}

Return JSON:
{
  "mcqs": [
    {
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "2 lines: why the answer is correct and why the closest wrong option is wrong.",
      "timestamp": 123,
      "difficulty": "easy"
    }
  ]
}

Rules:
1. Exactly ${input.count} questions. Every question must be answerable from the notes below — no outside knowledge.
2. Exactly 4 options, exactly ONE correct answer. Shuffle the correct position across questions.
3. Explanation: exactly 2 short lines/sentences, max ~35 words. State the reason, not just "option A is correct".
4. timestamp = the section timestamp (seconds) where the answer is taught. It must point to real video content.
5. Mixed difficulty, balanced: roughly 30% easy, 50% medium, 20% hard. Cover the whole video evenly — do not cluster on the first sections.
6. No duplicates, no near-duplicates, no "all of the above", no trick wording. Each question tests one clear fact, definition, formula, application or comparison.
7. Use exact names, numbers, formulas and dates from the notes. Do not invent facts.

NOTES:
${content}`;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
