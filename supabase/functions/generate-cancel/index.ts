/** POST /generate-cancel { jobId } → cancels a job and refunds unused quota. */

import { AppError } from '../_shared/errors.ts';
import { authed, str } from '../_shared/handler.ts';
import { cancelJob } from '../_shared/pipeline.ts';

Deno.serve(
  authed(async ({ body, user }) => {
    const jobId = str(body.jobId, 64);
    if (!jobId) throw new AppError('UNKNOWN', 'Job id is missing');
    return cancelJob(jobId, user.id);
  })
);
