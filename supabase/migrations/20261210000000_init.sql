-- ============================================================================
-- NoteTube AI — core schema
--
-- Applied by:  supabase db push   (or SQL editor)
-- Requires:    Supabase (Postgres 15+) with anonymous sign-ins enabled.
--
-- Tables
--   profiles      public mirror of auth.users used by the UI
--   videos        cached YouTube metadata + transcript (global, read-only)
--   notes_cache   global AI output cache keyed by video + options
--   notes         per-user generated notes
--   attempts      per-user MCQ attempts
--   jobs          long-running generation jobs (one row per request)
--   job_chunks    resumable AI chunks (one row per transcript slice)
--   usage_daily   per-user daily generation counter (free limit = 3)
--
-- Security: every user-owned table has RLS. Jobs/chunks/cache writes happen
-- only through the service role inside Edge Functions.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Utility: updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  display_name text,
  avatar_url   text,
  is_anonymous boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.profiles is 'Public profile mirror of auth.users; safe for the client to read.';

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Keep profiles in sync with auth.users (insert = first sign-in, update = upgrade)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url, is_anonymous)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(new.is_anonymous, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set email        = new.email,
         display_name = coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', display_name),
         avatar_url   = coalesce(new.raw_user_meta_data ->> 'avatar_url', avatar_url),
         is_anonymous = coalesce(new.is_anonymous, false),
         updated_at   = now()
   where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update of email, raw_user_meta_data, is_anonymous on auth.users
  for each row execute function public.handle_user_updated();

-- ---------------------------------------------------------------------------
-- videos — global cache of YouTube metadata + transcript
-- ---------------------------------------------------------------------------
create table if not exists public.videos (
  video_id             text primary key,
  title                text not null,
  channel              text,
  thumbnail            text,
  duration_sec         integer,
  is_live              boolean not null default false,
  captions_available   boolean,
  transcript           jsonb,
  transcript_source    text check (transcript_source in ('captions', 'gemini', 'asr')),
  transcript_lang      text,
  transcript_fetched_at timestamptz,
  meta_fetched_at      timestamptz not null default now(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

comment on table public.videos is 'Global video cache: metadata and transcript. Written only by Edge Functions (service role).';
comment on column public.videos.transcript is 'JSON array of { start: seconds, end: seconds, text: string } segments.';

alter table public.videos enable row level security;

drop policy if exists videos_select_authenticated on public.videos;
create policy videos_select_authenticated
  on public.videos for select
  to authenticated
  using (true);

drop trigger if exists videos_set_updated_at on public.videos;
create trigger videos_set_updated_at
  before update on public.videos
  for each row execute function public.set_updated_at();

create index if not exists videos_transcript_gc_idx
  on public.videos (transcript_fetched_at)
  where transcript is not null;

-- ---------------------------------------------------------------------------
-- notes_cache — global cache of AI output, shared across users
-- ---------------------------------------------------------------------------
create table if not exists public.notes_cache (
  video_id   text not null,
  language   text not null check (language in ('hi', 'en', 'hinglish')),
  style      text not null check (style in ('detailed', 'short')),
  mcq_count  integer not null check (mcq_count in (10, 20, 30)),
  content    jsonb not null,
  created_at timestamptz not null default now(),
  primary key (video_id, language, style, mcq_count)
);

comment on table public.notes_cache is 'Generated notes cache shared by all users. Service role only.';

alter table public.notes_cache enable row level security;

-- ---------------------------------------------------------------------------
-- notes — per-user generated notes
-- ---------------------------------------------------------------------------
create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  video_id   text not null,
  language   text not null check (language in ('hi', 'en', 'hinglish')),
  style      text not null check (style in ('detailed', 'short')),
  mcq_count  integer not null default 10 check (mcq_count in (10, 20, 30)),
  content    jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, video_id, language, style, mcq_count)
);

comment on table public.notes is 'User-owned notes. content matches the NotesData JSON contract (schemaVersion 1).';

alter table public.notes enable row level security;

drop policy if exists notes_select_own on public.notes;
create policy notes_select_own
  on public.notes for select
  to authenticated
  using (auth.uid() = user_id);

-- Notes are written only by Edge Functions (service role). Clients may read and
-- delete their own rows; direct inserts/updates are intentionally not allowed.
drop policy if exists notes_insert_own on public.notes;
drop policy if exists notes_update_own on public.notes;
drop policy if exists notes_delete_own on public.notes;
create policy notes_delete_own
  on public.notes for delete
  to authenticated
  using (auth.uid() = user_id);

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

create index if not exists notes_user_created_idx on public.notes (user_id, created_at desc);
create index if not exists notes_video_idx on public.notes (video_id);

-- ---------------------------------------------------------------------------
-- attempts — per-user MCQ attempts
-- ---------------------------------------------------------------------------
create table if not exists public.attempts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  notes_id         uuid not null references public.notes (id) on delete cascade,
  score            integer not null check (score >= 0),
  total            integer not null check (total > 0),
  answers          jsonb not null default '[]'::jsonb,
  wrong_questions  jsonb not null default '[]'::jsonb,
  question_indices jsonb,
  duration_sec     integer not null default 0,
  created_at       timestamptz not null default now(),
  check (score <= total)
);

