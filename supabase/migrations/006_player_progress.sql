-- 006: Trophy road, hero mastery, Piko Boxes, daily quests and cosmetics.
-- The rules live in packages/core (bundled into the Edge Functions). This table only stores the
-- resulting state, and only the service role can write it.

create table if not exists public.player_progress (
  player_id uuid primary key references public.profiles(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  version int not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.player_progress enable row level security;
revoke all on table public.player_progress from public, anon, authenticated;
grant select on table public.player_progress to authenticated;
grant select, insert, update, delete on table public.player_progress to service_role;

drop policy if exists "player_progress_own_read" on public.player_progress;
create policy "player_progress_own_read"
  on public.player_progress for select
  to authenticated
  using (player_id = (select auth.uid()));

-- Saves a new state together with the coins and arenas it grants. Returns saved = false when
-- another request changed the row first; the caller then reads again and retries.
create or replace function public.svc_save_progress(
  p_user_id uuid,
  p_expected_version int,
  p_state jsonb,
  p_coins_delta int default 0,
  p_new_themes jsonb default '[]'::jsonb
)
returns table (saved boolean, coins int, unlocked_themes jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_version int;
begin
  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select p.version into v_version
  from public.player_progress p
  where p.player_id = p_user_id;

  if coalesce(v_version, 0) <> p_expected_version or v_profile.coins + p_coins_delta < 0 then
    return query select false, v_profile.coins, v_profile.unlocked_themes;
    return;
  end if;

  insert into public.player_progress as p (player_id, state, version, updated_at)
  values (p_user_id, p_state, 1, now())
  on conflict (player_id) do update
  set state = excluded.state, version = p.version + 1, updated_at = now();

  update public.profiles pr
  set
    coins = pr.coins + p_coins_delta,
    unlocked_themes = pr.unlocked_themes || (
      select coalesce(jsonb_agg(theme), '[]'::jsonb)
      from jsonb_array_elements(p_new_themes) as theme
      where not pr.unlocked_themes @> theme
    ),
    updated_at = now()
  where pr.id = p_user_id
  returning * into v_profile;

  return query select true, v_profile.coins, v_profile.unlocked_themes;
end;
$$;

revoke all on function public.svc_save_progress(uuid, int, jsonb, int, jsonb) from public, anon, authenticated;
grant execute on function public.svc_save_progress(uuid, int, jsonb, int, jsonb) to service_role;

-- When a guest keeps the progress of this device on an existing account, the collection moves too.
create or replace function public.svc_transfer_progress(
  p_anon_user_id uuid,
  p_target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.player_progress where player_id = p_target_user_id;
  update public.player_progress
  set player_id = p_target_user_id, version = version + 1, updated_at = now()
  where player_id = p_anon_user_id;
end;
$$;

revoke all on function public.svc_transfer_progress(uuid, uuid) from public, anon, authenticated;
grant execute on function public.svc_transfer_progress(uuid, uuid) to service_role;
