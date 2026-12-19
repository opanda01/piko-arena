-- Piko Arena — Migration 002: Server-Authoritative Economy, Hardened Auth & Zero-Leak Schema
-- Strictly separates Data-API exposed tables (`public`) from internal server-only tables (`private`).

-- ============================================================================
-- 1. Private schema (NOT exposed to PostgREST / Data API)
-- ============================================================================
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Encrypted Apple Sign-In refresh tokens for App Store Guideline 5.1.1(v) revocation on account deletion
create table if not exists private.apple_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_refresh_token text not null,
  updated_at timestamptz not null default now()
);

alter table private.apple_tokens enable row level security;
revoke all on table private.apple_tokens from public, anon, authenticated;

-- Zero-PII audit log for account linking, conflict resolution, and deletion events
create table if not exists private.account_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid,
  target_user_id uuid,
  event_type text not null check (
    event_type in (
      'linked_google',
      'linked_apple',
      'conflict_kept_cloud',
      'conflict_kept_local',
      'account_deleted'
    )
  ),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_private_audit_created_at
  on private.account_audit_log (created_at desc);

alter table private.account_audit_log enable row level security;
revoke all on table private.account_audit_log from public, anon, authenticated;

-- ============================================================================
-- 2. Extend public.profiles for server-authoritative preferences & COPPA age gate
-- ============================================================================
alter table public.profiles
  add column if not exists board_layout text not null default '2x2'
    check (board_layout in ('1x4', '2x2')),
  add column if not exists merge_preset text not null default 'hybrid'
    check (merge_preset in ('hybrid', 'classic', 'double')),
  add column if not exists age_bracket text not null default 'unknown'
    check (age_bracket in ('unknown', 'under_13', '13_plus')),
  add column if not exists age_gate_verified_at timestamptz;

-- Auto-create profile row when a new Supabase Auth user (anonymous or permanent) is created.
-- Lives in `private` schema so it is never directly callable over Data API.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_nick text;
  v_clean_nick text;
begin
  v_raw_nick := coalesce(new.raw_user_meta_data->>'nickname', '');
  -- Strip control chars and trim; fallback to deterministic safe nickname
  v_clean_nick := btrim(regexp_replace(v_raw_nick, '[[:cntrl:]<>"]', '', 'g'));
  if char_length(v_clean_nick) < 3 or char_length(v_clean_nick) > 24 then
    v_clean_nick := 'Piko#' || upper(substring(new.id::text from 1 for 6));
  end if;

  insert into public.profiles (id, nickname)
  values (new.id, v_clean_nick)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

-- ============================================================================
-- 3. Extend public.runs for server-issued run_id, replay protection & chest idempotency
-- ============================================================================
alter table public.runs
  add column if not exists status text not null default 'completed'
    check (status in ('in_progress', 'completed', 'expired')),
  add column if not exists chest_claimed boolean not null default false,
  add column if not exists expires_at timestamptz not null default (now() + interval '24 hours'),
  add column if not exists completed_at timestamptz;

create index if not exists idx_runs_player_active
  on public.runs (player_id)
  where status = 'in_progress';

create index if not exists idx_runs_player_daily_best
  on public.runs (player_id, daily_date, wins desc)
  where mode = 'daily' and verified = true;

-- ============================================================================
-- 4. Hardened RLS & Least-Privilege Grants (ZERO client-side economy writes!)
-- ============================================================================

-- 4a. public.profiles: authenticated users can ONLY read their own profile.
-- All economy mutations go through Edge Functions; safe prefs go through audited RPCs.
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;

drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_select_own" on public.profiles;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

