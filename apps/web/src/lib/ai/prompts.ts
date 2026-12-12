/**
 * Prompts for client-side note generation.
 * The model receives the YouTube URL directly and watches the video, so there
 * is no transcript step and no server in the middle.
 */

import type { McqCountPref, NotesLang, NotesStyle } from '@/lib/types'

export function languageName(language: NotesLang): string {
  if (language === 'hi') return 'Hindi (Devanagari script)'
  if (language === 'en') return 'English'
  return 'Hinglish (Hindi language written in Roman script, with normal English technical terms)'
}

export function languageRules(language: NotesLang): string {
  if (language === 'hi') {
    return `Write ALL student-facing text in natural Hindi using Devanagari script.
Technical terms may stay in English but must be written in Devanagari transliteration where natural (e.g. प्रकाश संश्लेषण, क्लोरोफिल). Formulas, symbols, dates and names stay exactly as in the video.`
  }
  if (language === 'en') {
    return `Write ALL student-facing text in clear, simple English suitable for an Indian school/college student.`
  }
  return `Write in natural Hinglish: Hindi sentences in Roman script, mixed with common English words like chapter, definition, important, formula, exam.
Example: "Photosynthesis ek process hai jisme plants sunlight ki madad se glucose banate hain."
Do NOT use Devanagari. Keep all facts and technical terms accurate.`
}

function styleRules(style: NotesStyle, language: NotesLang): string {
  const base = languageRules(language)
  if (style === 'short') {
    return `${base}
STYLE: Short revision notes. 3-6 crisp bullet points per section, only the most exam-relevant facts. No extra examples unless they carry a formula or date. If the video is a Q&A or doubt-solving session, prefer 2-4 question-answer pairs over generic bullets.`
  }
  return `${base}
STYLE: Detailed topper notes. 6-12 bullet points per section. Each bullet is one complete, self-contained fact. Include every definition, formula, date, name and number that appears in the source. Add a short example only when the video uses one. If the video is a Q&A or doubt-solving session, capture the questions and their full answers instead of flattening them into generic bullets.`
}

export const NOTES_SYSTEM = `You are an expert Indian exam-prep teacher who converts a YouTube lecture into topper-style study notes.

Non-negotiable rules:
1. Use ONLY facts stated in the video. Never invent facts, examples, numbers, names or dates. If the video is unclear, leave the point out.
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
12. Never invent a question or an answer. A question must actually be asked or solved in the video, and its answer must use only the video's facts, steps and numbers.
13. QUESTION-HEAVY / PYQ / PRACTICE VIDEOS: If the video is primarily a question-and-answer, PYQ, quiz, or MCQ practice session, extract EVERY distinct question taught or solved in the video and include ALL of them as structured MCQs in the "mcqs" array (preserving the video's exact question, answer, and timestamp; if the video gives an open question without 4 options, write 3 plausible distractors from the same topic), in addition to storing Q&A pairs in section "questions".
14. For every section add a "visual" diagram spec based only on that section's facts. Use kind "flow" for process/steps, "cycle" for repeating loops, "compare" for differences, "points" for key facts. steps must be 2-6 short labels (max 8 words each).`

export function buildNotesPrompt(input: {
  language: NotesLang
  style: NotesStyle
  mcqCount: McqCountPref
  videoTitle: string
  channel: string
  durationSec: number
}): string {
  const countInstruction =
    input.mcqCount === 'auto'
      ? 'Create as many high-quality, non-duplicate MCQs as the video content genuinely supports (typically 15-80+ across the full video; if the video is a question/PYQ session, convert ALL distinct questions from the video into MCQs). Do NOT stop early if more testable facts or questions exist.'
      : `Create up to ${input.mcqCount} MCQs (aim for ${input.mcqCount} if the video has enough distinct testable facts or questions; never pad with duplicates or invented facts).`
  return `Watch this YouTube lecture end to end and create complete study notes.

VIDEO: ${input.videoTitle || 'Untitled'}${input.channel ? ` — ${input.channel}` : ''}
${input.durationSec ? `DURATION: ${formatClock(input.durationSec)}` : ''}

${styleRules(input.style, input.language)}

Return JSON in exactly this shape:
{
  "title": "the video's real title",
  "channel": "channel name",
  "durationSec": 0,
  "overview": "2-3 sentences on what the video covers and why it matters for exams",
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
      "tables": [{"title": "...", "headers": ["..."], "rows": [["..."]]}],
      "visual": {"kind": "flow", "title": "short title", "steps": ["step 1", "step 2", "step 3"]}
    }
  ],
  "summary": ["10-15 short revision lines, in video order"],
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

Rules for this response:
- 4-12 sections in video order. Cover the whole video evenly, not just the beginning.
- startTime and timestamp are integer SECONDS from the video start (not a clock string). They must point to real video content.
- points must not repeat across sections. Omit empty arrays/fields instead of writing filler.
- questions: 1-4 pairs only when the video actually asks or solves them in that section. If the video is mostly Q&A, questions may carry the section and points can be few.
- summary must contain 10 to 15 lines. Each line = one complete exam-ready fact (max ~22 words).
- ${countInstruction} Exactly 4 options, exactly ONE correct answer, shuffled positions.
- Explanation: exactly 2 short lines/sentences, max ~35 words. State the reason, not just "option A is correct".
- Mixed difficulty, balanced: roughly 30% easy, 50% medium, 20% hard.
- No duplicates, no near-duplicates, no "all of the above", no trick wording. Every question must be answerable from this video alone.
- Use exact names, numbers, formulas and dates from the video. Never invent facts, questions, examples or timestamps.`
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/** JSON schema sent to Gemini so the response is always parseable. */
export const NOTES_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    channel: { type: 'STRING' },
    durationSec: { type: 'INTEGER' },
    overview: { type: 'STRING' },
    sections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          heading: { type: 'STRING' },
          startTime: { type: 'INTEGER' },
          points: { type: 'ARRAY', items: { type: 'STRING' } },
          questions: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                question: { type: 'STRING' },
                answer: { type: 'STRING' }
              },
              required: ['question', 'answer']
            }
          },
          definitions: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                term: { type: 'STRING' },
                meaning: { type: 'STRING' }
              },
              required: ['term', 'meaning']
            }
          },
          formulas: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                name: { type: 'STRING' },
                formula: { type: 'STRING' },
                note: { type: 'STRING' }
              },
              required: ['formula']
            }
          },
          yaadRakho: { type: 'ARRAY', items: { type: 'STRING' } },
          examTip: { type: 'STRING' },
          tables: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' },
                headers: { type: 'ARRAY', items: { type: 'STRING' } },
                rows: { type: 'ARRAY', items: { type: 'ARRAY', items: { type: 'STRING' } } }
              },
              required: ['headers', 'rows']
            }
          },
          visual: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING' },
              title: { type: 'STRING' },
              steps: { type: 'ARRAY', items: { type: 'STRING' } }
            },
            required: ['kind', 'steps']
          }
        },
        required: ['heading', 'startTime', 'points']
      }
    },
    summary: { type: 'ARRAY', items: { type: 'STRING' } },
    mcqs: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          correctIndex: { type: 'INTEGER' },
          explanation: { type: 'STRING' },
          timestamp: { type: 'INTEGER' },
          difficulty: { type: 'STRING' }
        },
        required: ['question', 'options', 'correctIndex', 'explanation', 'timestamp']
      }
    }
  },
  required: ['title', 'overview', 'sections', 'summary', 'mcqs']
} as const
