-- Athlete-reported effort and discomfort; minutes recorded exclusively by authorized staff.
-- Existing received/absent/pending records remain unchanged. Apply to staging before production.
begin;
alter table public.training_load_entries drop constraint training_load_entries_status_check;
alter table public.training_load_entries drop constraint training_load_entries_check;
alter table public.training_load_entries add constraint training_load_entries_status_check check(status in ('pending','partial','received','absent'));
alter table public.training_load_entries add constraint training_load_entries_check check (
 (status='received' and pse is not null and minutes is not null and responded_at is not null)
 or (status='partial' and pse is not null and minutes is null and responded_at is not null)
 or (status='pending' and pse is null and responded_at is null)
 or (status='absent' and pse is null and minutes is null and responded_at is null)
);
-- Sensitive athlete data is excluded from bulk load tables, exports and general audit.
-- Each self-report is retained independently; a correction never overwrites it.
create table private.training_load_monitoring (
 id bigint generated always as identity primary key,
 entry_id uuid not null references public.training_load_entries(id) on delete cascade,
 responded_at timestamptz not null,
 reported boolean not null,
 regions text[] not null,
 intensity smallint not null,
 notes text not null default '',
 check (char_length(notes)<=500),
 check (array_position(regions,null) is null and regions <@ array['lombar','quadril_virilha','coxa_anterior','coxa_posterior','joelho','panturrilha','tornozelo','pe']::text[]),
 check ((reported and cardinality(regions) between 1 and 8 and intensity between 1 and 10)
        or (not reported and cardinality(regions)=0 and intensity=0))
);
create index training_load_monitoring_entry on private.training_load_monitoring(entry_id,responded_at desc);
alter table private.training_load_monitoring enable row level security;
revoke all on private.training_load_monitoring from public,anon,authenticated;
revoke all on sequence private.training_load_monitoring_id_seq from public,anon,authenticated;

