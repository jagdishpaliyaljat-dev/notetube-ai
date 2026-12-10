# Architecture

NoteTube AI is a single-page React app plus a small Supabase backend. The browser never
calls an AI provider and never sees an AI key; it talks to Edge Functions and, for its own
rows, to Postgres through RLS-protected queries.

```
┌──────────────────────────── Browser (PWA) ────────────────────────────┐
│ Home / Processing / Notes / Practice / Result / Library / Auth / Print │
│ TanStack Query · Zustand (prefs, session, toasts) · React Router 7     │
│ lib/api.ts  ── mock (localStorage)  |  real (Supabase)                 │
└───────────────┬───────────────────────────────┬───────────────────────┘
                │ functions.invoke               │ PostgREST (own rows only)
                ▼                               ▼
┌────────────────────────── Supabase Edge Functions ────────────────────┐
│ yt-meta · generate-start · generate-status · generate-tick            │
│ generate-cancel · pdf · cron-worker                                   │
│ _shared: youtube · ai · prompts · schema · chunk · pipeline · pdf     │
└──────┬───────────────────────────────┬────────────────────────────────┘
       │ service role                  │ fetch
       ▼                               ▼
┌──────────── Postgres ────────────┐   ┌──────────────┐
│ videos · notes_cache · notes     │   │ YouTube      │
│ jobs · job_chunks · attempts     │   │ AI provider  │
│ usage_daily · profiles           │   └──────────────┘
│ RLS + quota RPCs                 │
└──────────────┬───────────────────┘
               │ private bucket
               ▼
          Storage: pdfs/<user>/<notes>-<stamp>.pdf
```

## Frontend

| Path | Responsibility |
| --- | --- |
| `apps/web/src/screens/` | One screen per route: Home, Processing, Notes, Practice, Result, Library, Auth/AuthCallback, Profile, Print |
| `apps/web/src/components/` | Shared mobile-first UI: player, notes renderer, bottom nav, sheets, quota pill, toasts, state views |
| `apps/web/src/lib/api.ts` | The only data contract. Picks mock or real once at module load |
| `apps/web/src/lib/supabase.ts` | Supabase client (PKCE, persisted session) and `appOrigin` |
| `apps/web/src/lib/youtube.ts` | URL parsing + thumbnail helpers, shared with the UI |
| `apps/web/src/store/` | `prefs` (persisted), `session` (anonymous boot/upgrade), `toasts` |
| `apps/web/src/data/demo.ts` | Trilingual demo notes + video used by mock mode |

Routes:

```
/                     Home (paste link, options, recent notes)
/processing/:jobId    live job progress
/notes/:id            notes + embedded player + PDF/print
/practice/:id         MCQ runner
/result/:attemptId    score, review, retry wrong
/library              all notes
/auth                 Google / magic link upgrade
/auth/callback        OAuth + magic-link landing
/profile              account, quota, theme, language, reset mocks
/print/:id            static print-only rendering (PDF fallback)
```

### Mock mode

`apps/web/src/lib/api.ts` exports one `api` object with two implementations:

- **real** — Edge Functions + PostgREST + RPC.
- **mock** — localStorage, a seeded demo note (`mock_seed_photosynthesis`), simulated
  generation jobs, identical inputs/outputs.

Mock mode is selected when `VITE_USE_MOCKS=1` **or** the Supabase URL/key are missing. It
makes UI development, demos and CI independent of keys. Screens never branch on mock mode.

### Anonymous-first session

`store/session.ts` calls `getSession()` on boot. If there is no session it calls
`signInAnonymously()`; if anonymous auth is disabled the app shows the auth prompt instead
of crashing. Upgrades keep the same `user_id`: Google uses `linkIdentity()` (manual
linking must be enabled) and email uses `updateUser({ email })` plus a confirmation link.
Both redirect to `${origin}/auth/callback`, which refreshes the session so the new
non-anonymous token is used. Signing out creates a fresh anonymous session, so the app
remains usable.

## Backend request flows

### 1. Link → metadata

1. Home parses the YouTube URL locally (`lib/youtube.ts`) and rejects non-YouTube input
   before any request.
2. `yt-meta` receives `{url}`, extracts the id on the server again, and calls
   `ensureVideoMeta()`.
3. Meta is cached in `videos` for 7 days. Live streams are rejected. The response carries
   title, channel, thumbnail, duration and `captions: boolean | null`.

### 2. Start generation

```
generate-start
  ├─ ensureVideoMeta(videoId)                 // validate before spending quota
  ├─ findExistingNotes(user, video, options)  // own note → notesId
  │    └─ or copy a global notes_cache row → insert own note → notesId
  ├─ findActiveJob(...)                       // same options running → jobId
  ├─ consume_generation_quota_for(user)        // 3/day UTC; raises QUOTA_EXCEEDED
  └─ insert jobs row (queued, stage=transcript) → jobId
```

