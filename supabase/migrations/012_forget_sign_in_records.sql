-- 012: Deleting an account also clears it from the log of the sign-in system. Supabase keeps those
-- entries when the account is gone, and they name the player's email address.

create or replace function public.svc_forget_sign_ins(p_user_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted int;
begin
  delete from auth.audit_log_entries
  where payload ->> 'actor_id' = p_user_id::text
    or payload -> 'traits' ->> 'user_id' = p_user_id::text;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.svc_forget_sign_ins(uuid) from public, anon, authenticated;
grant execute on function public.svc_forget_sign_ins(uuid) to service_role;

-- Shows up in the log of the deployment instead of failing quietly with every deleted account
do $$
begin
  if not has_table_privilege('auth.audit_log_entries', 'DELETE') then
    raise warning 'Sign-in records cannot be deleted here. Turn off "Write audit logs to the database" under Authentication > Audit Logs.';
  end if;
end;
$$;
