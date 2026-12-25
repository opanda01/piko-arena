-- 008: svc_unlock_player_theme failed on every purchase. "unlocked_themes" is both a result column of
-- the function and a column of the table, so PostgreSQL refused the update as ambiguous.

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
    coins = public.profiles.coins - p_cost,
    unlocked_themes = public.profiles.unlocked_themes || to_jsonb(p_theme_id),
    active_theme = p_theme_id,
    updated_at = now()
  where id = p_user_id
  returning * into v_profile;

  return query select 'unlocked'::text, v_profile.coins, v_profile.unlocked_themes, v_profile.active_theme;
end;
$$;

revoke all on function public.svc_unlock_player_theme(uuid, text, int) from public, anon, authenticated;
grant execute on function public.svc_unlock_player_theme(uuid, text, int) to service_role;
