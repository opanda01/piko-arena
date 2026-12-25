-- 009: The server settles heroes, opponents and balance before a run and replays the player's moves
-- afterwards. Until now it believed whatever teams the app sent.

-- 1. Runs carry their own plan while they are played, and their result once they are over
alter table public.runs
  add column if not exists rules_version int not null default 0,
  add column if not exists plan jsonb,
  add column if not exists result jsonb,
  drop column if exists balance_version;

comment on column public.runs.plan is
  'Seed, heroes, opponents and balance of a run in progress. Removed when the run ends.';
comment on column public.runs.result is
  'What verify-run answered, so that asking again gives the same answer.';

-- Runs that were started before this update have no plan and cannot be finished
update public.runs set status = 'expired' where status = 'in_progress' and plan is null;

create index if not exists idx_runs_expiry on public.runs (expires_at) where status = 'in_progress';

-- 2. Balance and starter bots are part of the functions now. As a separate copy in the database they
-- could be older than the game, and then honest runs were refused.
drop function if exists public.match_ghost_opponent(int, int);
drop table if exists public.balance_config;
delete from public.ghost_lineups where is_bot;
alter table public.ghost_lineups
  drop column is_bot,
  drop column balance_version;

create index if not exists idx_ghost_lineups_round on public.ghost_lineups (round, trophies);

-- 3. One random real team per round, from players with a similar number of trophies
create or replace function public.svc_pick_ghosts(p_user_id uuid, p_trophies int)
returns table (round int, nickname text, slots jsonb)
language sql
volatile
security definer
set search_path = ''
as $$
  select distinct on (g.round) g.round, g.nickname, g.lineup -> 'slots'
  from public.ghost_lineups g
  where g.player_id is distinct from p_user_id
    and g.trophies between p_trophies - 150 and p_trophies + 150
  order by g.round, random();
$$;

revoke all on function public.svc_pick_ghosts(uuid, int) from public, anon, authenticated;
grant execute on function public.svc_pick_ghosts(uuid, int) to service_role;

-- 4. Closes a run and books its trophies in one step. Returns false when it was closed already.
create or replace function public.svc_finish_run(p_user_id uuid, p_run_id uuid, p_result jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.runs
  set
    status = 'completed',
    verified = true,
    completed_at = now(),
    wins = (p_result ->> 'wins')::int,
    losses = (p_result ->> 'losses')::int,
    trophy_delta = (p_result ->> 'trophyDelta')::int,
    coins_earned = (p_result ->> 'coinsEarned')::int,
    result = p_result,
    plan = null
  where id = p_run_id
    and player_id = p_user_id
    and status = 'in_progress';

  if not found then
    return false;
  end if;

  update public.profiles
  set
    trophies = (p_result ->> 'newTrophies')::int,
    league = p_result ->> 'newLeague',
    updated_at = now()
  where id = p_user_id
    and trophies = (p_result ->> 'previousTrophies')::int;

  -- Undoes the update above as well; the app asks again and the result is worked out anew
  if not found then
    raise exception 'Trophies changed in the meantime' using errcode = '40001';
  end if;

  return true;
end;
$$;

revoke all on function public.svc_finish_run(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.svc_finish_run(uuid, uuid, jsonb) to service_role;