-- 4b. public.runs: authenticated users can ONLY read their own runs (no leaking other players' UUIDs/seeds).
revoke all on table public.runs from public, anon, authenticated;
grant select on table public.runs to authenticated;

drop policy if exists "runs_select_own_or_daily" on public.runs;
drop policy if exists "runs_select_own" on public.runs;

create policy "runs_select_own"
  on public.runs for select
  to authenticated
  using ((select auth.uid()) = player_id);

-- 4c. public.ghost_lineups: remove direct table SELECT so player_id UUIDs cannot be scraped.
-- Matchmaking is served solely via match_ghost_opponent RPC which hides player_id.
revoke all on table public.ghost_lineups from public, anon, authenticated;
drop policy if exists "ghost_lineups_public_read" on public.ghost_lineups;

-- 4d. public.balance_config: public read-only remains allowed for client boot/health check.
revoke all on table public.balance_config from public, anon, authenticated;
grant select on table public.balance_config to anon, authenticated;

-- ============================================================================
-- 5. Hardened RPC Functions (explicit auth.uid() checks + fixed search_path)
-- ============================================================================

-- 5a. Safe preference update RPC (cannot touch trophies, coins, league, unlocked_themes, or age_bracket)
create or replace function public.update_player_preferences(
  p_nickname text default null,
  p_active_theme text default null,
  p_locale text default null,
  p_board_layout text default null,
  p_merge_preset text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles;
  v_clean_nick text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_uid
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if p_nickname is not null then
    v_clean_nick := btrim(regexp_replace(p_nickname, '[[:cntrl:]<>"]', '', 'g'));
    if char_length(v_clean_nick) < 3 or char_length(v_clean_nick) > 24 then
      raise exception 'Invalid nickname length' using errcode = '22023';
    end if;
  end if;

  if p_active_theme is not null then
    if not (v_profile.unlocked_themes ? p_active_theme) then
      raise exception 'Theme is not unlocked' using errcode = '42501';
    end if;
  end if;

  if p_locale is not null and p_locale not in ('tr', 'en') then
    raise exception 'Invalid locale' using errcode = '22023';
  end if;

  if p_board_layout is not null and p_board_layout not in ('1x4', '2x2') then
    raise exception 'Invalid board layout' using errcode = '22023';
  end if;

  if p_merge_preset is not null and p_merge_preset not in ('hybrid', 'classic', 'double') then
    raise exception 'Invalid merge preset' using errcode = '22023';
  end if;

  update public.profiles
  set
    nickname = coalesce(v_clean_nick, nickname),
    active_theme = coalesce(p_active_theme, active_theme),
    locale = coalesce(p_locale, locale),
    board_layout = coalesce(p_board_layout, board_layout),
    merge_preset = coalesce(p_merge_preset, merge_preset),
    updated_at = now()
  where id = v_uid
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.update_player_preferences(text, text, text, text, text) from public, anon;
grant execute on function public.update_player_preferences(text, text, text, text, text) to authenticated;

-- 5b. One-way COPPA / 13+ age gate RPC (cannot bypass by switching under_13 -> 13_plus)
create or replace function public.set_age_bracket(p_bracket text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_bracket not in ('under_13', '13_plus') then
    raise exception 'Invalid age bracket' using errcode = '22023';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_uid
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  -- Lock once set so under_13 cannot elevate to 13_plus from the client
  if v_profile.age_bracket = 'unknown' then
    update public.profiles
    set
      age_bracket = p_bracket,
      age_gate_verified_at = now(),
      updated_at = now()
    where id = v_uid
    returning * into v_profile;
  end if;

  return v_profile;
end;
$$;

revoke all on function public.set_age_bracket(text) from public, anon;
grant execute on function public.set_age_bracket(text) to authenticated;

-- 5c. Authenticated player's own daily best score (SECURITY INVOKER — enforces RLS directly)
create or replace function public.get_my_daily_best(p_date date)
returns int
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(max(r.wins), 0)::int
  from public.runs r
  where r.player_id = (select auth.uid())
    and r.mode = 'daily'
    and r.daily_date = p_date
    and r.verified = true;
$$;

revoke all on function public.get_my_daily_best(date) from public, anon;
grant execute on function public.get_my_daily_best(date) to authenticated;

-- 5d. Daily leaderboard RPC (returns only nickname & score; NEVER player_id or seed)
create or replace function public.get_daily_leaderboard(
  p_date date,
  p_limit int default 25
)
returns table (
  nickname text,
  best_wins int,
  min_losses int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit int := greatest(1, least(coalesce(p_limit, 25), 50));
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  return query
  select
    p.nickname,
    max(r.wins)::int as best_wins,
    min(r.losses)::int as min_losses
  from public.runs r
  join public.profiles p on p.id = r.player_id
  where r.mode = 'daily'
    and r.daily_date = p_date
    and r.verified = true
  group by r.player_id, p.nickname
  order by best_wins desc, min_losses asc
  limit v_limit;
end;
$$;

revoke all on function public.get_daily_leaderboard(date, int) from public, anon;
grant execute on function public.get_daily_leaderboard(date, int) to authenticated;

-- 5e. Hardened ghost matchmaking RPC (requires auth, auto-excludes caller, hides player_id)
drop function if exists public.match_ghost_opponent(int, int, int, uuid);

create or replace function public.match_ghost_opponent(
  p_round int,
  p_balance_version int
)
returns table (
  id uuid,
  nickname text,
  round int,
  trophies int,
  is_bot boolean,
  lineup jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_trophies int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- Read caller's authoritative trophies from DB (never trust client-supplied trophy count)
  select coalesce(pr.trophies, 0) into v_trophies
  from public.profiles pr
  where pr.id = v_uid;

  -- 1. Try real player ghost within +-150 trophies
  return query
  select g.id, g.nickname, g.round, g.trophies, g.is_bot, g.lineup
  from public.ghost_lineups g
  where g.round = greatest(1, least(p_round, 20))
    and g.balance_version = p_balance_version
    and g.is_bot = false
    and g.player_id is distinct from v_uid
    and g.trophies between greatest(0, v_trophies - 150) and (v_trophies + 150)
  order by random()
  limit 1;

  if found then
    return;
  end if;

  -- 2. Fallback: widen trophy window or pick balanced starter bot
  return query
  select g.id, g.nickname, g.round, g.trophies, g.is_bot, g.lineup
  from public.ghost_lineups g
  where g.round = greatest(1, least(p_round, 9))
    and g.balance_version = p_balance_version
    and g.player_id is distinct from v_uid
  order by g.is_bot asc, abs(g.trophies - v_trophies) asc, random()
  limit 1;
end;
$$;

revoke all on function public.match_ghost_opponent(int, int) from public, anon;
grant execute on function public.match_ghost_opponent(int, int) to authenticated;

-- ============================================================================
-- 6. Optional pg_cron weekly cleanup of stale zero-run anonymous accounts (90+ days)
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'piko-cleanup-stale-anon-users',
      '0 4 * * 0',
      $job$
        delete from auth.users u
        where u.is_anonymous is true
          and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '90 days'
          and not exists (
            select 1 from public.runs r where r.player_id = u.id and r.verified = true
          );
      $job$
    );
  end if;
end;
$$;

-- ============================================================================
-- 7. Service-Role-Only Atomic Transaction Helpers (ACID FOR UPDATE locking)
-- Explicitly REVOKED from PUBLIC, anon, and authenticated; callable ONLY by Edge Functions.
-- ============================================================================

-- 7a. Atomic chest claim (prevents double-claim race conditions)
create or replace function public.svc_claim_run_chest(
  p_user_id uuid,
  p_run_id uuid
)
returns table (
  already_claimed boolean,
  coins_added int,
  new_coins int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.runs;
  v_profile public.profiles;
begin
  select * into v_run
  from public.runs
  where id = p_run_id
    and player_id = p_user_id
    and verified = true
  for update;

  if not found then
    raise exception 'Verified run not found' using errcode = 'P0002';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if v_run.chest_claimed then
    return query select true, 0, v_profile.coins;
    return;
  end if;

  update public.runs
  set chest_claimed = true
  where id = p_run_id;

  update public.profiles
  set
    coins = coins + v_run.coins_earned,
    updated_at = now()
  where id = p_user_id
  returning * into v_profile;

  return query select false, v_run.coins_earned, v_profile.coins;
end;
$$;

revoke all on function public.svc_claim_run_chest(uuid, uuid) from public, anon, authenticated;
grant execute on function public.svc_claim_run_chest(uuid, uuid) to service_role;

-- 7b. Atomic theme unlock (prevents concurrent negative-balance double spend)
create or replace function public.svc_unlock_player_theme(
  p_user_id uuid,
  p_theme_id text,
  p_cost int
)
returns table (
  outcome text,
  new_coins int,
  unlocked_themes jsonb,
  active_theme text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if p_cost < 0 then
    raise exception 'Invalid theme cost' using errcode = '22023';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if v_profile.unlocked_themes ? p_theme_id then
    update public.profiles
    set
      active_theme = p_theme_id,
      updated_at = now()
    where id = p_user_id
    returning * into v_profile;

    return query select 'equipped'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
    return;
  end if;

  if v_profile.coins < p_cost then
    return query select 'insufficient_coins'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
    return;
  end if;

  update public.profiles
  set
    coins = coins - p_cost,
    unlocked_themes = unlocked_themes || to_jsonb(p_theme_id),
    active_theme = p_theme_id,
    updated_at = now()
  where id = p_user_id
  returning * into v_profile;

  return query select 'unlocked'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
end;
$$;

revoke all on function public.svc_unlock_player_theme(uuid, text, int) from public, anon, authenticated;
grant execute on function public.svc_unlock_player_theme(uuid, text, int) to service_role;

-- 7c. Atomic conflict resolution: overwrite permanent target account with verified anonymous account progress
create or replace function public.svc_transfer_anon_to_target(
  p_anon_user_id uuid,
  p_target_user_id uuid
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anon public.profiles;
  v_target public.profiles;
begin
  if p_anon_user_id = p_target_user_id then
    raise exception 'Source and target accounts must differ' using errcode = '22023';
  end if;

  -- Lock both rows in deterministic UUID order to prevent deadlocks
  perform 1
  from public.profiles
  where id in (p_anon_user_id, p_target_user_id)
  order by id asc
  for update;

  select * into v_anon from public.profiles where id = p_anon_user_id;
  select * into v_target from public.profiles where id = p_target_user_id;

  if v_anon.id is null or v_target.id is null then
    raise exception 'One or both profiles not found' using errcode = 'P0002';
  end if;

  -- Remove old target runs & ghosts before replacing with anon verified progress
  delete from public.runs where player_id = p_target_user_id;
  update public.ghost_lineups
    set player_id = null, nickname = 'Arena Oyuncusu'
    where player_id = p_target_user_id;

  -- Transfer anon runs & ghosts to target permanent user
  update public.runs
    set player_id = p_target_user_id
    where player_id = p_anon_user_id;

  update public.ghost_lineups
    set player_id = p_target_user_id
    where player_id = p_anon_user_id;

  -- Overwrite target profile with anon verified state (preserving permanent 13_plus bracket)
  update public.profiles
  set
    nickname = v_anon.nickname,
    trophies = v_anon.trophies,
    league = v_anon.league,
    coins = v_anon.coins,
    unlocked_themes = v_anon.unlocked_themes,
    active_theme = v_anon.active_theme,
    locale = v_anon.locale,
    board_layout = v_anon.board_layout,
    merge_preset = v_anon.merge_preset,
    age_bracket = '13_plus',
    age_gate_verified_at = coalesce(v_target.age_gate_verified_at, v_anon.age_gate_verified_at, now()),
    updated_at = now()
  where id = p_target_user_id
  returning * into v_target;

  insert into private.account_audit_log (actor_user_id, target_user_id, event_type, metadata)
  values (
    p_anon_user_id,
    p_target_user_id,
    'conflict_kept_local',
    jsonb_build_object(
      'transferred_trophies', v_anon.trophies,
      'transferred_coins', v_anon.coins
    )
  );

  return v_target;
end;
$$;

revoke all on function public.svc_transfer_anon_to_target(uuid, uuid) from public, anon, authenticated;
grant execute on function public.svc_transfer_anon_to_target(uuid, uuid) to service_role;

-- 7d. Service-role audit logger & ghost anonymizer for delete-account / conflict keep_cloud
create or replace function public.svc_record_audit(
  p_actor_user_id uuid,
  p_target_user_id uuid,
  p_event_type text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.account_audit_log (actor_user_id, target_user_id, event_type, metadata)
  values (p_actor_user_id, p_target_user_id, p_event_type, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

revoke all on function public.svc_record_audit(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.svc_record_audit(uuid, uuid, text, jsonb) to service_role;

create or replace function public.svc_anonymize_user_ghosts(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ghost_lineups
  set
    player_id = null,
    nickname = 'Arena Oyuncusu'
  where player_id = p_user_id;
end;
$$;

revoke all on function public.svc_anonymize_user_ghosts(uuid) from public, anon, authenticated;
grant execute on function public.svc_anonymize_user_ghosts(uuid) to service_role;
