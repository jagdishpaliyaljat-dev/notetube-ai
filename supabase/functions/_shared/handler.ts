/** Small request wrapper: CORS, auth, JSON envelope and error mapping. */

import { fail, json, methodNotAllowed, preflight, readBody } from './cors.ts';
import { toAppError } from './errors.ts';
import { requireUser, type AuthedUser } from './supabase.ts';

export interface Ctx {
  req: Request;
  body: Record<string, unknown>;
  user: AuthedUser;
}

export function authed(fn: (ctx: Ctx) => Promise<unknown>): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return preflight();
    if (req.method !== 'POST') return methodNotAllowed();
    try {
      const user = await requireUser(req);
      const body = await readBody(req);
      const data = await fn({ req, body, user });
      return json(data);
    } catch (err) {
      const app = toAppError(err);
      if (app.status >= 500) console.error(app.code, app.message);
      return fail(app.code, app.message, app.status);
    }
  };
}

export function optionalAuth(fn: (ctx: { req: Request; body: Record<string, unknown> }) => Promise<unknown>): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return preflight();
    if (req.method !== 'POST') return methodNotAllowed();
    try {
      const body = await readBody(req);
      return json(await fn({ req, body }));
    } catch (err) {
      const app = toAppError(err);
      if (app.status >= 500) console.error(app.code, app.message);
      return fail(app.code, app.message, app.status);
    }
  };
}

export function str(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function bool(value: unknown): boolean {
  return value === true || value === 'true' || value === 1;
}
