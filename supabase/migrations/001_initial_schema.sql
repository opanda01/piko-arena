-- Piko Arena — Initial Async PvP Schema (COPPA / GDPR-K minimal-data compliant)
-- Zero PII: no email, no real name, no age, no chat tables.

create extension if not exists "pgcrypto";

-- 1. Anonymous player profiles (device-linked via Supabase Anonymous Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 3 and 24),
  trophies int not null default 0 check (trophies >= 0),
  league text not null default 'bronz',
  coins int not null default 0 check (coins >= 0),
  unlocked_themes jsonb not null default '["meadow"]'::jsonb,
  active_theme text not null default 'meadow',
  locale text not null default 'tr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Live balance config (allows hot-balancing without App Store / Play Store updates)
create table if not exists public.balance_config (
  version int primary key,
  data jsonb not null,
  active boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 3. Async PvP Ghost Lineup Pool (round-matched & trophy-bracketed)
create table if not exists public.ghost_lineups (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.profiles(id) on delete set null,
  nickname text not null,
  round int not null check (round between 1 and 20),
  trophies int not null default 0,
  balance_version int not null default 2,
  is_bot boolean not null default false,
  lineup jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ghost_lineups_match
  on public.ghost_lineups (balance_version, round, trophies);

create index if not exists idx_ghost_lineups_player
  on public.ghost_lineups (player_id)
  where player_id is not null;

-- 4. Completed & server-verified Arena Runs
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null default 'arena' check (mode in ('arena', 'daily')),
  daily_date date,
  seed bigint not null,
  balance_version int not null,
  wins int not null check (wins >= 0),
  losses int not null check (losses >= 0),
  trophy_delta int not null default 0,
  coins_earned int not null default 0,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_runs_player
  on public.runs (player_id, created_at desc);

create index if not exists idx_runs_daily_leaderboard
  on public.runs (mode, daily_date, wins desc, losses asc)
  where mode = 'daily' and verified = true;

-- Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.balance_config enable row level security;
alter table public.ghost_lineups enable row level security;
alter table public.runs enable row level security;

-- Explicit grants for Data API roles
grant select, insert, update on public.profiles to authenticated;
grant select on public.balance_config to anon, authenticated;
grant select on public.ghost_lineups to anon, authenticated;
grant select on public.runs to authenticated;

-- Profiles: users read, insert & update only their own profile
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Balance config: public read-only
drop policy if exists "balance_config_public_read" on public.balance_config;
create policy "balance_config_public_read"
  on public.balance_config for select
  to anon, authenticated
  using (true);

-- Ghost lineups: public read-only for matchmaking; inserts happen via verify-run Edge Function
drop policy if exists "ghost_lineups_public_read" on public.ghost_lineups;
create policy "ghost_lineups_public_read"
  on public.ghost_lineups for select
  to anon, authenticated
  using (true);

-- Runs: users can view their own runs + verified daily leaderboard entries
drop policy if exists "runs_select_own_or_daily" on public.runs;
create policy "runs_select_own_or_daily"
  on public.runs for select
  to authenticated
  using ((select auth.uid()) = player_id or (mode = 'daily' and verified = true));

-- RPC: Tur & Kupa bazlı hayalet rakip eşleştirme (SECURITY INVOKER + fixed search_path)
create or replace function public.match_ghost_opponent(
  p_round int,
  p_trophies int,
  p_balance_version int,
  p_exclude_player uuid default null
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
security invoker
set search_path = ''
as $$
begin
  -- 1. Try real player ghost within ±150 trophies
  return query
  select g.id, g.nickname, g.round, g.trophies, g.is_bot, g.lineup
  from public.ghost_lineups g
  where g.round = p_round
    and g.balance_version = p_balance_version
    and g.is_bot = false
    and (p_exclude_player is null or g.player_id is distinct from p_exclude_player)
    and g.trophies between greatest(0, p_trophies - 150) and (p_trophies + 150)
  order by random()
  limit 1;

  if found then
    return;
  end if;

  -- 2. Fallback: widen trophy window or pick balanced starter bot for this round
  return query
  select g.id, g.nickname, g.round, g.trophies, g.is_bot, g.lineup
  from public.ghost_lineups g
  where g.round = least(p_round, 9)
    and g.balance_version = p_balance_version
    and (p_exclude_player is null or g.player_id is distinct from p_exclude_player)
  order by g.is_bot asc, abs(g.trophies - p_trophies) asc, random()
  limit 1;
end;
$$;

grant execute on function public.match_ghost_opponent(int, int, int, uuid) to anon, authenticated;
