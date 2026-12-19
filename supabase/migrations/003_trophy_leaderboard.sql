-- 003: Global & League Trophy Leaderboard RPC (Clash Royale-style rankings)
-- Never exposes player UUIDs or PII; returns rank, safe nickname, trophies, league, and is_self flag.

create index if not exists idx_profiles_trophies_desc
  on public.profiles (trophies desc, updated_at asc);

create index if not exists idx_profiles_league_trophies_desc
  on public.profiles (league, trophies desc, updated_at asc);

create or replace function public.get_trophy_leaderboard(
  p_scope text default 'global',
  p_limit int default 30
)
returns table (
  rank int,
  nickname text,
  trophies int,
  league text,
  is_self boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit int := greatest(1, least(coalesce(p_limit, 30), 50));
  v_my_league text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_scope = 'league' then
    select p.league into v_my_league
    from public.profiles p
    where p.id = v_uid;

    return query
    select
      row_number() over (order by p.trophies desc, p.updated_at asc)::int as rank,
      p.nickname,
      p.trophies,
      p.league,
      (p.id = v_uid) as is_self
    from public.profiles p
    where p.league = coalesce(v_my_league, 'bronz')
    order by p.trophies desc, p.updated_at asc
    limit v_limit;
  else
    return query
    select
      row_number() over (order by p.trophies desc, p.updated_at asc)::int as rank,
      p.nickname,
      p.trophies,
      p.league,
      (p.id = v_uid) as is_self
    from public.profiles p
    order by p.trophies desc, p.updated_at asc
    limit v_limit;
  end if;
end;
$$;

revoke all on function public.get_trophy_leaderboard(text, int) from public, anon;
grant execute on function public.get_trophy_leaderboard(text, int) to authenticated;
