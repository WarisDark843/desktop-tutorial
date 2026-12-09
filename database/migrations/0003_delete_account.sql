-- PRICEX: self-service account deletion (spec: account deletion with re-authentication).
-- Deletes ONLY the calling user's own auth record; user-owned rows cascade via FKs.
-- The app re-checks the password before calling this.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  insert into public.audit_logs (actor, action, entity, entity_id, reason) values (uid, 'delete', 'account', uid::text, 'self-service');
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
