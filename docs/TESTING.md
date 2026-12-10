# Testing

Two paths:

- **Mock mode** — no keys, deterministic, covers every screen and the full job lifecycle.
- **Live mode** — real Supabase + AI, covers transcripts, long videos, quota and PDF.

Run both before a release. The mock suite proves the UI contract; the live suite proves
the backend.

## 1. Static checks

```bash
pnpm install --frozen-lockfile
pnpm test                       # Vitest: URL parsing, time formatting, mock API contract
pnpm typecheck                  # tsc --noEmit in apps/web
pnpm build                      # typecheck + vite production build
```

Expected: 16 tests pass, then exit 0. The build stays under the configured 900 kB chunk
warning limit; the main JS bundle is React + Supabase + player.

Edge Functions (Deno 2.x):

```bash
cd supabase/functions
for f in */index.ts; do
  deno check --no-config --node-modules-dir=auto "$f" || exit 1
done
```

Expected: every function prints `Check …` with no errors. `--node-modules-dir=auto` is
required because the functions import `npm:` specifiers and the repo is a pnpm workspace;
Deno does not read `pnpm-workspace.yaml`.

## 2. Mock mode checklist

```bash
pnpm dev
# http://localhost:5173
```

No Supabase env is needed; the app uses localStorage because the URL/key are empty. You
can also force it with `VITE_USE_MOCKS=1`.

### First run

- [ ] Home opens without a login wall; quota pill shows `3 / 3` (or the mock equivalent).
- [ ] Hindi is the default UI; theme follows the system; the language toggle switches
      Hindi/English copy without a reload.
- [ ] Pasting `https://www.youtube.com/watch?v=sQK3Yr4Sc_k` shows the demo card with
      thumbnail, title, channel and duration.
- [ ] **Try demo** loads the same video.
- [ ] Invalid text (`hello`, `youtube.com/watch?v=`) shows a localized inline error and no
      request is made.

### Generate → notes

- [ ] Start with Hinglish + detailed + 10 MCQs.
- [ ] Processing shows stage text and progress; the UI stays responsive.
- [ ] Notes shows: overview, sections in video order, timestamps, bullets, definition boxes,
      formula boxes, Yaad Rakho, Exam Tip, tables where present, Quick Revision with 12
      lines, and the “Verify with video” note.
- [ ] Tapping a heading timestamp seeks the embedded player; the player stays mounted.
- [ ] Language/style/MCQ options produce visibly different demo output.
- [ ] Closing and reopening the Processing URL resumes the mock job (state is persisted).

### Practice → result

- [ ] Practice shows one question at a time, 4 options, progress and a timer toggle.
- [ ] Selecting an option locks it; feedback shows correct/wrong + explanation + timestamp.
- [ ] Tapping the timestamp seeks the video.
- [ ] Finishing shows Result with score, accuracy and per-question review.
- [ ] “Retry wrong” creates a new attempt with only the wrong questions.
- [ ] Attempt history appears in Profile/Library as designed.

### Library, auth, PDF

- [ ] Library lists the generated note plus the seeded demo note
      (`mock_seed_photosynthesis`); search filters by title/channel.
- [ ] Delete removes the note and its cards update.
- [ ] Auth screen explains the anonymous session and offers Google/email (mock is inert but
      must not crash).
- [ ] Profile shows stats, quota, theme/language controls, and the mock reset action.
- [ ] Notes → Download PDF opens the print route `/print/:id` in mock mode; the print CSS
      hides navigation and keeps timestamps readable.
- [ ] Reloading keeps notes, attempts, quota and preferences.

### Reset

Profile → reset demo data clears only NoteTube keys (notes, attempts, jobs, quota,
preferences/seeded flag) and reseeds the demo. Confirm the app returns to first-run state.

## 3. PDF validation (server renderer)

Server PDFs need the Edge Function, but the renderer can be exercised directly with Deno:

```bash
cd /tmp && mkdir -p pdfprobe && cd pdfprobe
# write a probe that imports _shared/pdf.ts + types.ts with realistic Hindi notes
deno run --allow-read --allow-write --allow-env --allow-net probe.ts
```

Probe content should include:

- 7+ sections with 4–6 bullets each, definitions, formulas, Yaad Rakho, Exam Tip, and one
  multi-row table;
- 10 MCQs with long options and explanations;
- 10–15 summary lines.

Inspect:

```bash
pdfinfo out.pdf | grep -E "Pages|Page size"     # A4, expected page count
pdftotext -layout out.pdf out.txt               # search headings/answers
pdftoppm -png -r 80 out.pdf page                 # visual check
strings out.pdf | grep -o "https://youtu.be/.*?t=[0-9]*" | sort -u
```