A cache hit does not consume quota. An active job is reused rather than duplicated.

### 3. Resumable job pipeline

The client (`Processing` screen) and the optional cron worker both call `runTick(jobId)`.
One tick performs **at most one AI call**, persists its result, releases the lock, and
returns a job snapshot.

```
queued → transcript → notes (1..N chunks) → summary → mcqs → done
                 └── error / cancelled (terminal; quota refunded if no note)
```

| Stage | Work | Progress |
| --- | --- | --- |
| `transcript` | captions fetch or one Gemini transcript call; plan chunks | 8% |
| `notes` | run one pending `job_chunks` row through the notes prompt; repeat per tick | 10–72% |
| `summary` | merge sections, generate overview + Quick Revision (fallback if AI fails) | 74–80% |
| `mcqs` | generate and normalize MCQs, build `NotesData`, upsert note + cache | 100% |

Concurrency and recovery:

- `jobs.locked_at` + a 3-minute lease prevents two workers from processing the same job.
- A tick that dies leaves `locked_at` set; the next tick after 3 minutes can reclaim it.
- Failed chunks retry up to 3 times, then fail the job with `AI_FAILED`.
- Jobs older than 2 hours fail cleanly and refund quota.
- `job_chunks` stores one row per transcript slice with its output, so a later tick does
  not redo finished work.
- `generate-cancel` marks the job cancelled and refunds once; completed notes keep the
  charge.

### 4. PDF

`pdf` verifies the note belongs to the caller, then:

1. Builds the storage path `pdfs/<userId>/<notesId>-<updatedAtMs>.pdf`.
2. Returns a signed URL if that exact revision is already stored.
3. Renders the AkashNiti-style A4 handout with pdfkit and embedded fonts, uploads with the service role.
4. Returns a 1-hour signed URL with a sanitized download filename.

Any render failure returns `PDF_FAILED`; the client falls back to `/print/:id`, which uses
`window.print()` and `styles/print.css`. The PDF function never trusts a client-supplied
user id or note body.

## Transcript strategy

1. Fetch the watch page and read `ytInitialPlayerResponse`.
2. If needed, ask the Innertube player endpoint (Android client) for caption tracks.
3. Pick the best track: manual > ASR > Hindi/English > first available.
4. Fetch `fmt=json3`; fall back to XML, then parse into `{start, end, text}` segments.
5. Cache segments in `videos.transcript` with source `captions`.
6. If no captions exist **and Gemini is configured**, ask Gemini for a timestamped
   transcript using the `TRANSCRIPT` content layer (`videoMetadata.contentLayers`). Older
   API surfaces that reject `video_metadata` get one retry with a plain `file_data` part.
7. If neither works → `NO_TRANSCRIPT`. There is no yt-dlp/Whisper in Edge Functions.

Only native Gemini can read a YouTube URL. OpenRouter/OpenAI-compatible providers are
text-only, so they require captions.

## Chunk planning

`_shared/chunk.ts` turns timestamped segments into AI-sized slices:

- target 8 minutes, hard max 10 minutes, max 9,000 characters, max 36 chunks;
- chunks are contiguous (each end equals the next start) so no speech is skipped;
- each slice is rendered as `[mm:ss] text` lines, preserving real timestamps;
- the transcript stays in `videos`; `job_chunks` only stores plan + output, and the prompt
  slice is rebuilt from cache when needed;
- videos longer than 4 hours are rejected by the planner limit.

This is what keeps a 2–3 hour lecture inside the ~150 s Edge Function limit.

## Data model

| Table | Owner | Purpose |
| --- | --- | --- |
| `profiles` | user (read/update own) | public mirror of `auth.users`, anonymous flag |
| `videos` | service write; signed-in read | global metadata + transcript cache |
| `notes_cache` | service role | global AI output cache `(video, language, style, mcq_count)` |
| `notes` | user (read/delete own), service write | per-user notes JSON; unique on the same key |
| `attempts` | user (insert/read own) | MCQ answers, score, wrong list, duration |
| `jobs` | user (read own), service write | state machine, progress, error, notes id |
| `job_chunks` | service role | resumable slices + partial section output |
| `usage_daily` | user (read own), service write | generations per UTC day; limit 3 |

`notes.content` is the single source of truth for the UI and PDF. Shape:

```json
{
  "schemaVersion": 1,
  "videoId": "…",
  "title": "…",
  "channel": "…",
  "thumbnail": "https://…",
  "durationSec": 795,
  "language": "hi | en | hinglish",
  "style": "detailed | short",
  "overview": "…",
  "sections": [
    {
      "heading": "…",
      "startTime": 123,
      "points": ["…"],
      "definitions": [{ "term": "…", "meaning": "…" }],
      "formulas": [{ "name": "…", "formula": "…", "note": "…" }],
      "yaadRakho": ["…"],
      "examTip": "…",
      "tables": [{ "title": "…", "headers": ["…"], "rows": [["…"]] }]
    }
  ],
  "summary": ["10–15 lines"],
  "mcqs": [
    {
      "question": "…",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 1,
      "explanation": "2 lines",
      "timestamp": 240,
      "difficulty": "easy | medium | hard"
    }
  ],
  "transcriptSource": "captions | gemini",
  "createdAt": "ISO"
}
```

