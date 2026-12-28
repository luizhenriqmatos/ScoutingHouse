-- Candidate only: requires the offline-hardening client; do not install onto the old Preview database.
begin;
alter table public.sessao_registro add column if not exists sync_confirmed_at timestamptz;
-- Clients never directly mutate observer sessions; only authenticated, checked RPCs.
revoke insert,update,delete,truncate,references,trigger on public.sessao_registro from anon,authenticated;
revoke select on public.sessao_registro from anon;
grant select on public.sessao_registro to authenticated;
comment on column public.sessao_registro.sync_confirmed_at is 'Client attestation: observer explicitly sealed their local outbox; not a guarantee for an unregistered device.';

create or replace function public.scout_confirm_observer_sync(p_match uuid,p_ready boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype;
begin
  if auth.uid() is null or p_ready is null then raise exception 'Sem autenticação ou confirmação inválida.'; end if;
  select * into m from public.matches where id=p_match for update;
  if not found or not private.can_write_match(p_match) or m.status='finished' then raise exception 'Partida indisponível para confirmação.'; end if;
  if not exists(select 1 from public.sessao_registro where match_id=p_match and user_id=auth.uid()) then raise exception 'Observador sem sessão registrada.'; end if;
  update public.sessao_registro set sync_confirmed_at=case when p_ready then clock_timestamp() else null end where match_id=p_match and user_id=auth.uid();
  return true;
end $$;
revoke all on function public.scout_confirm_observer_sync(uuid,boolean) from public,anon;
grant execute on function public.scout_confirm_observer_sync(uuid,boolean) to authenticated;

-- Existing event guard locks the same parent row before inserts and updates.
-- Any actually accepted write invalidates all of that participant's attestations, including old scopes.
create or replace function private.scout_invalidate_observer_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.matches where id=new.match_id and status<>'finished') then
    update public.sessao_registro set sync_confirmed_at=null where match_id=new.match_id and user_id=new.created_by and sync_confirmed_at is not null;
  end if;
  return new;
end $$;
revoke all on function private.scout_invalidate_observer_sync() from public,anon,authenticated;
create trigger match_events_observer_sync_invalidate after insert or update on public.match_events
for each row execute function private.scout_invalidate_observer_sync();

-- Runs inside the existing atomic-close transaction and parent lock.
-- Include closed/transferred sessions: a displaced operator may have unsent events.
create or replace function private.scout_require_observer_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status<>'finished' and new.status='finished' and exists(
    select 1 from public.sessao_registro
    where match_id=new.id and user_id is distinct from new.commander_user_id and sync_confirmed_at is null
  ) then
    raise exception 'OBSERVERS_PENDING: todos os observadores devem confirmar a sincronização.' using errcode='P0001';
  end if;
  return new;
end $$;
revoke all on function private.scout_require_observer_sync() from public,anon,authenticated;
create trigger matches_observer_sync_gate before update on public.matches
for each row execute function private.scout_require_observer_sync();
commit;
