# Setup

Two ways to run NoteTube AI:

1. **Mock mode** — no accounts, no keys, everything in `localStorage`. Best for UI work.
2. **Full mode** — Supabase project + an AI key. Required for real videos, transcripts,
   auth and server-rendered PDFs.

## 1. Prerequisites

- Node.js 20+ (tested on 26)
- pnpm 10+ (`corepack enable` uses the version pinned in `package.json`)
- A Supabase project (free tier works) for full mode
- A Gemini API key (or an OpenRouter/OpenAI-compatible key) for full mode
- Optional: Supabase CLI (`npm i -g supabase` or `npx supabase`)

```bash
git clone <your-repo> notetube-ai
cd notetube-ai
pnpm install
```

## 2. Mock mode (no keys)

```bash
pnpm dev
# http://localhost:5173
```

How it behaves:

- If `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are empty, `api.ts` uses its mock
  implementation automatically.
- You can force it with `VITE_USE_MOCKS=1` even when Supabase env is present.
- Notes, attempts and jobs live in `localStorage`. The seeded note id is
  `mock_seed_photosynthesis`; the demo video is `sQK3Yr4Sc_k` (Photosynthesis — Crash Course
  Biology #8).
- Demo generation simulates a 20-MCQ async job through the Processing stages.

Type-check and production build:

```bash
pnpm typecheck
pnpm build
pnpm preview
```

## 3. Create the Supabase project

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Copy the **Project URL** and **anon/publishable key** from Project Settings → API.
3. Link the CLI:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
```

4. Push the schema (creates tables, RLS, quota functions, triggers, private `pdfs` bucket):

```bash
npx supabase db push
```

The migration is `supabase/migrations/20261210000000_init.sql`. It is safe to re-run the
project from scratch; it uses `if not exists` / `drop policy if exists` where possible.

## 4. Auth configuration

### Anonymous sign-ins (required)

The app signs every visitor in anonymously on first boot, then offers Google/email as an
upgrade.

Dashboard → **Authentication → Sign In / Providers → Anonymous sign-ins → Enable**.

For local Supabase this is already set in `supabase/config.toml`
(`enable_anonymous_sign_ins = true`).

### Account upgrades (required for Google)

Guests are upgraded in place, keeping the same `user_id` and therefore their notes:

- **Email** — `updateUser({ email })` sends a confirmation link; opening it turns the guest
  into a permanent email account.
- **Google** — `linkIdentity({ provider: 'google' })` links Google to the same user.

Dashboard → **Authentication → Sign In / Providers → Manual identity linking → Enable**.
Manual linking is off by default. Without it the Google upgrade fails with
`manual_linking_disabled`; email upgrade still works. The local config sets
`enable_manual_linking = true`.

### URL configuration

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:5173` for local, your production origin in production.
- **Redirect URLs**:
  - `http://localhost:5173/auth/callback`
  - `http://127.0.0.1:5173/auth/callback`
  - `https://<your-domain>/auth/callback`

The frontend uses `${origin}/auth/callback` for Google OAuth and for email
confirmation / magic links.

### Google (optional)

1. Create an OAuth client in Google Cloud Console.
2. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Paste the client id/secret in Supabase → Authentication → Providers → Google.
4. Add the `/auth/callback` URLs above to Supabase redirect URLs.

### Email (optional)

For a guest, the email form sends a confirmation link that upgrades the same account. For a
signed-out visitor it sends a magic sign-in link. Both work with Supabase's built-in SMTP,
but it is rate-limited; for production, configure Authentication → Emails → SMTP with your
own provider and keep email confirmations enabled.

## 5. Edge Function secrets

Create `supabase/.env` from the example (never commit it):

```bash
cp supabase/.env.example supabase/.env
```

Minimum for Gemini:

```bash
GEMINI_API_KEY=AIza...
APP_ORIGIN=http://localhost:5173
CRON_SECRET=<long-random-string>
```

Push the secrets to the hosted project:

