/** POST /yt-meta { url } → video metadata for the confirmation card. */

import { AppError } from '../_shared/errors.ts';
import { authed, str } from '../_shared/handler.ts';
import { ensureVideoMeta } from '../_shared/pipeline.ts';
import { parseVideoId } from '../_shared/youtube.ts';

Deno.serve(
  authed(async ({ body }) => {
    const raw = str(body.url, 2_000);
    if (!raw) throw new AppError('INVALID_URL', 'Paste a YouTube link');
    const parsed = parseVideoId(raw);
    const meta = await ensureVideoMeta(parsed.videoId);
    return {
      ...meta,
      url: `https://www.youtube.com/watch?v=${parsed.videoId}`,
      startAt: parsed.startAt
    };
  })
);
