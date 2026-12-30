-- Revert only before collecting v2 data. Do not discard sensitive/partial responses to roll back an app.
begin;
do $$
begin
 if exists(select 1 from private.training_load_monitoring) or exists(select 1 from public.training_load_entries where status='partial' or (status='pending' and minutes is not null)) or exists(select 1 from public.training_load_audit where action='staff_minutes') then
  raise exception 'ROLLBACK BLOCKED: monitoring data exists. Retain schema; use compatible frontend rollback.';
 end if;
end $$;
create or replace function public.submit_training_load_form(p_token text,p_pse integer,p_minutes integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare eid uuid; s public.training_load_sessions%rowtype; e public.training_load_entries%rowtype;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_pse is null or p_pse not between 0 and 10 or p_minutes is null or p_minutes not between 1 and 1440 then return false; end if;
  select entry_id into eid from private.training_load_tokens where token_hash=sha256(convert_to(p_token,'UTF8'));
  if not found then return false; end if;
  -- Lock order session -> entry -> token, the same as issue/correction/close.
  select ls.* into s from public.training_load_sessions ls join public.training_load_entries le on le.session_id=ls.id where le.id=eid for update of ls;
  if not found or s.closed_at is not null then return false; end if;
  select * into e from public.training_load_entries where id=eid and session_id=s.id for update;
  if not found or e.status<>'pending' then return false; end if;
  update private.training_load_tokens set used_at=now() where entry_id=eid and token_hash=sha256(convert_to(p_token,'UTF8')) and used_at is null and expires_at>now();
  if not found then return false; end if;
  update public.training_load_entries set status='received',pse=p_pse,minutes=p_minutes,responded_at=now(),updated_at=now() where id=eid;
  insert into public.training_load_audit(session_id,entry_id,action,before_state,after_state)
  values(s.id,eid,'athlete_response',jsonb_build_object('status','pending'),jsonb_build_object('status','received','pse',p_pse,'minutes',p_minutes));
  return true;
end $$;


create or replace function public.correct_training_load(p_entry uuid,p_status text,p_pse integer,p_minutes integer,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.training_load_sessions%rowtype; e public.training_load_entries%rowtype;
begin
  select ls.* into s from public.training_load_sessions ls join public.training_load_entries le on le.session_id=ls.id where le.id=p_entry for update of ls;
  if not found or not private.can_write_category(s.team_id,s.category) then raise exception 'Sem permissão.'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 300 then raise exception 'Informe a razão da correção (3–300 caracteres).'; end if;
  if p_status is null or p_status not in ('pending','received','absent') or
     (p_status='received' and (p_pse is null or p_pse not between 0 and 10 or p_minutes is null or p_minutes not between 1 and 1440)) or
     (p_status<>'received' and (p_pse is not null or p_minutes is not null)) then raise exception 'Dados de carga inválidos.'; end if;
  select * into e from public.training_load_entries where id=p_entry and session_id=s.id for update;
  if not found then raise exception 'Registro não encontrado.'; end if;
  update public.training_load_entries set status=p_status,pse=p_pse,minutes=p_minutes,responded_at=case when p_status='received' then coalesce(e.responded_at,now()) end,updated_at=now() where id=e.id;
  delete from private.training_load_tokens where entry_id=e.id;
  insert into public.training_load_audit(session_id,entry_id,actor_id,action,reason,before_state,after_state)
  values(s.id,e.id,auth.uid(),'staff_correction',btrim(p_reason),jsonb_build_object('status',e.status,'pse',e.pse,'minutes',e.minutes),jsonb_build_object('status',p_status,'pse',p_pse,'minutes',p_minutes));
end $$;


drop function public.read_training_load_form_v2(text),public.submit_training_load_form_v2(text,integer,boolean,text[],integer,text),public.set_training_load_minutes(uuid,integer),public.read_training_load_monitoring(uuid);
drop function private.submit_training_load_monitoring(text,integer,boolean,text[],integer,text);
drop table private.training_load_monitoring;
alter table public.training_load_entries drop constraint training_load_entries_status_check,drop constraint training_load_entries_check;
alter table public.training_load_entries add constraint training_load_entries_status_check check(status in ('pending','received','absent'));
alter table public.training_load_entries add constraint training_load_entries_check check ((status='received' and pse is not null and minutes is not null and responded_at is not null) or (status<>'received' and pse is null and minutes is null and responded_at is null));
commit;
