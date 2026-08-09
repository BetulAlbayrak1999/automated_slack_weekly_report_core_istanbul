ş-- Run this once in the Supabase SQL editor (Project -> SQL Editor -> New query).
--
-- app_settings: single-row app-wide config (Slack channel + LLM provider
-- settings), replacing the old local data/settings.json file. Only ever
-- read/written by the server using the service role key, so RLS stays
-- enabled with no policies -- the anon/authenticated roles get zero access
-- and the service role bypasses RLS entirely.

create table if not exists public.app_settings (
  id text primary key default 'default',
  channel text not null default 'attendance-and-tasks',
  llm jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

insert into public.app_settings (id)
values ('default')
on conflict (id) do nothing;
