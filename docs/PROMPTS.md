# Prompt design

Prompts live in `apps/web/src/lib/ai/prompts.ts`; the response schema and sanitizer live in
the same folder (`schema.ts`). They are code: change deliberately, generate a real video,
and inspect the result.

The app makes **one** Gemini call per generation. Gemini watches the YouTube URL directly —
there is no transcript fetch and no chunk pipeline — and returns the complete notes JSON.

## Principles

1. **Source-only.** The video is the only source of facts. No outside knowledge, no invented
   examples, numbers, names or dates.
2. **Real timestamps.** Every heading and MCQ carries the true second in the video where the
   topic is taught. Timestamps are integer seconds in the model output.
3. **Exam usefulness over prose.** Bullets are self-contained facts a student can revise
   without rewatching. No “the teacher says” filler.
4. **Strict JSON.** `responseMimeType: application/json` + `responseSchema`, plus prompt
   rules. The parser tolerates stray fences but normalizes the structure.
5. **Mirror the video.** If the video asks questions, solves doubts or works numericals,
   those become `questions` Q&A pairs. Pure theory stays theory. A question is never
   invented.
6. **Language is explicit.** Hindi (Devanagari), English, or Hinglish (Roman script) is
   selected by the user and stated in the prompt.

## Call map

| Call | Builder | Output |
| --- | --- | --- |
| Notes + summary + MCQs | `buildNotesPrompt` + `NOTES_SYSTEM` | full `NotesData` JSON |

Model: the user's choice in Profile (`gemini-3.5-flash` by default). If that model is not
available for the key, `resolveModel()` falls back to the best available Flash model.

## Request shape

```ts
{
  systemInstruction: { parts: [{ text: NOTES_SYSTEM }] },
  contents: [{
    role: 'user',
    parts: [
      { file_data: { file_uri: 'https://www.youtube.com/watch?v=…' } },
      { text: buildNotesPrompt({…}) }
    ]
  }],
  generationConfig: {
    temperature: 0.35,
    topP: 0.95,
    maxOutputTokens: 32768,
    responseMimeType: 'application/json',
    responseSchema: NOTES_RESPONSE_SCHEMA
  }
}
```

`file_data.file_uri` is the public watch URL. The key is sent in `x-goog-api-key`, with a
one-time bearer retry for OAuth tokens.

## Notes system prompt

`NOTES_SYSTEM` contains the non-negotiables:

- use only facts stated in the video;
- headings are real topics with true start seconds;
- preserve exact formulas, equations, dates, names, places and numbers;
- standalone bullets, no meta-commentary;
- definitions = term + one-line meaning from the video;
- formulas belong in `formulas`, not buried in prose;
- 1–3 “Yaad Rakho” memory hooks grounded in the content;
- one “Exam Tip” only when it follows from the content;
- tables only for real comparisons;
- valid JSON only;
- mirror the teaching format, and never invent a question or answer.

## Notes prompt

Inputs: language, style, MCQ count, video title/channel, duration.

Rules:

- 4–12 sections in video order, covering the whole video evenly;
- `startTime` is an integer second pointing at real content;
- no repeated bullets across sections; omit empty fields;
- short style: 3–6 crisp bullets per section;
- detailed style: 6–12 complete facts per section;
- `questions` 1–4 pairs only when the video actually asks/solves them;
- summary: 10–15 exam-ready lines in video order;
- exactly the requested MCQs (10/20/30), 4 unique options, one correct answer;
- explanation: two short sentences — why correct, why the closest wrong option is wrong;
- difficulty mix ≈ 30% easy / 50% medium / 20% hard;
- no duplicates, “all of the above”, or trick wording.

Language rules:

- Hindi: natural Devanagari, technical terms transliterated where natural, formulas and
  names exactly as in the video;
- English: simple exam English for an Indian student;
- Hinglish: Roman-script Hindi + common English technical words, **no Devanagari**.

## Normalization (defence in depth)

Prompts can fail; `schema.ts` enforces the contract before anything is stored:

- strips markdown emphasis/backticks, leading bullets, collapses whitespace;
- clamps every timestamp to `[0, duration]`;
- drops sections without a heading and without points or questions;
- caps points, definitions, formulas, tables, Q&A pairs;
- tables need ≥2 headers and ≥1 non-empty row; rows are trimmed/padded to header count;
- merges duplicate headings, sorts by timestamp, caps the list at 30 sections;
- summary capped at 15 lines, padded toward 12 from real section content;
- MCQs: 4 non-empty unique options, integer `correctIndex` 0–3, unique question text,
  fallback explanation, normalized difficulty;
- `assertNotes` refuses to save a note without sections, summary, MCQs or overview.

The app displays the actual number of MCQs returned; it does not silently pad a short set.
If the model stops at the token limit (`MAX_TOKENS`) and JSON is truncated, the user gets a
clear “try a shorter video” error.

## Tuning knobs

| Knob | Where | Effect |
| --- | --- | --- |
| `temperature` | `gemini.ts` | 0.35 default; lower = more literal notes |
| `maxOutputTokens` | `gemini.ts` | 32768; raise only if the model supports it |
| `maxPoints` | `schema.ts` | 8 short / 14 detailed after normalization |
| model | Profile → AI settings | Flash for speed/cost, Pro for quality |
| language/style rules | `prompts.ts` | tone, length, script |
| response schema | `prompts.ts` | shape of the JSON |

Change one knob at a time and re-run the live checklist in [TESTING.md](TESTING.md).

## Known failure modes and fixes

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `API_KEY_INVALID` | wrong/expired key, or key not enabled for Generative Language API | re-copy from AI Studio; run **Test** |
| `429` | free-tier rate limit | wait, use a shorter video, or reduce MCQ count |
| Sections cluster at the start | long video, model summarising early content | try a shorter video; Pro model; check timestamps manually |
| Generic bullets | video mostly music/slides or no speech | use a lecture with spoken content |
| Timestamps slightly off | model rounding / auto captions | acceptable drift; headings still land near the topic |
| Duplicate MCQs | model repetition | normalizer drops exact duplicates; tighten wording if it persists |
| Fewer MCQs than requested | strict validation or token limit | request fewer MCQs or use Pro |
| Hindi text in Hinglish notes | language rule too weak | keep the explicit “Do NOT use Devanagari” line and example |
| JSON parse error | truncated output | shorter video, fewer MCQs, or higher token budget |
| Safety block | video content flagged | error explains the block; try another video |

## Changing prompts safely

1. Edit `apps/web/src/lib/ai/prompts.ts` only.
2. Run `pnpm typecheck && pnpm test`.
3. Generate one real video with a fresh option combination and inspect notes, timestamps,
   Q&A, summary and MCQs.
4. Check Hindi, English and Hinglish at least once.
5. Update this document with the intent of the change.