create function public.read_training_load_form_v2(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
 select jsonb_build_object('event_title',s.event_title,'event_date',s.event_date,'event_type',s.event_type,'md_tag',s.md_tag) into result
 from private.training_load_tokens t join public.training_load_entries e on e.id=t.entry_id
 join public.training_load_sessions s on s.id=e.session_id
 where t.token_hash=sha256(convert_to(p_token,'UTF8')) and t.used_at is null and t.expires_at>now() and s.closed_at is null and e.status='pending';
 return result;
end $$;

-- Internal implementation unavailable via public API; nullable pain only for legacy clients.
create function private.submit_training_load_monitoring(p_token text,p_pse integer,p_reported boolean,p_regions text[],p_intensity integer,p_notes text) returns boolean
language plpgsql security definer set search_path='' as $$
declare eid uuid; s public.training_load_sessions%rowtype; e public.training_load_entries%rowtype; at_time timestamptz:=now(); next_status text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_pse is null or p_pse not between 0 and 10 then return false; end if;
 if p_reported is not null then
   if p_regions is null or p_intensity is null or p_notes is null or char_length(p_notes)>500 or array_position(p_regions,null) is not null
      or not (p_regions <@ array['lombar','quadril_virilha','coxa_anterior','coxa_posterior','joelho','panturrilha','tornozelo','pe']::text[])
      or (select count(distinct v) from unnest(p_regions) v)<>cardinality(p_regions)
      or (p_reported and (cardinality(p_regions) not between 1 and 8 or p_intensity not between 1 and 10))
      or (not p_reported and (cardinality(p_regions)<>0 or p_intensity<>0)) then return false; end if;
 end if;
 select entry_id into eid from private.training_load_tokens where token_hash=sha256(convert_to(p_token,'UTF8'));
 if not found then return false; end if;
 select ls.* into s from public.training_load_sessions ls join public.training_load_entries le on le.session_id=ls.id where le.id=eid for update of ls;
 if not found or s.closed_at is not null then return false; end if;
 select * into e from public.training_load_entries where id=eid and session_id=s.id for update;
 if not found or e.status<>'pending' then return false; end if;
 update private.training_load_tokens set used_at=at_time where entry_id=eid and token_hash=sha256(convert_to(p_token,'UTF8')) and used_at is null and expires_at>at_time;
 if not found then return false; end if;
 next_status:=case when e.minutes is null then 'partial' else 'received' end;
 update public.training_load_entries set status=next_status,pse=p_pse,responded_at=at_time,updated_at=at_time where id=eid;
 if p_reported is not null then
   insert into private.training_load_monitoring(entry_id,responded_at,reported,regions,intensity,notes)
   values(eid,at_time,p_reported,p_regions,p_intensity,btrim(p_notes));
 end if;
 insert into public.training_load_audit(session_id,entry_id,action,before_state,after_state)
 values(s.id,eid,'athlete_response',jsonb_build_object('status','pending'),jsonb_build_object('status',next_status,'pse',p_pse,'minutes',e.minutes));
 return true;
end $$;
revoke all on function private.submit_training_load_monitoring(text,integer,boolean,text[],integer,text) from public,anon,authenticated;

create function public.submit_training_load_form_v2(p_token text,p_pse integer,p_reported boolean,p_regions text[],p_intensity integer,p_notes text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_reported is null then
  -- Athlete may explicitly decline the optional pain questions.
  -- Never accept hidden pain details or free text alongside a declined answer.
  if coalesce(cardinality(p_regions),0)<>0 or p_intensity is not null or coalesce(p_notes,'')<>'' then return false; end if;
  return private.submit_training_load_monitoring(p_token,p_pse,null,null,null,null);
 end if;
 return private.submit_training_load_monitoring(p_token,p_pse,p_reported,p_regions,p_intensity,p_notes);
end $$;
-- Compatibility: cached old UI cannot set athlete minutes; its PSE remains usable and pain is unreported.
create or replace function public.submit_training_load_form(p_token text,p_pse integer,p_minutes integer) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 return private.submit_training_load_monitoring(p_token,p_pse,null,null,null,null);
end $$;

create function public.set_training_load_minutes(p_entry uuid,p_minutes integer) returns void
language plpgsql security definer set search_path='' as $$
declare s public.training_load_sessions%rowtype; e public.training_load_entries%rowtype; next_status text;
begin
 if p_minutes is null or p_minutes not between 1 and 1440 then raise exception 'Minutos inválidos (1–1440).'; end if;
 select ls.* into s from public.training_load_sessions ls join public.training_load_entries le on le.session_id=ls.id where le.id=p_entry for update of ls;
 if not found or not private.can_write_category(s.team_id,s.category) then raise exception 'Sem permissão.'; end if;
 select * into e from public.training_load_entries where id=p_entry and session_id=s.id for update;
 if not found or e.status='absent' then raise exception 'Atleta ausente ou registro indisponível.'; end if;
 next_status:=case when e.pse is null then 'pending' else 'received' end;
 if e.minutes=p_minutes then return; end if;
 update public.training_load_entries set status=next_status,minutes=p_minutes,updated_at=now() where id=e.id;
 insert into public.training_load_audit(session_id,entry_id,actor_id,action,before_state,after_state)
 values(s.id,e.id,auth.uid(),'staff_minutes',jsonb_build_object('status',e.status,'pse',e.pse,'minutes',e.minutes),jsonb_build_object('status',next_status,'pse',e.pse,'minutes',p_minutes));
end $$;

create function public.read_training_load_monitoring(p_entry uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s public.training_load_sessions%rowtype; result jsonb;
begin
 select ls.* into s from public.training_load_sessions ls join public.training_load_entries e on e.session_id=ls.id where e.id=p_entry;
 if not found or not private.can_write_category(s.team_id,s.category) then raise exception 'Sem permissão.'; end if;
 select jsonb_build_object('reported',m.reported,'regions',m.regions,'intensity',m.intensity,'notes',m.notes,'responded_at',m.responded_at) into result
 from private.training_load_monitoring m join public.training_load_entries e on e.id=m.entry_id
 where m.entry_id=p_entry and e.status in ('partial','received') and m.responded_at=e.responded_at order by m.id desc limit 1;
 return result;
end $$;

create or replace function public.correct_training_load(p_entry uuid,p_status text,p_pse integer,p_minutes integer,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.training_load_sessions%rowtype; e public.training_load_entries%rowtype;
begin
  select ls.* into s from public.training_load_sessions ls join public.training_load_entries le on le.session_id=ls.id where le.id=p_entry for update of ls;
  if not found or not private.can_write_category(s.team_id,s.category) then raise exception 'Sem permissão.'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 300 then raise exception 'Informe a razão da correção (3–300 caracteres).'; end if;
  if p_status is null or p_status not in ('pending','partial','received','absent') or
     (p_status='received' and (p_pse is null or p_pse not between 0 and 10 or p_minutes is null or p_minutes not between 1 and 1440)) or
     (p_status='partial' and (p_pse is null or p_pse not between 0 and 10 or p_minutes is not null)) or
     (p_status='pending' and (p_pse is not null or (p_minutes is not null and p_minutes not between 1 and 1440))) or
     (p_status='absent' and (p_pse is not null or p_minutes is not null)) then raise exception 'Dados de carga inválidos.'; end if;
  select * into e from public.training_load_entries where id=p_entry and session_id=s.id for update;
  if not found then raise exception 'Registro não encontrado.'; end if;
  update public.training_load_entries set status=p_status,pse=p_pse,minutes=p_minutes,responded_at=case when p_status in ('partial','received') then coalesce(e.responded_at,now()) end,updated_at=now() where id=e.id;
  delete from private.training_load_tokens where entry_id=e.id;
  insert into public.training_load_audit(session_id,entry_id,actor_id,action,reason,before_state,after_state)
  values(s.id,e.id,auth.uid(),'staff_correction',btrim(p_reason),jsonb_build_object('status',e.status,'pse',e.pse,'minutes',e.minutes),jsonb_build_object('status',p_status,'pse',p_pse,'minutes',p_minutes));
end $$;


revoke all on function public.read_training_load_form_v2(text),public.submit_training_load_form_v2(text,integer,boolean,text[],integer,text),public.set_training_load_minutes(uuid,integer),public.read_training_load_monitoring(uuid) from public,anon,authenticated;
grant execute on function public.read_training_load_form_v2(text),public.submit_training_load_form_v2(text,integer,boolean,text[],integer,text) to anon,authenticated;
grant execute on function public.set_training_load_minutes(uuid,integer),public.read_training_load_monitoring(uuid) to authenticated;
commit;