Checklist:

- [ ] A4 portrait; no blank pages; footer page numbers sequential.
- [ ] Cover is a clean AkashNiti-style handout: red title + blue double underline, QR watch
      box, overview, chapter index with dotted leaders/timestamp pills, how-to steps.
- [ ] All pages are white with a faint diagonal watermark; no ruled paper or red margin.
- [ ] Coloured section headings, wavy underlines, arrow bullets and tinted boxes match the
      reference; timestamp pills are red and clickable.
- [ ] Devanagari shaping correct (conjuncts, matras); Latin text unaffected.
- [ ] Subscripts/superscripts (H₂O, C₆H₁₂O₆) keep their digits; arrows, ▶, ✓, ✗ render as
      glyphs, never boxes.
- [ ] Headings never orphaned at the bottom of a page.
- [ ] Tables repeat their header row when split; cells wrap without overlap.
- [ ] Definition/formula/Yaad Rakho/Exam Tip boxes never split awkwardly.
- [ ] MCQ options wrap; explanations stay with their question; answer key grid aligns.
- [ ] Timestamps are clickable link annotations (`?t=` seconds) in notes **and** MCQs.
- [ ] Hindi, English and Hinglish variants all render; Hinglish has no Devanagari.

The renderer is intentionally defensive: `hasGlyphForCodePoint` drops unsupported
characters, so a font gap must never produce tofu. If a symbol disappears, add its range to
the font merge (see `supabase/functions/_shared/fonts/README.md`).

## 4. Live mode setup

Prerequisites: Supabase project, migration applied, anonymous sign-ins and manual identity
linking enabled, functions deployed, `GEMINI_API_KEY`, `APP_ORIGIN`, `CRON_SECRET` set,
`apps/web/.env` pointing at the project. Full steps: [SETUP.md](SETUP.md).

Use a captioned public lecture (5–20 min) for the first pass, then a 2–3 hour lecture.

### Metadata and validation

- [ ] Valid public video → title/channel/duration/thumbnail; captions status is truthful.
- [ ] Shorts, `youtu.be/...`, `watch?v=...&t=...`, embeds and bare ids all parse.
- [ ] Non-YouTube URL → localized `NOT_YOUTUBE`; no quota consumed.
- [ ] Deleted/private video → `PRIVATE_VIDEO` or `UNAVAILABLE`; no job, no quota.
- [ ] Live stream → `LIVE_STREAM`; no job, no quota.
- [ ] Age-restricted video → friendly `UNAVAILABLE`/`PRIVATE_VIDEO` (never a raw stack).
- [ ] Video without captions + Gemini configured → completes with
      `transcriptSource: "gemini"`.
- [ ] Video without captions + non-Gemini provider → `NO_TRANSCRIPT`, quota refunded.

### Generation

- [ ] `generate-start` returns `jobId` on a miss and `notesId` on a cache hit.
- [ ] Starting the same options twice while running returns the same `jobId` (no duplicate
      job, no second quota charge).
- [ ] Processing advances transcript → notes → summary → MCQs without a 150 s timeout.
- [ ] Refreshing Processing resumes; the job is not restarted.
- [ ] Cancel mid-job → `cancelled`, quota refunded once, Library unchanged.
- [ ] Two tabs ticking the same job do not corrupt chunks (lock lease).
- [ ] After the tab is closed, the cron worker finishes the job (if configured).

### Notes quality

- [ ] Overview is 2–3 sentences and matches the video.
- [ ] Section order matches the lecture; timestamps seek to the right moment.
- [ ] Bullets are standalone and contain no “the teacher says” filler.
- [ ] Definitions/formulas/dates/names are exact; spot-check 5 facts against the video.
- [ ] Yaad Rakho is grounded; Exam Tip is useful; tables only where the video compares.
- [ ] Quick Revision has 10–15 lines and covers the whole video, not just the start.
- [ ] Hindi uses Devanagari; Hinglish uses Roman script; English is simple.
- [ ] No invented facts in a 2-minute spot check.

### MCQs

- [ ] 10/20/30 questions requested; at least 80% survive normalization, and the UI shows
      the actual count.
- [ ] Each has 4 unique options and exactly one correct answer.
- [ ] Correct index is distributed (not always B).
- [ ] Explanations are 2 lines and explain the closest wrong option.
- [ ] Timestamps point at the section that teaches the answer.
- [ ] Difficulty mix is roughly 30/50/20; coverage spans the video.
- [ ] No duplicates or near-duplicates; no “all of the above”.
- [ ] Answers can be verified from the notes alone.

### Quota

