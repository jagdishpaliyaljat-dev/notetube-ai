# NoteTube AI

Paste a YouTube link → get **topper-style study notes** with clickable timestamps, a
quick-revision block, MCQ practice, and a downloadable A4 PDF. Built mobile-first with a
Hindi / English UI and Hindi / English / Hinglish notes.

The app runs **without any keys** in mock mode, so you can click through the whole
experience before creating a Supabase project or adding an AI key.

## What it does

- **Notes from any public YouTube lecture** — overview, chapter headings with real
  timestamps, bullet points, definition boxes, exact formulas, “Yaad Rakho”, “Exam Tip”,
  tables, and a 10–15 line Quick Revision.
- **Clickable timestamps** — every heading, MCQ and PDF timestamp opens the video at that
  second (`youtu.be/<id>?t=<seconds>`).
- **MCQ practice** — 10 / 20 / 30 questions, mixed difficulty, 2-line explanations and a
  timestamp; answer feedback, score, retry-wrong-only, and attempt history.
- **PDF export** — a clean, colourful A4 study handout (AkashNiti-style) with numbered
  section headings, wavy underlines, red/green arrow bullets, timestamp pills, tinted
  concept boxes, MCQ answer key, checkboxes, page numbers and correct Devanagari shaping
  (bundled Mukta + Noto symbols). A matching browser-print route (`/print/:id`) is the fallback.
- **Library** — every generated note is saved locally (mock) or in Supabase, with search,
  filters and delete.
- **Quota** — 3 free generations per UTC day, enforced in Postgres; quota is refunded when a
  job fails or is cancelled before notes exist.
- **Long videos** — transcript caching + chunked AI generation in resumable background
  “ticks”, so a 2–3 hour lecture does not hit a single Edge Function timeout.
- **Anonymous-first auth** — Supabase anonymous sign-in on first launch, optional Google or
  email upgrade, profile + quota screen.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 5.9, Tailwind CSS 4, React Router 7, TanStack Query, Zustand |
| Backend | Supabase Auth (anonymous + Google/email), Postgres + RLS, private Storage bucket, Edge Functions (Deno) |
| AI | Provider-agnostic layer: Gemini native, OpenRouter, OpenAI or any OpenAI-compatible gateway |
| PDF | `pdfkit` + merged Mukta/Noto fonts inside the Edge Function |
| PWA | Hand-written `public/sw.js` + web manifest, registered in production only |

## Quick start (no keys, mock mode)

```bash
corepack enable
pnpm install
pnpm dev
```

Open `http://localhost:5173`. Because no Supabase env is configured, the app
automatically uses its localStorage mock: demo video, trilingual demo notes, async job
simulation, MCQ scoring, library and print view. You can force this with
`VITE_USE_MOCKS=1`.

Useful demo path: paste `https://www.youtube.com/watch?v=sQK3Yr4Sc_k`, or tap **Try demo**
on the home screen.

## Project status

- **Mock mode:** all screens and flows are implemented and verified (home → metadata card →
  async job → notes → practice → result → retry wrong → library → auth/profile → print).
- **Backend:** schema, RLS, quota RPCs, seven Edge Functions and the PDF renderer are
  implemented; frontend typecheck/build and every `deno check` pass. The PDF renderer was
  probed with long Hindi content (Devanagari, tables, 10 MCQs, clickable timestamps).
- **Live mode:** needs your Supabase project and an AI key. The code path is ready; follow
  [docs/SETUP.md](docs/SETUP.md) and run the live checklist in
  [docs/TESTING.md](docs/TESTING.md).

## Real mode

1. Create a Supabase project and push `supabase/migrations/20261210000000_init.sql`.
2. Set `apps/web/.env`:
   ```bash
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon/publishable key>
   ```
3. Add Edge Function secrets (`GEMINI_API_KEY`, `APP_ORIGIN`, `CRON_SECRET`, …).
4. Deploy the functions, enable anonymous sign-ins and manual identity linking (for the
   guest → Google upgrade).
5. `pnpm build` and host `apps/web/dist`.

Full walkthrough: **[docs/SETUP.md](docs/SETUP.md)** · Production checklist:
**[docs/DEPLOY.md](docs/DEPLOY.md)**.

> Never expose the Gemini/AI key or the Supabase service-role key to the browser. AI calls
> and all job/notes/cache writes happen only inside Edge Functions.

## Android APK

