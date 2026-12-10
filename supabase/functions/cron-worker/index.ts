/**
 * POST /cron-worker — background progress for jobs whose tab was closed.
 * Auth: x-cron-secret header (CRON_SECRET), not a JWT.
 * Triggered by pg_cron / pg_net every minute (see docs/DEPLOY.md).
 */

import { fail, json, methodNotAllowed, preflight } from '../_shared/cors.ts';
import { toAppError } from '../_shared/errors.ts';
import { listRunnableJobs, runTick } from '../_shared/pipeline.ts';

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return methodNotAllowed();

  const expected = (Deno.env.get('CRON_SECRET') ?? '').trim();
  const provided = (req.headers.get('x-cron-secret') ?? '').trim();
  if (!expected) return fail('UNKNOWN', 'CRON_SECRET is not configured', 500);
  if (!sameSecret(provided, expected)) return fail('AUTH_REQUIRED', 'Invalid cron secret', 401);

  const requested = Number(Deno.env.get('CRON_BATCH_SIZE') ?? 1);
  const limit = Math.max(1, Math.min(3, Number.isFinite(requested) ? requested : 1));

  try {
    const jobs = await listRunnableJobs(limit);
    const processed: { id: string; status: string; stage: string }[] = [];
    for (const job of jobs) {
      try {
        const result = await runTick(job.id);
        processed.push({ id: result.id, status: result.status, stage: result.stage });
      } catch (err) {
        const app = toAppError(err);
        processed.push({ id: job.id, status: `error:${app.code}`, stage: job.stage });
      }
    }
    return json({ processed, checked: jobs.length });
  } catch (err) {
    const app = toAppError(err);
    console.error('cron worker failed', app.code, app.message);
    return fail(app.code, app.message, app.status);
  }
});