## Caching layers

| Layer | Key | Lifetime | Notes |
| --- | --- | --- | --- |
| Browser query cache | TanStack Query keys | session | notes/library/attempts |
| `videos` meta | `video_id` | 7 days | refreshed by `ensureVideoMeta` |
| `videos` transcript | `video_id` | forever | delete row to refetch |
| `notes_cache` | `video_id + language + style + mcq_count` | forever | copied into a user's `notes` |
| `notes` (per user) | same key | until deleted | unique constraint prevents duplicates |
| PDF storage | `notes_id + updated_at` | until note changes | signed URL regenerated on demand |
| Service worker | app shell only | until cache bump | never caches auth/API responses |

## Security model

- The browser only has the anon/publishable key. RLS restricts every user table to
  `auth.uid()`.
- `notes_cache` and `job_chunks` are service-role only; all writes to `videos`, `jobs`,
  `notes` and `usage_daily` also happen through Edge Functions. `videos` is readable by
  signed-in users; `jobs` and `usage_daily` rows are limited to their owner by RLS.
  Edge Functions validate the caller's JWT with `requireUser()`.
- `notes` can only be selected/deleted by their owner; inserts and updates are denied to
  clients so note content cannot be forged.
- `generate-cancel` and `generate-status` check `user_id` before returning a job.
- The `pdf` function checks note ownership and writes only under the caller's prefix.
- Storage bucket `pdfs` is private; access is via short-lived signed URLs.
- `cron-worker` is not JWT-protected; it compares `x-cron-secret` in constant time and
  fails closed when `CRON_SECRET` is unset.
- `APP_ORIGIN` pins CORS in production.
- AI keys and the service-role key exist only as Edge Function secrets.

## Quota and failure policy

- Free plan: 3 generations per UTC day, consumed atomically in Postgres.
- Cache hits and reused active jobs cost nothing.
- A job that fails before a note exists is refunded exactly once (`quota_refunded` flag).
- A cancelled job before notes is refunded; a completed note is not.
- Quota RPCs: `get_generation_quota()` (authenticated), and
  `consume_generation_quota_for(uuid)` / `refund_generation_quota_for(uuid)` (service role).
- Errors use one envelope and one code set, so the UI can localize every failure:
  `{ ok: false, code, message }` with codes such as `PRIVATE_VIDEO`, `LIVE_STREAM`,
  `NO_TRANSCRIPT`, `QUOTA_EXCEEDED`, `RATE_LIMITED`, `AI_FAILED`.

Known limit: quota is per Supabase user, and anonymous users can obtain a new identity by
clearing browser storage. That is the trade-off of anonymous-first onboarding. If strict
per-person enforcement is required, require an email/Google account before generation or add
edge-level IP rate limiting; both are product decisions, not schema changes.

## PDF internals

- pdfkit + fontkit, buffered in memory (no `createWriteStream` in Edge Functions).
- Fonts are base64 modules (`_shared/fonts.ts`) because the runtime cannot read files.
  Mukta is the clean Devanagari + Latin print face; Noto Sans Symbols/Symbols 2 add
  arrows, ▶, ✓, ✗ and geometric marks.
- A sanitizer checks `hasGlyphForCodePoint` and drops unsupported characters, so no tofu.
- Pages are white with a faint diagonal brand watermark; there is no ruled paper or red
  margin. A header carries brand, QR + current timestamp, date and page number.
- Layout is manual: A4, fixed margins, page headers/footers, section headings kept with
  their first bullet, tables repeat headers, MCQ blocks reserve space for their answer and
  explanation so a question never splits across pages.
- Visual language: coloured section headings with circled numbers and wavy underlines,
  alternating red/green arrow bullets, red timestamp pills, tinted bordered boxes for
  definitions/formulas/Yaad Rakho, `Eg.` MCQs and a checkbox Quick Revision page.
- Timestamps are `youtu.be/<id>?t=<seconds>` link annotations in both notes and MCQs.
- Cover: red title with a blue double underline, QR watch box, overview, chapter index with
  dotted leaders + timestamp pills, how-to steps and an inside-this-PDF grid. No thumbnail.

## PWA and offline

- `public/manifest.webmanifest` + static icons + theme colors.
- `public/sw.js` is hand-written and registered only in production. It precaches the app
  shell and uses runtime caching for same-origin assets; Supabase/function requests always
  go to the network.
- The UI shows an offline banner; cached notes/library remain readable through the query
  cache when the browser has them.
- Bump the cache name in `sw.js` with each release to invalidate old slices.
