/** POST /generate-status { jobId } → job snapshot (no work performed). */

import { AppError } from '../_shared/errors.ts';
import { authed, str } from '../_shared/handler.ts';
import { jobToApi, loadJob } from '../_shared/pipeline.ts';

Deno.serve(
  authed(async ({ body, user }) => {
    const jobId = str(body.jobId, 64);
    if (!jobId) throw new AppError('UNKNOWN', 'Job id is missing');
    const job = await loadJob(jobId);
    if (!job || job.user_id !== user.id) throw new AppError('UNKNOWN', 'Job not found');
    return jobToApi(job);
  })
);