- [ ] First 3 generations succeed; the 4th returns `QUOTA_EXCEEDED` with Hindi/English copy.
- [ ] Cache hits do not increment `usage_daily`.
- [ ] A failed job before notes refunds the unit; a completed note does not.
- [ ] Quota resets at UTC midnight (change the `usage_daily.day` row to test).
- [ ] SQL sanity:
  ```sql
  select * from usage_daily order by day desc limit 20;
  select id, status, stage, progress, error_code, quota_refunded from jobs order by created_at desc limit 20;
  ```

### PDF

- [ ] Download returns a signed URL; the file downloads with a readable name.
- [ ] Same note revision reuses the cached PDF; editing regenerates it.
- [ ] PDF matches the notes (sections, summary, MCQs, answer key).
- [ ] Clickable timestamps open YouTube at the right second.
- [ ] Devanagari/symbols render; no blank or duplicate pages.
- [ ] PDF failure falls back to `/print/:id` with a localized message.
- [ ] A second user cannot fetch the first user's PDF (ownership check).

### Auth and library

- [ ] Fresh browser → anonymous session, notes saved, quota per user.
- [ ] Google upgrade (manual linking enabled) keeps the same user id and existing notes.
- [ ] Email upgrade (`updateUser`) confirmation lands on `/auth/callback`, keeps notes, and
      the profile shows the new email.
- [ ] A Google account already linked elsewhere returns to `/auth` with the localized
      "already linked" message.
- [ ] Sign out → new anonymous session; old notes are not visible.
- [ ] Library search/filter/delete works against Supabase; reload persists.
- [ ] Attempts save and reload; “retry wrong” stores a new attempt.

## 5. Edge-case matrix

| Case | Expected |
| --- | --- |
| Empty/invalid input | inline validation, no function call |
| Non-YouTube URL | `NOT_YOUTUBE`, no quota |
| Private/deleted video | `PRIVATE_VIDEO` / `UNAVAILABLE`, no job |
| Live stream | `LIVE_STREAM`, no job |
| No captions, Gemini on | Gemini transcript, `transcriptSource: gemini` |
| No captions, Gemini off | `NO_TRANSCRIPT`, quota refunded |
| 2–3 hour video | multiple chunks, resumable, cron finishes after tab close |
| AI 429 | `RATE_LIMITED`, retryable message; job retries up to 3 |
| AI malformed JSON | `AI_FAILED` after retries; quota refunded |
| Summary call fails | job completes with fallback overview/summary |
| Token/notes truncation | `assertNotes` blocks a broken note |
| 4th generation of the day | `QUOTA_EXCEEDED`, localized |
| Offline | banner; cached screens readable; writes fail gracefully |
| Duplicate start | same active job or cache hit |
| Cancel | refund once, terminal state |
| PDF render failure | `PDF_FAILED` → print route |
| Anonymous auth disabled | auth prompt, no crash loop |

## 6. Mobile / PWA / accessibility

- [ ] 360×640, 390×844 and 430×932: no horizontal scroll; bottom nav clears safe areas.
- [ ] Touch targets ≥ 44 px; sticky controls do not cover content.
- [ ] Light/dark/system all readable; accent color consistent.
- [ ] Keyboard: focus rings visible; sheets/dialogs trap focus and close on Escape.
- [ ] Screen reader: buttons/links have names; headings are ordered; status messages use
      `role="status"`.
- [ ] Reduced motion: transitions respect `prefers-reduced-motion`.
- [ ] Install prompt/manifest works; offline banner appears and clears.
- [ ] Production service worker registers; dev does not.

## 7. Security checks

- [ ] Browser bundle contains no AI key, service-role key or `CRON_SECRET`.
- [ ] `notes`/`attempts` queries only return the caller's rows (test with two users).
- [ ] `pdf` rejects another user's `notesId`.
- [ ] `cron-worker` returns 401 without the secret and 500 when unset.
- [ ] `APP_ORIGIN` is the exact production origin; CORS fails from another origin.
- [ ] RLS enabled on every public table; `videos`/`notes_cache`/`job_chunks` unreadable by
      the anon key.
- [ ] Storage bucket `pdfs` is private; signed URLs expire.

## 8. Release checklist

1. `pnpm typecheck && pnpm build`.
2. `deno check` every function.
3. Mock checklist pass.
4. Live checklist on one short captioned video.
5. Live checklist on one long video (cron worker on).
6. Hindi + English + Hinglish notes and PDFs.
7. Quota exhaustion + refund.
8. Security checks (two-user isolation, cron secret, no leaked keys).
9. Bump the service worker cache name and redeploy the frontend.
10. Smoke-test the production URL in a private window.
