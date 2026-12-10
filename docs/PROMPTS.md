# Prompt design

All prompts live in `supabase/functions/_shared/prompts.ts`. They are code: change them
deliberately, test the output, and record the change here.

## Principles

1. **Source-only.** The transcript is the only allowed source of facts. No outside
   knowledge, no invented examples, numbers, names or dates.
2. **Real timestamps.** Every heading and MCQ carries the true second in the video where
   the topic is taught. Timestamps are integers, never clock strings, in model output.
3. **Exam usefulness over prose.** Bullets are self-contained facts a student can revise
   without rewatching. No “the teacher says” filler.
4. **Strict JSON.** One shape per call. No markdown, comments or trailing text. The
   parser is lenient about fences but strict about the resulting structure.
5. **One job per prompt.** Notes chunks, overview/summary, and MCQs are separate calls so
   a failure can be retried or degraded without losing the whole job.
6. **Language is explicit.** Hindi (Devanagari), English, or Hinglish (Roman script) is
   selected by the user and repeated in every prompt.

## Call map

| Call | Builder | Model secret | Output |
| --- | --- | --- | --- |
| Notes chunk | `notesChunkPrompt` + `NOTES_SYSTEM` | `AI_MODEL_NOTES` | `{ sections, revision }` |
| Overview + revision | `summaryPrompt` | `AI_MODEL_NOTES` | `{ overview, summary }` |
| MCQs | `mcqPrompt` | `AI_MODEL_MCQ` → notes model | `{ mcqs }` |
| Transcript (no captions) | inline `TRANSCRIPT_PROMPT` | `AI_MODEL_TRANSCRIPT` | `{ segments }` |

## Notes system prompt

`NOTES_SYSTEM` is prepended to every notes chunk. The non-negotiables:

- use only supplied transcript facts;
- headings are real topics with true start seconds;
- preserve exact formulas, equations, dates, names, places and numbers;
- standalone bullets, no meta-commentary;
- definitions = term + one-line meaning from the video;
- formulas belong in `formulas`, not buried in prose;
- 1–3 “Yaad Rakho” memory hooks, grounded in the content;
- one “Exam Tip” only when it follows from the content;
- tables only for real comparisons;
- valid JSON only.

## Notes chunk prompt

Inputs: language, style, video title/channel, chunk index/count, chunk start/end, and the
timestamped transcript slice.

Rules in the prompt:

- 1–3 sections in video order; omit empty arrays/fields;
- `startTime` is an integer second inside the chunk window;
- 2–4 `revision` lines for the summary stage;
- no repeated bullets across sections;
- language/style rules:
  - Hindi: natural Devanagari, technical terms transliterated where natural, formulas and
    names exactly as in the video;
  - English: simple exam English for an Indian student;
  - Hinglish: Roman-script Hindi + common English technical words, **no Devanagari**;
  - short style: 3–6 crisp bullets per section;
  - detailed style: 6–12 complete facts per section.

Why one chunk per call: output stays under the token budget, timestamps stay local to the
slice, and a failed slice retries without redoing the lecture. `mergeSections()` stitches
headings that repeat across boundaries (for example a topic that continues after a chunk
cut) and sorts by timestamp.

## Summary prompt

Inputs: merged headings + up to 8 points per section, revision lines from every chunk, and
the real duration.

Output:

```json
{ "overview": "2–3 sentences", "summary": ["10–15 lines"] }
```

Rules: cover the whole video evenly; each line is one exam-ready fact (≤ ~22 words); no new
facts; no “in this video” filler. If the call fails, the pipeline degrades gracefully:
`normalizeOverviewSummary` builds the overview from the first headings and fills the
revision block from section bullets/definitions/formulas. The job still completes.

## MCQ prompt

Inputs: requested count (10/20/30), language, title, duration, and every section's points,
definitions and formulas. The prompt demands:

- exactly the requested count, answerable **only** from the notes;
- exactly 4 unique options and one correct answer, with the correct index shuffled;
- a 2-line explanation (~35 words): why correct and why the closest wrong option is wrong;
- `timestamp` = the section timestamp where the answer is taught;
- mixed difficulty ≈ 30% easy / 50% medium / 20% hard;
- even coverage of the video, no clustering at the start;
- no duplicates, near-duplicates, “all of the above” or trick wording;
- exact names, numbers, formulas and dates; no invented facts.