The same Vite build is wrapped with Capacitor in `apps/web/android`. Every push to `main`
builds a debug APK in GitHub Actions. The current APK is attached to the
[latest release](https://github.com/jagdishpaliyaljat-dev/notetube-ai/releases/latest).

Build locally (JDK 21 + Android SDK 37):

```bash
pnpm build
cd apps/web
pnpm exec cap sync android
cd android
./gradlew assembleDebug
# apps/web/android/app/build/outputs/apk/debug/app-debug.apk
```

The debug APK is sideloadable but not Play Store-signed. Build with real
`VITE_SUPABASE_*` values before `pnpm build` to ship live mode; otherwise the APK runs the
full localStorage demo.

## Folder structure

```
.
├── apps/web/                 # React + Vite PWA
│   ├── android/              # Capacitor Android project (debug APK)
│   ├── public/               # manifest, service worker, icons, demo assets
│   └── src/
│       ├── components/       # shared mobile-first UI
│       ├── data/             # demo video + trilingual demo notes
│       ├── lib/              # api contract, types, i18n, YouTube parsing, PDF text
│       ├── screens/          # Home, Processing, Notes, Practice, Result, Library, Auth, Profile, Print
│       ├── store/            # prefs, session, toasts
│       └── styles/           # design tokens + print CSS
├── supabase/
│   ├── config.toml           # local config, per-function verify_jwt
│   ├── migrations/           # schema, RLS, quota RPCs, storage policies
│   └── functions/
│       ├── _shared/          # ai, youtube, pipeline, prompts, schema, chunk, pdf, fonts
│       ├── yt-meta/          # metadata for the confirmation card
│       ├── generate-start/   # cache hit → notesId, else job + quota
│       ├── generate-status/  # job snapshot
│       ├── generate-tick/    # one resumable unit of work
│       ├── generate-cancel/  # cancel + quota refund
│       ├── pdf/              # render + upload PDF, return signed URL
│       └── cron-worker/      # background ticks for closed tabs (secret auth)
├── docs/                     # setup, deploy, architecture, prompts, testing
└── scripts/make-icons.mjs    # dependency-free PWA icon generator
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Vite dev server on `:5173` |
| `pnpm build` | Type-check + production build to `apps/web/dist` |
| `pnpm preview` | Preview the production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Vitest unit tests (YouTube URL parsing, time formatting, mock API contract) |
| `node scripts/make-android-icons.mjs` | Regenerate Android launcher icons after `cap add android` |

## Environment variables

### Frontend (`apps/web/.env`)

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | real mode | Project URL; blank ⇒ mock mode |
| `VITE_SUPABASE_ANON_KEY` | real mode | Publishable/anon key only |
| `VITE_USE_MOCKS` | no | `1` forces mock mode even with Supabase configured |

### Edge Functions (Supabase secrets)

| Variable | Default | Notes |
| --- | --- | --- |
| `AI_PROVIDER` | `gemini` | `gemini`, `openrouter`, `openai`, `openai-compatible` |
| `AI_FALLBACK_PROVIDER` | empty | Tried when the primary provider fails |
| `AI_API_KEY` | empty | Generic key for OpenAI-compatible providers |
| `GEMINI_API_KEY` | empty | Required for native Gemini + YouTube transcript layer |
| `OPENROUTER_API_KEY` | empty | Used when `AI_PROVIDER=openrouter` |
| `AI_MODEL_NOTES` | `gemini-flash-latest` | Notes model |
| `AI_MODEL_MCQ` | falls back to notes model | MCQ model |
| `AI_MODEL_TRANSCRIPT` | notes model | Gemini transcript-layer model |
| `AI_BASE_URL` | provider default | Custom gateway/base URL |
| `APP_ORIGIN` | `*` | Exact frontend origin for CORS in production |
| `CRON_SECRET` | empty | Required by `cron-worker`; generate a long random string |
| `CRON_BATCH_SIZE` | `1` | Jobs per cron invocation (max 3) |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase (and
by `supabase functions serve` locally).

## Documentation

- [docs/SETUP.md](docs/SETUP.md) — local + Supabase + AI setup
- [docs/DEPLOY.md](docs/DEPLOY.md) — production deploy, cron worker, hosting
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — data flow, job stages, schema, security
- [docs/PROMPTS.md](docs/PROMPTS.md) — notes/MCQ prompt design and tuning
- [docs/TESTING.md](docs/TESTING.md) — mock and live test plans, edge cases

## Notes

- TypeScript is pinned to `5.9.3` in `apps/web` because the current 7.x native build fails on
  some Android arm64 environments.
- The mock and the real API share the same contract (`apps/web/src/lib/api.ts`), so swapping
  modes does not change screens.
- YouTube captions are fetched from the watch page / Innertube and normalised to timed
  segments. When captions are unavailable, only Gemini (native `TRANSCRIPT` content layer)
  can provide a transcript; other providers are text-only.
