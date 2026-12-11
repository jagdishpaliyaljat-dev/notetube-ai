# Setup

NoteTube AI is local-only: no Supabase project, no server and no environment variables.
You can run the full app with just Node and a browser.

## 1. Prerequisites

- Node.js 20+ (tested on 26)
- pnpm (`corepack enable` uses the version pinned in `package.json`)
- Optional: a free Gemini API key from
  [Google AI Studio](https://aistudio.google.com/app/apikey) for real generation

```bash
git clone <your-repo> notetube-ai
cd notetube-ai
pnpm install
```

## 2. Run

```bash
pnpm dev
# http://localhost:5173
```

No `.env` is required. `.env.example` is intentionally empty; the app does not read
`VITE_SUPABASE_*` any more.

## 3. Demo mode (no key)

Until a key is added the app stays in demo mode:

- The seeded note `mock_seed_photosynthesis` is stored on first launch.
- The demo video is `sQK3Yr4Sc_k` (Photosynthesis — Crash Course Biology #8).
- Pasting any link previews the demo lecture and simulates the Processing stages.
- Library, search, MCQ practice, results and the print route all work.

Tap **Try demo** on Home, or paste
`https://www.youtube.com/watch?v=sQK3Yr4Sc_k`.

## 4. Add your Gemini key

1. Open **Profile → AI settings**.
2. Tap **Add key** and paste a key from Google AI Studio.
3. Tap **Test** to verify it against `GET /v1beta/models`.
4. Pick a model (`gemini-3.5-flash` is the default).

Supported key formats:

- `AIza…` — classic AI Studio traffic key
- `AQ…` — new AI Studio authentication key
- OAuth access tokens — retried automatically with a bearer header

The key is stored in the device's local storage and is sent only to
`generativelanguage.googleapis.com`.

## 5. Where data lives

| Data | Store |
| --- | --- |
| Notes, jobs, attempts, usage | IndexedDB `notetube-device`, key `kv` |
| Fallback (old WebView, private mode) | `localStorage` keys prefixed `nt.local.` |
| Settings + API key | `localStorage` key `notetube.device` (zustand persist) |

Legacy `nt.mock.*` keys are migrated once on first launch. **Profile → Erase all data**
clears both stores and the key.

> Uninstalling the APK removes the WebView storage too. Export important notes as PDF
> first.

## 6. Checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

Expected: typecheck clean, 22 Vitest tests pass, production build under the chunk warning
limit.

## 7. Android

The APK is built only in GitHub Actions (`.github/workflows/android.yml`) because it needs
JDK 21 + Android SDK 37.

```bash
pnpm build
cd apps/web
pnpm exec cap sync android
cd android
./gradlew assembleDebug
```

See [DEPLOY.md](DEPLOY.md) for the release flow and [TESTING.md](TESTING.md) for the
device checklist.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `API key not valid` | Re-copy the key in AI Studio; run **Test** in Profile. |
| `429` / rate limited | The free tier has per-minute and per-day limits; wait or try a shorter video. |
| Empty notes / JSON error | The video may be too long or have no spoken content; try a shorter lecture. |
| PDF button does nothing on Android | Make sure the APK contains `NotePrintPlugin` (rebuild via Actions). |
| Data disappeared | Clearing app storage / uninstalling removes local data; there is no cloud backup. |
