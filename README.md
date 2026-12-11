# NoteTube AI

Paste a YouTube link → get **topper-style study notes** with clickable timestamps, a
quick-revision block, MCQ practice, and a saveable A4 PDF. Built mobile-first with a
Hindi / English UI and Hindi / English / Hinglish notes.

**Local-only by design.** Notes, attempts, settings and your Gemini API key stay on your
phone. There is no NoteTube account, no cloud database and no server in the middle.

## What it does

- **Notes from any public YouTube lecture** — overview, chapter headings with real
  timestamps, bullet points, definition boxes, exact formulas, “Yaad Rakho”, “Exam Tip”,
  tables, and a 10–15 line Quick Revision.
- **Clickable timestamps** — every heading, MCQ and PDF timestamp opens the video at that
  second (`youtu.be/<id>?t=<seconds>`).
- **MCQ practice** — 10 / 20 / 30 questions, mixed difficulty, 2-line explanations and a
  timestamp; answer feedback, score, retry-wrong-only, and attempt history.
- **PDF export** — a colourful A4 study handout (AkashNiti-style) with numbered section
  headings, wavy underlines, tick bullets, timestamp pills, tinted concept boxes, MCQ
  answer key, page numbers and correct Devanagari shaping. On Android a small native
  bridge opens the system print dialog → **Save as PDF**.
- **Library** — every generated note is saved on the device (IndexedDB, localStorage
  fallback), with search, filters and delete.
- **Your own Gemini key** — added in Profile → AI settings, stored only on the device,
  used directly from the app to watch the video and write notes.
- **Demo mode** — with no key the app shows sample notes and a simulated job so every
  screen can be tried before adding a key.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 5.9, Tailwind CSS 4, React Router 7, TanStack Query, Zustand |
| Storage | IndexedDB (`notetube-device`) with localStorage fallback; no cloud |
| AI | Direct browser → Google Gemini `generateContent` with the user's key |
| PDF | On-device print route (`/print/:id`) + native Android `PrintManager` bridge |
| Android | Capacitor 9, debug-signed sideload APK built in GitHub Actions |
| PWA | Hand-written `public/sw.js` + web manifest, registered in production only |

## Quick start

```bash
corepack enable
pnpm install
pnpm dev
```

Open `http://localhost:5173`. No environment variables are needed. Without a key the app
runs in demo mode; add a free key from
[Google AI Studio](https://aistudio.google.com/app/apikey) in **Profile → AI settings**
to generate real notes. `AQ…` and `AIza…` keys both work.

Useful demo path: paste `https://www.youtube.com/watch?v=sQK3Yr4Sc_k`, or tap **Try demo**
on the home screen.

## Privacy model

- Notes, MCQs, attempts, preferences and the API key are stored in IndexedDB /
  localStorage on the device.
- Generation sends the YouTube URL and your key directly to
  `generativelanguage.googleapis.com`. No NoteTube server or proxy is involved.
- Uninstalling the app or using **Profile → Erase all data** removes everything.
- The key is never committed to the repo and never bundled into the APK.

## Android APK

The Vite build is wrapped with Capacitor in `apps/web/android`. Every push to `main`
builds a debug APK in GitHub Actions. The APK is attached to the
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

The debug APK is sideloadable but not Play Store-signed. Generation and printing work on
the device with the user's own key.

## Folder structure

```
.
├── apps/web/                 # React + Vite PWA
│   ├── android/              # Capacitor Android project (debug APK + print bridge)
│   ├── public/               # manifest, service worker, icons, demo assets
│   └── src/
│       ├── components/       # shared mobile-first UI
│       ├── data/             # demo video + trilingual demo notes
│       ├── lib/
│       │   ├── ai/           # prompts + response schema + sanitizer
│       │   ├── api.ts        # local-only engine (notes, jobs, attempts, stats)
│       │   ├── gemini.ts     # direct Gemini client
│       │   ├── localdb.ts    # IndexedDB / localStorage store
│       │   └── settings.ts   # device settings (API key, model)
│       ├── screens/          # Home, Processing, Notes, Practice, Result, Library, Profile, Print
│       ├── store/            # prefs, toasts
│       └── styles/           # design tokens + print CSS
├── docs/                     # architecture, testing, prompts
├── scripts/                  # icon generators
└── supabase/                 # legacy server prototype, unused by the app
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Vite dev server on `:5173` |
| `pnpm build` | Type-check + production build to `apps/web/dist` |
| `pnpm preview` | Preview the production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Vitest unit tests (URL parsing, formatting, local API contract) |
| `node scripts/make-android-icons.mjs` | Regenerate Android launcher icons |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — local data flow, generation, PDF path
- [docs/TESTING.md](docs/TESTING.md) — test plan and edge cases
- [docs/PROMPTS.md](docs/PROMPTS.md) — notes/MCQ prompt design (client prompts)
- [docs/SETUP.md](docs/SETUP.md) — local setup and API key
- `supabase/` — earlier server prototype, kept for reference; the app never calls it

## Notes

- TypeScript is pinned to `5.9.3` in `apps/web` because newer native builds fail on some
  Android arm64 environments.
- Gemini can watch YouTube URLs directly, so there is no transcript-fetching step. A
  single request returns the whole structured notes JSON.
- The demo and live paths share the same `NotesData` contract, so screens never change.