```bash
npx supabase secrets set --env-file supabase/.env
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically by the platform;
do not add them to the file.

### AI provider variants

**Gemini (recommended, supports the YouTube transcript fallback):**

```bash
AI_PROVIDER=gemini
GEMINI_API_KEY=AIza...
AI_MODEL_NOTES=gemini-flash-latest
```

**OpenRouter (text-only; captions must exist):**

```bash
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=sk-or-...
AI_MODEL_NOTES=google/gemini-2.5-flash
```

**OpenAI / any compatible gateway:**

```bash
AI_PROVIDER=openai-compatible
AI_BASE_URL=https://your-gateway.example.com/v1
AI_API_KEY=...
AI_MODEL_NOTES=your-model
```

Optional: `AI_FALLBACK_PROVIDER`, `AI_MODEL_MCQ`, `AI_MODEL_TRANSCRIPT`, `AI_MODEL`.
See the table in the root README.

## 6. Deploy the functions

```bash
npx supabase functions deploy
```

`supabase/config.toml` sets `verify_jwt = true` for every function except `cron-worker`,
which authenticates with `x-cron-secret`. If you deploy a single function manually, keep
that in mind:

```bash
npx supabase functions deploy yt-meta
npx supabase functions deploy pdf
npx supabase functions deploy cron-worker --no-verify-jwt
```

## 7. Configure the frontend

```bash
cp apps/web/.env.example apps/web/.env
```

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon/publishable key>
# VITE_USE_MOCKS=1   # only if you want to force mocks
```

Restart the dev server:

```bash
pnpm dev
```

You should now get real metadata, generation jobs, library sync and server PDFs. The
anonymous session is created automatically; Profile → upgrade with Google/email is optional.

## 8. Local Supabase (alternative to the hosted project)

Requires Docker.

```bash
npx supabase start
# copy the API URL + anon key from the output, or:
npx supabase status
```

`apps/web/.env`:

```bash
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local anon key>
```

Serve the functions with secrets:

```bash
cp supabase/.env.example supabase/.env   # fill in GEMINI_API_KEY, APP_ORIGIN, CRON_SECRET
npx supabase functions serve --env-file supabase/.env
```

The local config already enables anonymous sign-ins and disables email confirmations.

## 9. Cron worker (optional but recommended)

Clients tick jobs while the Processing tab is open. To continue long videos when the tab is
closed, schedule `cron-worker` every minute with `pg_cron` + `pg_net`. Full SQL and
security notes: [DEPLOY.md](DEPLOY.md#background-worker-pg_cron).

## 10. Verify the setup

1. `curl` the functions or open the app → paste a public YouTube link.
2. Confirm the video card shows the title, channel, duration and captions status.
3. Start generation; the Processing screen should move through
   transcript → notes → summary → MCQs.
4. Open Notes → timestamps seek the embedded player.
5. Practice → answer feedback + score; Library shows the note.
6. Download PDF → signed URL opens an A4 PDF with Devanagari text and clickable timestamps.
7. Check the quota pill after 3 generations (`3 / 3` and a Hindi error message).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| App still shows demo data | `.env` not loaded or `VITE_USE_MOCKS=1`; restart `pnpm dev`. |
| `AUTH_REQUIRED` / anonymous sign-in fails | Enable anonymous sign-ins in Supabase Auth. |
| `AI_FAILED: Gemini API key is missing` | `supabase secrets set` was not run, or the function was not redeployed. |
| CORS error | Set `APP_ORIGIN` to the exact origin (scheme + host + port) and redeploy functions. |
| `NO_TRANSCRIPT` | Video has no captions and the provider cannot read YouTube URLs. Use Gemini or pick a captioned video. |
| PDF fails with font errors | Ensure `supabase/functions/_shared/fonts.ts` is deployed with the function (it is generated, ~1.1 MB). |
| Quota not refunded | Refund only happens for failures before a note exists; completed notes keep the charge. |
| `supabase functions serve` rejects npm imports | Run `deno check --no-config --node-modules-dir=auto` locally, or use the hosted deploy; the Edge Runtime resolves `npm:` specifiers. |
