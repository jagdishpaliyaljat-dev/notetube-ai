# Deploy

Production checklist for NoteTube AI: Supabase schema + functions, AI secrets, background
worker, frontend hosting and smoke tests.

## 1. Database

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

This applies `supabase/migrations/20261210000000_init.sql`:

- `profiles` + auth triggers
- `videos` (shared transcript cache), `notes_cache`, `notes`
- `attempts` (MCQ history), `jobs`, `job_chunks`, `usage_daily`
- RLS policies for every user table
- quota RPCs (`get_generation_quota`, `consume_generation_quota_for`,
  `refund_generation_quota_for`)
- private `pdfs` bucket + owner-only storage policies

Re-running the migration is safe for the initial schema (`if not exists` /
`drop policy if exists`). For later changes, add new migration files — never edit an
applied migration.

### Verify RLS

The browser uses only the anon key. It can:

- read/update its own `profiles` row
- read/delete its own `notes` (writes happen only in Edge Functions)
- read/insert/delete its own `attempts`
- read its own `jobs` and `usage_daily` rows
- read `videos` metadata/transcript cache
- call `get_generation_quota()` (read-only, auth.uid-scoped)

It cannot read `job_chunks` or `notes_cache`, and cannot insert/update notes, write jobs,
videos or usage rows, or mutate quota directly; those are service-role only.

## 2. Auth

Remote environment:

1. Enable **Anonymous sign-ins**.
2. Enable **Manual identity linking** (required for guest → Google upgrade).
3. Set **Site URL** to the production origin.
4. Add `<origin>/auth/callback` to Redirect URLs (plus localhost for dev).
5. Google provider redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
6. Configure custom SMTP for email confirmation / magic links before real traffic (the
   built-in SMTP is rate-limited).

## 3. Secrets

```bash
npx supabase secrets set --env-file supabase/.env
```

At minimum:

```bash
GEMINI_API_KEY=...
APP_ORIGIN=https://your-domain.example
CRON_SECRET=<long-random>
```

Production notes:

- `APP_ORIGIN` must be the exact frontend origin; `*` is only acceptable while developing.
- Use a separate Gemini project/key for production and set per-key quotas in Google Cloud.
- Rotate `CRON_SECRET` by updating the Supabase secret and the cron job definition together.
- Never put `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` or `AI_API_KEY` in Vite env.

## 4. Functions

```bash
npx supabase functions deploy
```

Functions and behaviour:

| Function | Auth | Work |
| --- | --- | --- |
| `yt-meta` | user JWT | validate URL, fetch title/channel/duration/captions |
| `generate-start` | user JWT | cache lookup, quota consume, create job |
| `generate-status` | user JWT | snapshot only |
| `generate-tick` | user JWT | one resumable unit of work |
| `generate-cancel` | user JWT | cancel + refund if unfinished |
| `pdf` | user JWT | render/upload/cache A4 PDF, signed URL |
| `cron-worker` | `x-cron-secret` | tick idle jobs after the tab closes |

`supabase/config.toml` holds the per-function `verify_jwt` flags. Deploying with
`--no-verify-jwt` is only needed if you deploy `cron-worker` individually.

### Edge timeout budget

Supabase free Edge Functions time out around **150 seconds**. The pipeline is designed so
each `generate-tick` / `cron-worker` invocation performs **at most one AI call**:

1. transcript (captions fetch or one Gemini transcript call)
2. one notes chunk per tick
3. summary
4. MCQs
5. final insert

A video is resumable across ticks; `job_chunks` stores the planned section offsets and
`jobs.locked_at` prevents two workers from processing the same job concurrently.

## 5. Background worker (pg_cron)

Without a worker, jobs progress only while the Processing screen is open. The worker keeps
long lectures moving when the browser tab closes.

Enable the extensions (Dashboard → Database → Extensions, or SQL):

```sql
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
```

Schedule a once-a-minute call:

```sql
select cron.schedule(
  'notetube-worker',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/cron-worker',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<CRON_SECRET>'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 5000
  );
  $$
);
```

Useful commands:

```sql
select jobid, jobname, schedule, active from cron.job;
select * from cron.job_run_details order by start_time desc limit 20;
select cron.unschedule('notetube-worker');
```

Notes:

- `pg_net` is asynchronous; the HTTP request may outlive the 5 s statement timeout.
- `cron-worker` only picks jobs idle for 3 minutes and claims them with a 3-minute lease, so
  overlapping invocations and a foreground tab are safe.
- `CRON_BATCH_SIZE` (default 1, max 3) controls how many idle jobs one invocation advances.
- On Supabase free tier, keep an eye on function invocations and Gemini quota. One long
  video can need several ticks; a 2–3 hour lecture may need 8–20 AI calls depending on
  chunk size and MCQ count.
- If you do not want a worker, skip this section — foreground ticking still works.

## 6. Frontend hosting

Build:

```bash
pnpm install --frozen-lockfile
pnpm build
```

Output: `apps/web/dist`.

Set the production env before building (hosting dashboard or
`apps/web/.env.production`):

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon/publishable key>
```

All three hosts use the repo root so pnpm can resolve the workspace and lockfile:

### Vercel

- Framework preset: **Vite** (or Other)
- Root directory: repository root
- Install command: `pnpm install --frozen-lockfile`
- Build command: `pnpm --filter @notetube/web build`
- Output directory: `apps/web/dist`
- Add the env vars above.
- SPA rewrite in `vercel.json` at the repo root:
  ```json
  { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
  ```

### Netlify

- Base directory: repository root
- Build command: `pnpm --filter @notetube/web build`
- Publish directory: `apps/web/dist`
- SPA redirect in `netlify.toml`:
  ```toml
  [[redirects]]
    from = "/*"
    to = "/index.html"
    status = 200
  ```

### Cloudflare Pages

- Root directory: repository root
- Build command: `pnpm --filter @notetube/web build`
- Build output: `apps/web/dist`
- Add `apps/web/public/_redirects` with `/* /index.html 200` (Vite copies it to `dist`).

### PWA

`apps/web/public/sw.js` is a small hand-written service worker (app shell + runtime cache).
It is registered **only in production**, and it does not cache Supabase API/function
responses. `public/manifest.webmanifest` and the icons are static assets.

After deploying a new build, bump the cache name in `public/sw.js` to invalidate old slices.

## 7. Post-deploy smoke test

1. Open the site in a private window → anonymous session is created.
2. Paste a public captioned video → metadata card appears.
3. Generate 10 MCQs → Processing completes without a 429/timeout.
4. Open Notes → click a timestamp → YouTube seeks.
5. Practice → submit, see feedback, finish → Result → retry wrong.
6. Library → note persists after reload; delete works.
7. PDF → signed URL downloads; open it, check Devanagari + clickable timestamps.
8. Exhaust the 3/day quota → localized `QUOTA_EXCEEDED` message.
9. Try a private/live/age-restricted link → localized error, no quota consumed.
10. Close the Processing tab mid-job, wait 3–4 minutes → job finishes via cron; Library
    shows the note.

## 8. Operations

- **Logs**: Dashboard → Edge Functions → Logs; filter `AI_FAILED`, `PDF_FAILED`,
  `NO_TRANSCRIPT`, `RATE_LIMITED`.
- **Quota**: `select * from usage_daily order by day desc limit 20;`
- **Jobs**: `select id, user_id, status, stage, progress, attempts, error_message, updated_at from jobs order by created_at desc limit 50;`
- **Stuck jobs**: rows with `locked_at` older than 3 minutes are reclaimable; `cron-worker`
  handles them automatically. Jobs older than 2 hours fail with a friendly message and
  refund quota if no note was produced.
- **Cache**: `videos` caches transcripts forever; `notes_cache` is shared by
  `(video_id, language, style, mcq_count)`. Delete a cache row to force regeneration.
- **PDF cache**: files live at `pdfs/<user-id>/<notes-id>-<updated-at>.pdf`; re-rendering
  the same notes revision reuses the signed URL.

## 9. Rollback

- Frontend: redeploy the previous build (Vercel/Netlify keep immutable deployments).
- Functions: redeploy the previous commit (`npx supabase functions deploy`).
- Database: do not edit applied migrations. Write a new forward migration for fixes.
- If an AI provider is failing, set `AI_PROVIDER` / `AI_FALLBACK_PROVIDER` secrets and
  redeploy; no code change is needed for OpenRouter/OpenAI-compatible gateways.
