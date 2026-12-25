-- 010: Only the server makes up nicknames. The app used to send the name, so a manipulated one could
-- show any text to everybody who met that player or opened the ranking, children included.

-- The same words as packages/core/src/meta/nickname.ts, which names players who are offline
create or replace function private.random_nickname(p_locale text)
returns text
language sql
volatile
set search_path = ''
as $$
  with words as (
    select
      case when p_locale = 'en'
        then array['Brave', 'Tiny', 'Swift', 'Sunny', 'Bright', 'Happy', 'Flying', 'Clever', 'Starry',
          'Cloud', 'Spark', 'Azure', 'Golden', 'Breezy', 'Storm', 'Magic', 'Cosmic']
        else array['Cesur', 'Minik', 'Hızlı', 'Sakin', 'Parlak', 'Neşeli', 'Uçan', 'Zeki', 'Yıldız',
          'Bulut', 'Kıvılcım', 'Mavi', 'Altın', 'Rüzgar', 'Fırtına', 'Güneş', 'Sihirli', 'Kozmik']
      end as adjectives,
      case when p_locale = 'en'
        then array['Fox', 'Dragon', 'Penguin', 'Owl', 'Hedgehog', 'Cat', 'Bunny', 'Panda', 'Wolf',
          'Squirrel', 'Falcon', 'Lion', 'Frog', 'Seal', 'Bear', 'Eagle']
        else array['Tilki', 'Ejder', 'Penguen', 'Baykuş', 'Kirpi', 'Kedi', 'Tavşan', 'Panda', 'Kurt',
          'Sincap', 'Şahin', 'Aslan', 'Kurbağa', 'Fok', 'Ayıcık', 'Kartal']
      end as animals
  )
  select
    adjectives[1 + floor(random() * cardinality(adjectives))::int]
    || animals[1 + floor(random() * cardinality(animals))::int]
    || (10 + floor(random() * 90)::int)
  from words;
$$;

revoke all on function private.random_nickname(text) from public, anon, authenticated;

-- New accounts also keep the language of the phone. They all started in Turkish before, and the app
-- switched to that as soon as the account existed.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_locale text := case when new.raw_user_meta_data ->> 'locale' like 'en%' then 'en' else 'tr' end;
begin
  insert into public.profiles (id, nickname, locale)
  values (new.id, private.random_nickname(v_locale), v_locale)
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function public.reroll_nickname()
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles
  set nickname = private.random_nickname(locale), updated_at = now()
  where id = (select auth.uid())
  returning nickname;
$$;

revoke all on function public.reroll_nickname() from public, anon;
grant execute on function public.reroll_nickname() to authenticated;

-- Preferences lose the nickname, and with it two switches from early testing the app no longer has
drop function if exists public.update_player_preferences(text, text, text, text, text);

create or replace function public.update_player_preferences(
  p_active_theme text default null,
  p_locale text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  select * into v_profile
  from public.profiles
  where id = (select auth.uid())
  for update;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  if p_active_theme is not null and not (v_profile.unlocked_themes ? p_active_theme) then
    raise exception 'Theme is not unlocked' using errcode = '42501';
  end if;
  if p_locale is not null and p_locale not in ('tr', 'en') then
    raise exception 'Invalid locale' using errcode = '22023';
  end if;

  update public.profiles
  set
    active_theme = coalesce(p_active_theme, active_theme),
    locale = coalesce(p_locale, locale),
    updated_at = now()
  where id = v_profile.id
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.update_player_preferences(text, text) from public, anon;
grant execute on function public.update_player_preferences(text, text) to authenticated;
