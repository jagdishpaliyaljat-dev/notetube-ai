/** Error codes shared with the frontend (`AppError` codes in src/lib/types.ts). */

export type ErrorCode =
  | 'INVALID_URL'
  | 'NOT_YOUTUBE'
  | 'PRIVATE_VIDEO'
  | 'LIVE_STREAM'
  | 'UNAVAILABLE'
  | 'NO_TRANSCRIPT'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'AI_FAILED'
  | 'PDF_FAILED'
  | 'AUTH_REQUIRED'
  | 'NETWORK'
  | 'UNKNOWN';

const STATUS: Record<ErrorCode, number> = {
  INVALID_URL: 400,
  NOT_YOUTUBE: 400,
  PRIVATE_VIDEO: 422,
  LIVE_STREAM: 422,
  UNAVAILABLE: 404,
  NO_TRANSCRIPT: 422,
  QUOTA_EXCEEDED: 429,
  RATE_LIMITED: 429,
  AI_FAILED: 502,
  PDF_FAILED: 500,
  AUTH_REQUIRED: 401,
  NETWORK: 502,
  UNKNOWN: 500
};

export class AppError extends Error {
  code: ErrorCode;
  status: number;
  constructor(code: ErrorCode, message?: string, status?: number) {
    super(message || code);
    this.name = 'AppError';
    this.code = code;
    this.status = status ?? STATUS[code] ?? 500;
  }
}

/** Best-effort mapping of arbitrary errors to an app code + stable message. */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const msg = raw.toLowerCase();

  if (msg.includes('quota_exceeded')) return new AppError('QUOTA_EXCEEDED', 'Daily free limit reached');
  if (msg.includes('auth_required') || msg.includes('jwt') || msg.includes('unauthorized')) {
    return new AppError('AUTH_REQUIRED', 'Please sign in again');
  }
  if (/private video|login_required.*private|members-only|members only/.test(msg)) {
    return new AppError('PRIVATE_VIDEO', 'This video is private');
  }
  if (/live|is_live|stream/.test(msg)) return new AppError('LIVE_STREAM', 'Live streams are not supported');
  if (/no transcript|no captions|captions unavailable|transcript unavailable/.test(msg)) {
    return new AppError('NO_TRANSCRIPT', 'No transcript available');
  }
  if (/rate limit|429|too many requests|resource_exhausted/.test(msg)) {
    return new AppError('RATE_LIMITED', 'AI provider is rate limited');
  }
  if (/network|fetch failed|dns|econn|timeout|timed out/.test(msg)) {
    return new AppError('NETWORK', 'Network problem');
  }
  return new AppError('AI_FAILED', raw.slice(0, 300) || 'Something went wrong');
}
