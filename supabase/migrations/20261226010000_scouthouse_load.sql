-- ScoutHouse Load v1.0: collection separate from legacy scout totals, scoped by existing club/category access.
-- Apply to staging first. No existing rows or policies are changed.
create table public.training_load_sessions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  category text not null,
  event_id text not null,
  event_date date not null,
  event_title text not null,
  event_type text not null check(event_type in ('Treino','Jogo')),
  md_tag text not null default '',
  opened_at timestamptz not null default now(),
  opened_by uuid not null,
  closed_at timestamptz,
  unique(team_id,event_id)
);
create index training_load_sessions_week on public.training_load_sessions(team_id,category,event_date);
create table public.training_load_entries (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.training_load_sessions(id) on delete cascade,
  athlete_id text not null,
  athlete_name text not null,
  status text not null default 'pending' check(status in ('pending','received','absent')),
  pse smallint check(pse between 0 and 10),
  minutes smallint check(minutes between 1 and 1440),
  load_ua integer generated always as (pse * minutes) stored,
  responded_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(session_id,athlete_id),
  check ((status='received' and pse is not null and minutes is not null and responded_at is not null)
     or (status<>'received' and pse is null and minutes is null and responded_at is null))
);
create table public.training_load_audit (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.training_load_sessions(id) on delete cascade,
  entry_id uuid references public.training_load_entries(id) on delete cascade,
  actor_id uuid,
  action text not null,
  reason text,
  before_state jsonb,
  after_state jsonb,
  occurred_at timestamptz not null default now()
);
-- Bearer secrets exist only once in the response to an authorized link-issuance RPC.
-- The database retains a SHA-256 digest; the private table is not exposed through PostgREST.
create table private.training_load_tokens (
  entry_id uuid primary key references public.training_load_entries(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table private.training_load_tokens enable row level security;
revoke all on private.training_load_tokens from public, anon, authenticated;
alter table public.training_load_sessions enable row level security;
alter table public.training_load_entries enable row level security;
alter table public.training_load_audit enable row level security;
revoke all on public.training_load_sessions,public.training_load_entries,public.training_load_audit from public,anon,authenticated;
grant select on public.training_load_sessions,public.training_load_entries,public.training_load_audit to authenticated;
create policy training_load_sessions_read on public.training_load_sessions for select to authenticated
 using(private.can_see_category(team_id,category));
create policy training_load_entries_read on public.training_load_entries for select to authenticated
 using(exists(select 1 from public.training_load_sessions s where s.id=session_id and private.can_see_category(s.team_id,s.category)));
create policy training_load_audit_read on public.training_load_audit for select to authenticated
 using(exists(select 1 from public.training_load_sessions s where s.id=session_id and private.can_write_category(s.team_id,s.category)));

create function public.open_training_load(p_team uuid,p_event text,p_athletes text[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare ev public.calendar_events%rowtype; sid uuid; n integer;
begin
  select * into ev from public.calendar_events where team_id=p_team and id=p_event and deleted_at is null for update;
  if not found or not private.can_write_category(p_team,ev.category) then raise exception 'Evento indisponível ou sem permissão. Sincronize o calendário.'; end if;
  if p_athletes is null or cardinality(p_athletes)<1 or cardinality(p_athletes)>100 or array_position(p_athletes,null) is not null then raise exception 'Selecione entre 1 e 100 atletas.'; end if;
  select count(*) into n from public.athletes a where a.team_id=p_team and a.category=ev.category and a.deleted_at is null and a.id=any(p_athletes);
  if n<>cardinality(p_athletes) then raise exception 'Elenco desatualizado, duplicado ou fora da categoria. Sincronize antes de abrir.'; end if;
  insert into public.training_load_sessions(team_id,category,event_id,event_date,event_title,event_type,md_tag,opened_by)
  values(p_team,ev.category,ev.id,ev.date,ev.title,ev.type,ev.md_tag,auth.uid()) returning id into sid;
  insert into public.training_load_entries(session_id,athlete_id,athlete_name)
  select sid,a.id,a.name from public.athletes a where a.team_id=p_team and a.category=ev.category and a.deleted_at is null and a.id=any(p_athletes);
  if (select count(*) from public.training_load_entries where session_id=sid)<>n then raise exception 'Elenco alterado durante abertura. Tente novamente.'; end if;
  insert into public.training_load_audit(session_id,actor_id,action,after_state) values(sid,auth.uid(),'open',jsonb_build_object('athletes',n));
  return sid;
end $$;

create function public.issue_training_load_link(p_entry uuid,p_hours integer default 48) returns text
language plpgsql security definer set search_path='' as $$
declare s public.training_load_sessions%rowtype; e public.training_load_entries%rowtype; token text;
begin
  if p_hours is null or p_hours not between 1 and 72 then raise exception 'Validade entre 1 e 72 horas.'; end if;
  select ls.* into s from public.training_load_sessions ls join public.training_load_entries le on le.session_id=ls.id where le.id=p_entry for update of ls;
  if not found or not private.can_write_category(s.team_id,s.category) then raise exception 'Sem permissão.'; end if;
  if s.closed_at is not null then raise exception 'Coleta encerrada.'; end if;
  select * into e from public.training_load_entries where id=p_entry and session_id=s.id for update;
  if e.status<>'pending' then raise exception 'Apenas atletas pendentes podem receber link.'; end if;
  token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into private.training_load_tokens(entry_id,token_hash,expires_at,used_at)
    values(e.id,sha256(convert_to(token,'UTF8')),now()+make_interval(hours=>p_hours),null)
    on conflict(entry_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,used_at=null;
  insert into public.training_load_audit(session_id,entry_id,actor_id,action,after_state) values(s.id,e.id,auth.uid(),'link_issued',jsonb_build_object('hours',p_hours));
  return token;
end $$;

create function public.read_training_load_form(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
  select jsonb_build_object('athlete_name',e.athlete_name,'category',s.category,'event_title',s.event_title,'event_date',s.event_date,'md_tag',s.md_tag)
    into result from private.training_load_tokens t join public.training_load_entries e on e.id=t.entry_id
    join public.training_load_sessions s on s.id=e.session_id
    where t.token_hash=sha256(convert_to(p_token,'UTF8')) and t.used_at is null and t.expires_at>now() and s.closed_at is null and e.status='pending';
  return result;
end $$;

create function public.submit_training_load_form(p_token text,p_pse integer,p_minutes integer) returns boolean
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

create function public.correct_training_load(p_entry uuid,p_status text,p_pse integer,p_minutes integer,p_reason text) returns void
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

create function public.close_training_load(p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
declare s public.training_load_sessions%rowtype;
begin
  select * into s from public.training_load_sessions where id=p_session for update;
  if not found or not private.can_write_category(s.team_id,s.category) then raise exception 'Sem permissão.'; end if;
  if s.closed_at is not null then return; end if;
  update public.training_load_sessions set closed_at=now() where id=s.id;
  insert into public.training_load_audit(session_id,actor_id,action) values(s.id,auth.uid(),'close');
end $$;

revoke all on function public.open_training_load(uuid,text,text[]),public.issue_training_load_link(uuid,integer),public.correct_training_load(uuid,text,integer,integer,text),public.close_training_load(uuid),public.read_training_load_form(text),public.submit_training_load_form(text,integer,integer) from public,anon,authenticated;
grant execute on function public.open_training_load(uuid,text,text[]),public.issue_training_load_link(uuid,integer),public.correct_training_load(uuid,text,integer,integer,text),public.close_training_load(uuid) to authenticated;
grant execute on function public.read_training_load_form(text),public.submit_training_load_form(text,integer,integer) to anon,authenticated;