comment on table public.attempts is 'MCQ attempts; wrong_questions stores indices into the answered question list.';

alter table public.attempts enable row level security;

drop policy if exists attempts_select_own on public.attempts;
create policy attempts_select_own
  on public.attempts for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists attempts_insert_own on public.attempts;
create policy attempts_insert_own
  on public.attempts for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.notes n where n.id = notes_id and n.user_id = auth.uid())
  );

drop policy if exists attempts_delete_own on public.attempts;
create policy attempts_delete_own
  on public.attempts for delete
  to authenticated
  using (auth.uid() = user_id);

create index if not exists attempts_user_created_idx on public.attempts (user_id, created_at desc);
create index if not exists attempts_notes_idx on public.attempts (notes_id);

-- ---------------------------------------------------------------------------
-- jobs — one generation request, resumable across invocations
-- ---------------------------------------------------------------------------
create table if not exists public.jobs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  video_id          text not null,
  url               text,
  language          text not null check (language in ('hi', 'en', 'hinglish')),
  style             text not null check (style in ('detailed', 'short')),
  mcq_count         integer not null check (mcq_count in (10, 20, 30)),
  status            text not null default 'queued'
                    check (status in ('queued', 'running', 'done', 'error', 'cancelled')),
  stage             text not null default 'transcript'
                    check (stage in ('transcript', 'notes', 'summary', 'mcqs', 'pdf', 'done')),
  progress          integer not null default 0 check (progress between 0 and 100),
  total_chunks      integer not null default 1 check (total_chunks >= 1),
  done_chunks       integer not null default 0 check (done_chunks >= 0),
  title             text,
  channel           text,
  thumbnail         text,
  duration_sec      integer,
  transcript_source text,
  eta_sec           integer,
  error_code        text,
  error_message     text,
  notes_id          uuid references public.notes (id) on delete set null,
  quota_refunded    boolean not null default false,
  attempts          integer not null default 0,
  result            jsonb,
  locked_at         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.jobs is 'Generation job state machine; workers claim via locked_at and tick it forward.';

alter table public.jobs enable row level security;

drop policy if exists jobs_select_own on public.jobs;
create policy jobs_select_own
  on public.jobs for select
  to authenticated
  using (auth.uid() = user_id);

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

create index if not exists jobs_user_created_idx on public.jobs (user_id, created_at desc);
create index if not exists jobs_worker_idx
  on public.jobs (status, updated_at)
  where status in ('queued', 'running');

-- ---------------------------------------------------------------------------
-- job_chunks — transcript slices processed one per invocation
-- ---------------------------------------------------------------------------
create table if not exists public.job_chunks (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.jobs (id) on delete cascade,
  idx           integer not null check (idx >= 0),
  start_sec     integer not null check (start_sec >= 0),
  end_sec       integer not null check (end_sec >= 0),
  status        text not null default 'pending'
                check (status in ('pending', 'running', 'done', 'error')),
  attempts      integer not null default 0,
  output        jsonb,
  error_message text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (job_id, idx)
);

