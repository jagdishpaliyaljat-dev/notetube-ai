/** Supabase clients for Edge Functions. */

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AppError } from './errors.ts';

let cached: SupabaseClient | null = null;

export function admin(): SupabaseClient {
  if (cached) return cached;
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new AppError('UNKNOWN', 'Supabase environment is not configured');
  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'X-Client-Info': 'notetube-edge/1.0' } }
  });
  return cached;
}

export interface AuthedUser {
  id: string;
  email: string | null;
  isAnonymous: boolean;
}

export async function requireUser(req: Request): Promise<AuthedUser> {
  const header = req.headers.get('Authorization') ?? '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new AppError('AUTH_REQUIRED', 'Missing Authorization header');

  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) throw new AppError('AUTH_REQUIRED', 'Session expired, please sign in again');

  return {
    id: data.user.id,
    email: data.user.email ?? null,
    isAnonymous: Boolean((data.user as { is_anonymous?: boolean }).is_anonymous)
  };
}

/** Error text from a PostgREST call, preserving known codes like QUOTA_EXCEEDED. */
export function dbError(error: { message?: string; code?: string } | null, fallback = 'Database error'): AppError {
  const message = error?.message ?? fallback;
  if (message.includes('QUOTA_EXCEEDED')) return new AppError('QUOTA_EXCEEDED', 'Daily free limit reached');
  if (message.includes('AUTH_REQUIRED')) return new AppError('AUTH_REQUIRED', 'Please sign in again');
  return new AppError('UNKNOWN', message);
}
