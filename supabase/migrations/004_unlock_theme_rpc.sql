-- 004: Direct server-authoritative RPC for unlocking & equipping all 6 arena themes
-- Avoids stale Edge Function price tables and cold starts while preserving FOR UPDATE atomicity.

create or replace function public.unlock_or_equip_theme(p_theme_id text)
returns table (
  outcome text,
  coins int,
  unlocked_themes jsonb,
  active_theme text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cost int;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_cost := case p_theme_id
    when 'meadow' then 0
    when 'autumn' then 180
    when 'frost' then 360
    when 'volcano' then 450
    when 'sakura' then 520
    when 'galaxy' then 680
    else null
  end;

  if v_cost is null then
    raise exception 'Unknown themeId: %', p_theme_id using errcode = '22023';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_uid
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if v_profile.unlocked_themes ? p_theme_id then
    update public.profiles
    set
      active_theme = p_theme_id,
      updated_at = now()
    where id = v_uid
    returning * into v_profile;

    return query select 'equipped'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
    return;
  end if;

  if v_profile.coins < v_cost then
    return query select 'insufficient_coins'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
    return;
  end if;

  update public.profiles
  set
    coins = public.profiles.coins - v_cost,
    unlocked_themes = public.profiles.unlocked_themes || to_jsonb(p_theme_id),
    active_theme = p_theme_id,
    updated_at = now()
  where id = v_uid
  returning * into v_profile;

  return query select 'unlocked'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
end;
$$;

revoke all on function public.unlock_or_equip_theme(text) from public, anon;
grant execute on function public.unlock_or_equip_theme(text) to authenticated;