## Normalization (defence in depth)

Prompts can fail; `_shared/schema.ts` enforces the contract before anything is stored:

- strips markdown emphasis/backticks, leading bullets, collapses whitespace;
- clamps every timestamp to `[0, duration]`;
- drops sections without headings or points; caps points, definitions, formulas, tables;
- tables need ≥2 headers and ≥1 non-empty row; rows are trimmed/padded to header count;
- merges duplicate headings across chunks, caps the final list at 30 sections;
- summary capped at 15 lines, padded to at least 10 from real section content;
- MCQs: 4 non-empty unique options, integer `correctIndex` 0–3, unique question text,
  2-sentence fallback explanation, normalized difficulty;
- `assertNotes` refuses to save a note without sections, summary, MCQs or overview.

The pipeline fails with `AI_FAILED` when fewer than 80% of the requested MCQs survive
(at least 5), so a 30-question request never becomes a five-question practice set. The UI
always displays the actual number of questions.

## Transcript extraction prompt

Only used when captions are unavailable and Gemini is configured. It asks for:

```json
{ "segments": [{ "start": "mm:ss", "end": "mm:ss", "text": "…" }] }
```

Coverage is first word to last word, 20–40 s per segment, real timestamps, facts preserved,
original language kept, no summary or commentary. `clockToSeconds()` accepts `h:mm:ss`,
`mm:ss` and numeric seconds, then segments are normalized to `{start, end, text}`.

The request uses a `file_data` part with sibling `video_metadata.content_layers:
["TRANSCRIPT"]`; if an older API surface rejects that field, the code retries once with a
plain `file_data` part.

## Tuning knobs

| Knob | Where | Effect |
| --- | --- | --- |
| `TARGET_CHUNK_SECONDS` / `MAX_CHUNK_SECONDS` | `chunk.ts` | more chunks = more AI calls but smaller prompts |
| `MAX_CHUNK_CHARS` | `chunk.ts` | caps transcript size per call |
| `maxTokens` | `pipeline.ts` | 8192 notes, 4096 summary, 7000 MCQs |
| `temperature` | `pipeline.ts` | 0.35 notes, 0.3 summary, 0.4 MCQs, 0.1 transcript |
| `maxPoints` | `pipeline.ts` | 8 short / 24 detailed after normalization |
| model secrets | Supabase secrets | route notes/MCQ/transcript to different models |
| language/style rules | `prompts.ts` | tone, length, script |

Change one knob at a time and re-run the live checklist in [TESTING.md](TESTING.md).

## Known failure modes and fixes

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Sections cluster at the start | model ignoring chunk scope | tighten “startTime between X and Y”, raise temperature slightly, inspect chunk boundaries |
| Generic bullets | transcript too small / captions missing | check `transcriptSource`; verify captions; use Gemini transcript layer |
| Timestamps slightly off | ASR caption drift | prefer manual captions; keep heading timestamps, don’t over-correct |
| Duplicate MCQs | model repetition | the normalizer drops exact duplicates; tighten the “no near-duplicates” rule if needed |
| Fewer MCQs than requested | strict normalization or token limit | raise `maxTokens`, simplify long stems, check logs for dropped reasons |
| Hindi text in Hinglish notes | language rule too weak | keep the explicit “Do NOT use Devanagari” line and the example |
| Mixed scripts in one note | chunk boundary language drift | language rules are repeated in every chunk prompt; keep them identical |
| Summary invents facts | summary prompt given too little outline | it only sees section points + revision lines; never give it the raw transcript |

## Changing prompts safely

1. Edit `prompts.ts` only.
2. Run `deno check --no-config --node-modules-dir=auto supabase/functions/generate-tick/index.ts`.
3. Regenerate one cached video with a fresh option combination (cache key includes language,
   style and MCQ count) and inspect notes, timestamps, summary and MCQs.
4. Check Hindi, English and Hinglish at least once.
5. Update this document with the intent of the change.
