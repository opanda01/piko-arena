-- 011: The ranking also tells players their own place when they are not among the best. The app only
-- got the top rows and put the player right behind them, so everybody else read "31st".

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
  v_league text;
  v_me public.profiles;
  v_my_rank int;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_me from public.profiles p where p.id = v_uid;
  -- Null ranks everybody
  v_league := case when p_scope = 'league' then coalesce(v_me.league, 'bronz') end;

  return query
  select
    row_number() over (order by p.trophies desc, p.updated_at asc)::int,
    p.nickname,
    p.trophies,
    p.league,
    p.id = v_uid
  from public.profiles p
  where v_league is null or p.league = v_league
  order by p.trophies desc, p.updated_at asc
  limit v_limit;

  -- Whoever reached the same trophies earlier ranks higher
  select 1 + count(*) into v_my_rank
  from public.profiles p
  where (v_league is null or p.league = v_league)
    and (p.trophies > v_me.trophies
      or (p.trophies = v_me.trophies and p.updated_at < v_me.updated_at));

  if v_my_rank > v_limit then
    return query select v_my_rank, v_me.nickname, v_me.trophies, v_me.league, true;
  end if;
end;
$$;

revoke all on function public.get_trophy_leaderboard(text, int) from public, anon;
grant execute on function public.get_trophy_leaderboard(text, int) to authenticated;
