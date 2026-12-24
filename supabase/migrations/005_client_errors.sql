-- Anonymous client crash reports. Rows carry no player id, nickname, IP address or free text from players.
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  app_version text not null check (char_length(app_version) <= 32),
  platform text not null check (platform in ('android', 'ios', 'web')),
  message text not null check (char_length(message) <= 300),
  stack text not null default '' check (char_length(stack) <= 2000)
);

create index if not exists client_errors_created_at_idx on public.client_errors (created_at desc);

-- Only Edge Functions (service_role) may write or read reports
alter table public.client_errors enable row level security;
revoke all on table public.client_errors from public, anon, authenticated;
grant select, insert, delete on table public.client_errors to service_role;

-- Atomic global cap so a crash loop or an abusive client cannot fill the table; prunes rows older than 30 days.
create or replace function public.record_client_error(
  p_app_version text,
  p_platform text,
  p_message text,
  p_stack text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(7305001);
  if (
    select count(*) from public.client_errors
    where created_at > pg_catalog.now() - interval '1 hour'
  ) >= 500 then
    return false;
  end if;

  delete from public.client_errors where created_at < pg_catalog.now() - interval '30 days';
  insert into public.client_errors (app_version, platform, message, stack)
  values (p_app_version, p_platform, p_message, p_stack);
  return true;
end;
$$;

revoke all on function public.record_client_error(text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_client_error(text, text, text, text) to service_role;
