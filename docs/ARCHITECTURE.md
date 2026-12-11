# Architecture

NoteTube AI is a single-page React app. All persistent state and all AI work happen on the
device. The only network calls are YouTube page/oEmbed metadata, thumbnail images, the
embedded YouTube player, and requests to Google Gemini made with the user's own key.

```
┌────────────────────────────── Device (phone / browser) ──────────────────────────────┐
│                                                                             │
│  React screens ── TanStack Query ── lib/api.ts ── lib/localdb.ts (IndexedDB)  │
│                                          │                  │                │
│                                          │                  └─ localStorage  │
│                                          │                     fallback      │
│                                          ├── lib/gemini.ts ── fetch ──► Google │
│                                          │   (user key, YouTube file_uri)     │
│                                          └── demo job simulation              │
│                                                                             │
│  /print/:id ── window.print()  (web)                                        │
│             └─ NotePrint native plugin ── Android PrintManager → Save PDF   │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Files

| File | Responsibility |
| --- | --- |
| `src/lib/api.ts` | Public data API: meta, generation jobs, notes CRUD, attempts, stats, reset |
| `src/lib/localdb.ts` | IndexedDB key/value store; localStorage fallback; legacy migration |
| `src/lib/settings.ts` | Zustand persist store for `apiKey` + `model` |
| `src/lib/gemini.ts` | Model discovery, key validation, `generateContent` request, error mapping |
| `src/lib/ai/prompts.ts` | System prompt, user prompt, JSON response schema |
| `src/lib/ai/schema.ts` | Sanitizer/normalizer and `NotesData` validation |
| `src/lib/types.ts` | `NotesData`, `NoteRecord`, `Job`, `Attempt`, `AppError` |
| `src/lib/print.ts` | Native print bridge call, browser `window.print()` fallback |
| `android/.../NotePrintPlugin.java` | `PrintManager` + `WebView.createPrintDocumentAdapter` |
| `src/screens/Print.tsx` + `src/styles/print.css` | A4 print layout |

## Storage

`localdb` uses one IndexedDB database (`notetube-device`, object store `kv`) with these
keys:

- `notes` — `NoteRecord[]`
- `jobs` — last 30 job snapshots
- `attempts` — MCQ attempts
- `usage` — `{ day, count }` informational counter (no paywall)
- `seeded` — demo seed flag
- `migrated.v2` — legacy migration flag

If IndexedDB is unavailable the same keys are written under `nt.local.`. Settings use
zustand's `persist` under `notetube.device`, so the key survives restarts but is cleared by
**Erase all data**.

## Generation

1. `Home` parses the URL and calls `api.getMeta`. With a key it uses YouTube oEmbed for
   title/channel; without a key it returns the demo metadata.
2. `api.startGeneration` returns a cached note if language/style/MCQ count match, otherwise
   creates a job:
   - **No key** → `mode: 'demo'`, a 9-second simulated job. Polling `getJob` advances the
     stage and writes the demo note when finished.
   - **Key present** → `mode: 'live'`, `runLiveJob` starts immediately in the page.
3. The Gemini request is one `POST /v1beta/models/<model>:generateContent` call with:
   - `systemInstruction` — the topper-notes rules
   - `contents[0].parts` — `file_data.file_uri` (the YouTube URL) + the task prompt
   - `generationConfig` — JSON mime type + response schema
4. The response is parsed, sanitized (`normalizeGeneratedNotes`) and written to `notes`.
   Job progress is persisted so the Processing screen can poll.
5. Closing the page kills the in-flight request. On the next `getJob` a stale `running`
   job becomes an error with a retry action instead of spinning forever.

Auth header strategy: `AQ…` and `AIza…` keys go in `x-goog-api-key`. If Google rejects the
key header, the client retries once with `Authorization: Bearer` for OAuth tokens. The key
is never placed in a URL.

## Notes contract

`NotesData` (schema version 1) contains:

- `videoId`, `title`, `channel`, `thumbnail`, `durationSec`, `language`, `style`
- `overview`, `sections[]`, `summary[10..15]`, `mcqs[]`
- section extras: `questions` (video Q&A), `definitions`, `formulas`, `yaadRakho`,
  `examTip`, `tables`
- each MCQ: 4 options, one `correctIndex`, 2-line `explanation`, `timestamp`,
  optional `difficulty`

The sanitizer drops empty/invalid items, deduplicates, clamps timestamps, merges repeated
headings, and refuses to save notes with no sections, summary or MCQs.

## PDF path

- `Notes` → **PDF** navigates to `/print/:id`.
- The print route renders the full handout, then calls `savePdf()`.
- Web: `window.print()`; the user picks **Save as PDF**.
- Android: `NotePrintPlugin` opens `PrintManager` with A4, 600 dpi, no margins, using the
  WebView print adapter. The system dialog offers **Save as PDF**.
- The print CSS hides app chrome, forces white background, and preserves `@page` A4 sizing.
  Devanagari shaping comes from the bundled fonts; link annotations depend on the Android
  print implementation.

## Why no server

The product decision is data locality: notes and keys must not leave the phone. Gemini
accepts YouTube URLs directly, so the earlier transcript + chunk + Edge Function pipeline
is unnecessary. The `supabase/` folder is the old prototype and is not imported by the app.
