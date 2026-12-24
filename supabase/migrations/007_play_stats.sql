-- Anonymous daily totals. A row is only a number: no player id, device id, IP address or time of day.
create table if not exists public.play_stats (
  install_day date not null,
  event text not null,
  value text not null,
  total bigint not null default 0,
  primary key (install_day, event, value),
  check (
    (event = 'install' and value = 'new')
    or (event = 'first_battle' and value in ('to_5', 'to_10', 'to_20', 'to_40', 'over_40'))
    or (event = 'first_run' and value in ('won', 'left'))
    or (event = 'return' and value in ('d1', 'd7'))
  )
);

-- Only Edge Functions (service_role) may write or read totals
alter table public.play_stats enable row level security;
revoke all on table public.play_stats from public, anon, authenticated;
grant select, insert, update on table public.play_stats to service_role;

-- The check constraint and the date window keep the table small whatever a client sends.
create or replace function public.count_play_stat(p_install_day date, p_event text, p_value text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (pg_catalog.now() at time zone 'utc')::date;
begin
  if p_install_day is null or p_install_day < v_today - 30 or p_install_day > v_today + 1 then
    return false;
  end if;
  insert into public.play_stats as s (install_day, event, value, total)
  values (p_install_day, p_event, p_value, 1)
  on conflict (install_day, event, value) do update set total = s.total + 1;
  return true;
exception
  when check_violation or not_null_violation then
    return false;
end;
$$;

revoke all on function public.count_play_stat(date, text, text) from public, anon, authenticated;
grant execute on function public.count_play_stat(date, text, text) to service_role;

-- One line per install day, for the Supabase dashboard
create or replace view public.play_stats_report with (security_invoker = true) as
select
  install_day,
  sum(total) filter (where event = 'install') as installs,
  round(100.0 * sum(total) filter (where event = 'first_battle' and value in ('to_5', 'to_10'))
    / nullif(sum(total) filter (where event = 'first_battle'), 0), 1) as first_battle_in_10s_percent,
  round(100.0 * sum(total) filter (where event = 'first_run' and value = 'won')
    / nullif(sum(total) filter (where event = 'install'), 0), 1) as first_run_won_percent,
  round(100.0 * sum(total) filter (where event = 'return' and value = 'd1')
    / nullif(sum(total) filter (where event = 'install'), 0), 1) as day_1_percent,
  round(100.0 * sum(total) filter (where event = 'return' and value = 'd7')
    / nullif(sum(total) filter (where event = 'install'), 0), 1) as day_7_percent
from public.play_stats
group by install_day
order by install_day desc;

revoke all on public.play_stats_report from public, anon, authenticated;
grant select on public.play_stats_report to service_role;
