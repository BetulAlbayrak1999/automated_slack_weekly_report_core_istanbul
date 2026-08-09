-- Run this once in the Supabase SQL editor (Project -> SQL Editor -> New query).
--
-- app_settings: per-user app config (Slack channel + LLM provider settings),
-- replacing the old local data/settings.json file. One row per signed-in
-- user, keyed by their auth.users id. Row Level Security restricts every
-- operation to `auth.uid() = user_id`, so a user can only ever read or write
-- their own settings row -- the app's Supabase clients always run with the
-- signed-in user's session (never a service-role key), so RLS is what
-- actually enforces the isolation.
--
-- If you ran an earlier version of this script, it created app_settings with
-- a single shared `id text` row instead of a per-user `user_id` column.
-- `create table if not exists` is a no-op against that old table, so this
-- drops and recreates it -- safe here since that table only ever held one
-- placeholder row, never real per-user settings.

drop table if exists public.app_settings;

create table public.app_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  channel text not null default 'attendance-and-tasks',
  llm jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_select_own" on public.app_settings;
create policy "app_settings_select_own"
  on public.app_settings for select
  using (auth.uid() = user_id);

drop policy if exists "app_settings_insert_own" on public.app_settings;
create policy "app_settings_insert_own"
  on public.app_settings for insert
  with check (auth.uid() = user_id);

drop policy if exists "app_settings_update_own" on public.app_settings;
create policy "app_settings_update_own"
  on public.app_settings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "app_settings_delete_own" on public.app_settings;
create policy "app_settings_delete_own"
  on public.app_settings for delete
  using (auth.uid() = user_id);