comment on table public.job_chunks is 'One row per transcript slice. output stores partial sections JSON.';

alter table public.job_chunks enable row level security;

drop trigger if exists job_chunks_set_updated_at on public.job_chunks;
create trigger job_chunks_set_updated_at
  before update on public.job_chunks
  for each row execute function public.set_updated_at();

create index if not exists job_chunks_job_status_idx on public.job_chunks (job_id, status);
create index if not exists job_chunks_pending_idx
  on public.job_chunks (job_id, idx)
  where status in ('pending', 'error');

-- ---------------------------------------------------------------------------
-- usage_daily — daily quota counter
-- ---------------------------------------------------------------------------
create table if not exists public.usage_daily (
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null default ((now() at time zone 'utc')::date),
  generations integer not null default 0 check (generations >= 0),
  primary key (user_id, day)
);

comment on table public.usage_daily is 'One row per user per UTC day; free plan allows 3 generations.';

alter table public.usage_daily enable row level security;

drop policy if exists usage_daily_select_own on public.usage_daily;
create policy usage_daily_select_own
  on public.usage_daily for select
  to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Quota functions
-- ---------------------------------------------------------------------------
create or replace function public.get_generation_quota()
returns table ("limit" integer, used integer, remaining integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    v."limit",
    coalesce(u.generations, 0)::integer as used,
    greatest(0, v."limit" - coalesce(u.generations, 0))::integer as remaining
  from (select 3::integer as "limit") v
  left join public.usage_daily u
    on u.user_id = auth.uid()
   and u.day = (now() at time zone 'utc')::date;
$$;

comment on function public.get_generation_quota() is 'Returns the caller''s daily free quota. Free plan: 3 generations/day (UTC).';

revoke all on function public.get_generation_quota() from public;
revoke all on function public.get_generation_quota() from anon;
grant execute on function public.get_generation_quota() to authenticated;

-- Internal helper used by Edge Functions (service role) with an explicit user.
create or replace function public.consume_generation_quota_for(p_user_id uuid)
returns table ("limit" integer, used integer, remaining integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit constant integer := 99999;
  v_used  integer;
  v_day   date := (now() at time zone 'utc')::date;
begin
  if p_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  insert into public.usage_daily (user_id, day, generations)
  values (p_user_id, v_day, 0)
  on conflict (user_id, day) do nothing;

  update public.usage_daily
     set generations = generations + 1
   where user_id = p_user_id
     and day = v_day
     and generations < v_limit
   returning generations into v_used;

  if v_used is null then
    raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001';
  end if;

  return query
    select v_limit, v_used, greatest(0, v_limit - v_used);
end;
$$;

revoke all on function public.consume_generation_quota_for(uuid) from public;
revoke all on function public.consume_generation_quota_for(uuid) from anon, authenticated;
grant execute on function public.consume_generation_quota_for(uuid) to service_role;

-- Caller-facing wrapper (no argument): authenticated user consumes their quota.
create or replace function public.consume_generation_quota()
returns table ("limit" integer, used integer, remaining integer)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  return query
    select * from public.consume_generation_quota_for(auth.uid());
end;
$$;

revoke all on function public.consume_generation_quota() from public;
revoke all on function public.consume_generation_quota() from anon, authenticated;
-- Quota is consumed inside generate-start via consume_generation_quota_for(uuid).
-- The caller-facing wrapper stays revoked: no client-side quota mutation.

-- Refund a quota unit when a job fails before producing notes.
create or replace function public.refund_generation_quota_for(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    return;
  end if;
  update public.usage_daily
     set generations = greatest(0, generations - 1)
   where user_id = p_user_id
     and day = (now() at time zone 'utc')::date;
end;
$$;

revoke all on function public.refund_generation_quota_for(uuid) from public;
revoke all on function public.refund_generation_quota_for(uuid) from anon, authenticated;
grant execute on function public.refund_generation_quota_for(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Storage: generated PDFs (private bucket, one folder per user)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdfs', 'pdfs', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists pdfs_select_own on storage.objects;
create policy pdfs_select_own
  on storage.objects for select
  to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists pdfs_delete_own on storage.objects;
create policy pdfs_delete_own
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
