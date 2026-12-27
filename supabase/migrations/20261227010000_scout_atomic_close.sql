-- Candidate: atomic ScoutHouse live-match closure. Apply to staging only after review.
begin;
alter table public.matches add column if not exists atomic_close_version smallint;
-- Lock against the same parent row as closure. Late actions are preserved for review.
create or replace function private.scout_close_event_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype;
begin
  select * into m from public.matches where id = case when tg_op='DELETE' then old.match_id else new.match_id end for update;
  if m.atomic_close_version is not null then
    if tg_op='INSERT' and new.kind in ('goal','assist','shot','shot_on_target','pass_ok','pass_bad','tackle','possession_loss','foul_committed','foul_suffered','interception','corner_for','corner_against','opponent_goal') then
      new.status := 'revisao';
      return new;
    end if;
    raise exception 'Jogo encerrado: correção tardia precisa de revisão da comissão.' using errcode='P0001';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger match_events_atomic_close_guard before insert or update or delete on public.match_events
for each row execute function private.scout_close_event_guard();

create or replace function private.scout_close_lineup_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype;
begin
  select * into m from public.matches where id = case when tg_op='DELETE' then old.match_id else new.match_id end for update;
  if m.atomic_close_version is not null then
    raise exception 'Jogo encerrado: alteração tardia na relação precisa de revisão.' using errcode='P0001';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger match_players_atomic_close_guard before insert or update or delete on public.match_players
for each row execute function private.scout_close_lineup_guard();

-- A stale client cannot overwrite the closed clock or reopen this version of the match.
create or replace function private.scout_close_match_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.atomic_close_version is not null and
     (new.status,new.phase,new.period,new.clock_running,new.clock_started_at,new.clock_base_seconds,new.finished_at,
      new.sessions_generated_at,new.atomic_close_version,new.commander_user_id,new.commander_name,new.opponent_goals)
     is distinct from
     (old.status,old.phase,old.period,old.clock_running,old.clock_started_at,old.clock_base_seconds,old.finished_at,
      old.sessions_generated_at,old.atomic_close_version,old.commander_user_id,old.commander_name,old.opponent_goals) then
    raise exception 'Jogo encerrado: registro oficial protegido.' using errcode='P0001';
  end if;
  if ((old.status <> 'finished' and new.status='finished') or new.atomic_close_version is distinct from old.atomic_close_version)
     and coalesce(current_setting('scouthouse.closing_atomically',true),'') <> 'on' then
    raise exception 'Encerramento atômico exige a função autorizada.' using errcode='P0001';
  end if;
  return new;
end $$;
create trigger matches_atomic_close_guard before update on public.matches
for each row execute function private.scout_close_match_guard();

-- A single snapshot (not independent pages); row contents are compared again under the match lock.
create or replace function private.scout_close_snapshot(p_match uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'match',to_jsonb(m),
    'players',coalesce((select jsonb_agg(to_jsonb(p) order by p.athlete_id) from public.match_players p where p.match_id=m.id),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.id) from public.match_events e where e.match_id=m.id),'[]'::jsonb))
  from public.matches m where m.id=p_match
$$;
revoke all on function private.scout_close_snapshot(uuid) from public,anon,authenticated;

create or replace function public.scout_close_snapshot(p_match uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.can_write_match(p_match) then raise exception 'Sem acesso ao jogo.'; end if;
  return private.scout_close_snapshot(p_match);
end $$;
revoke all on function public.scout_close_snapshot(uuid) from public,anon;
grant execute on function public.scout_close_snapshot(uuid) to authenticated;

-- Match the client minute rules using confirmed events only, including substitutions and expulsions.
create or replace function private.scout_minutes_for_player(p_match uuid,p_athlete text,p_starter boolean)
returns integer language plpgsql stable set search_path='' as $$
declare k integer; length_s integer; active boolean:=p_starter; expelled boolean:=false; entered integer:=0; total integer:=0; at_s integer; e record;
begin
  for k in 1..4 loop
    select max(clock_seconds) into length_s from public.match_events
      where match_id=p_match and period=k and kind='period_end' and deleted_at is null and coalesce(status,'confirmado')='confirmado';
    if length_s is null then
      if not exists(select 1 from public.match_events where match_id=p_match and period=k and kind='period_start' and deleted_at is null and coalesce(status,'confirmado')='confirmado') then exit; end if;
      length_s:=0;
    end if;
    entered:=0;
    for e in
      with confirmed as (select id,kind,period,clock_seconds,created_at from public.match_events
        where match_id=p_match and athlete_id=p_athlete and deleted_at is null and coalesce(status,'confirmado')='confirmado'),
      second_yellow as (select period,clock_seconds,created_at,id from confirmed where kind='cartao_amarelo' order by period,clock_seconds,created_at,id offset 1 limit 1),
      moves as (select id,kind,period,clock_seconds,created_at from confirmed where kind in ('sub_in','sub_out','cartao_vermelho','cartao_vermelho_2o_amarelo')
        union all select id,'cartao_vermelho_2o_amarelo',period,clock_seconds,created_at from second_yellow where not exists(select 1 from confirmed where kind='cartao_vermelho_2o_amarelo'))
      select * from moves where period=k order by clock_seconds,created_at,id
    loop
      if expelled then continue; end if;
      at_s:=least(greatest(e.clock_seconds,0),length_s);
      if e.kind in ('cartao_vermelho','cartao_vermelho_2o_amarelo') then expelled:=true; end if;
      if e.kind in ('sub_out','cartao_vermelho','cartao_vermelho_2o_amarelo') and active then
        total:=total+at_s-entered; active:=false;
      elsif e.kind='sub_in' and not active then active:=true; entered:=at_s; end if;
    end loop;
    if active then total:=total+length_s-entered; end if;
  end loop;
  return floor(total/60.0+0.5)::integer;
end $$;
revoke all on function private.scout_minutes_for_player(uuid,text,boolean) from public,anon,authenticated;

-- All writes (final event, sessions and match state) commit together or roll back together.
create or replace function public.scout_close_match(p_match uuid,p_snapshot jsonb,p_sessions jsonb,p_end_id uuid,p_seconds integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype; s record; p public.match_players%rowtype;
        evt public.calendar_events%rowtype; ts timestamptz:=clock_timestamp();
begin
  if auth.uid() is null or not private.can_write_match(p_match) then raise exception 'Sem acesso ao jogo.'; end if;
  select * into m from public.matches where id=p_match for update;
  if not found or m.commander_user_id is distinct from auth.uid() then raise exception 'Somente o comando encerra o jogo.'; end if;
  -- Retry after lost HTTP response returns already-persisted sessions, without modifying them.
  if m.atomic_close_version=1 and m.status='finished' then
    return jsonb_build_object('already_closed',true,'sessions',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.scout_sessions x where x.match_id=m.id and x.team_id=m.team_id and x.deleted_at is null),'[]'::jsonb));
  end if;
  if m.status='finished' then raise exception 'Fechamento legado: confira manualmente antes de gerar novas sessões.'; end if;
  if p_snapshot is null or private.scout_close_snapshot(p_match) is distinct from p_snapshot then
    raise exception 'SNAPSHOT_CHANGED: chegaram registros ou mudanças; atualize e tente novamente.' using errcode='P0001';
  end if;
  if m.phase='pre' or m.status<>'live' or p_seconds is null or p_seconds<0 or p_seconds>86400 then
    raise exception 'Partida ou relógio inválido para encerramento.';
  end if;
  if exists(select 1 from public.scout_sessions x where x.match_id=m.id and x.team_id=m.team_id) then
    raise exception 'Já existem sessões para este jogo: revisão necessária; nada foi sobrescrito.';
  end if;
  select * into evt from public.calendar_events where team_id=m.team_id and id=m.calendar_event_id and category=m.category and deleted_at is null;
  if not found or evt.type<>'Jogo' then raise exception 'Compromisso de jogo não encontrado.'; end if;
  if m.phase in ('first','second') then
    if p_end_id is null then raise exception 'Identificador do fim de período obrigatório.'; end if;
    insert into public.match_events(id,team_id,match_id,kind,period,clock_seconds,created_by,created_by_name,created_at)
    values(p_end_id,m.team_id,m.id,'period_end',m.period,p_seconds,auth.uid(),m.commander_name,ts);
  elsif p_end_id is not null then raise exception 'Fim de período duplicado.'; end if;
  if jsonb_typeof(p_sessions) is distinct from 'array' or jsonb_array_length(p_sessions)>100 or jsonb_array_length(p_sessions)=0 then
    raise exception 'Relação de sessões inválida.';
  end if;
  for s in select * from jsonb_to_recordset(p_sessions) as x(athlete_id text, minutes_played integer,
    goals integer,assists integer,shots integer,shots_on_target integer,accurate_passes integer,wrong_passes integer,
    tackles integer,possession_loss integer,fouls_committed integer,fouls_suffered integer,interceptions integer)
  loop
    select * into p from public.match_players where match_id=m.id and athlete_id=s.athlete_id;
    if not found or s.minutes_played is null or s.minutes_played<0 or s.minutes_played>1440 then raise exception 'Atleta ou minutos inválidos.'; end if;
    -- Recalculate every metric and minutes against confirmed server events.
    if s.minutes_played is distinct from private.scout_minutes_for_player(m.id,p.athlete_id,p.starter) then raise exception 'Minutagem divergente dos eventos confirmados.'; end if;
    if (s.goals,s.assists,s.shots,s.shots_on_target,s.accurate_passes,s.wrong_passes,s.tackles,s.possession_loss,s.fouls_committed,s.fouls_suffered,s.interceptions)
      is distinct from (select row(count(*) filter(where kind='goal')::integer,count(*) filter(where kind='assist')::integer,
        count(*) filter(where kind in ('goal','shot','shot_on_target'))::integer,count(*) filter(where kind in ('goal','shot_on_target'))::integer,
        count(*) filter(where kind='pass_ok')::integer,count(*) filter(where kind='pass_bad')::integer,count(*) filter(where kind='tackle')::integer,
        count(*) filter(where kind='possession_loss')::integer,count(*) filter(where kind='foul_committed')::integer,count(*) filter(where kind='foul_suffered')::integer,count(*) filter(where kind='interception')::integer)
        from public.match_events where match_id=m.id and athlete_id=p.athlete_id and deleted_at is null and coalesce(status,'confirmado')='confirmado') then
      raise exception 'Contagens divergentes dos eventos confirmados.';
    end if;
    insert into public.scout_sessions(team_id,id,category,mode,athlete_id,athlete_name,dominant_foot_snapshot,calendar_date,periodization_tag,event_id,event_title,event_type,
      goals,assists,shots,shots_on_target,accurate_passes,wrong_passes,tackles,possession_loss,fouls_committed,fouls_suffered,interceptions,minutes_played,match_id,created_at,updated_at)
    values(m.team_id,'match-'||m.id||'-'||p.athlete_id,m.category,'game',p.athlete_id,p.athlete_name,p.dominant_foot,evt.date,coalesce(nullif(evt.md_tag,''),'MD'),evt.id,evt.title,'Jogo',
      s.goals,s.assists,s.shots,s.shots_on_target,s.accurate_passes,s.wrong_passes,s.tackles,s.possession_loss,s.fouls_committed,s.fouls_suffered,s.interceptions,s.minutes_played,m.id,ts,ts);
  end loop;
  -- Every starter and every confirmed player action must be represented (including zero-minute starters).
  if exists(select 1 from public.match_players mp where mp.match_id=m.id and (mp.starter or exists(select 1 from public.match_events e where e.match_id=m.id and e.athlete_id=mp.athlete_id and e.kind in ('goal','assist','shot','shot_on_target','pass_ok','pass_bad','tackle','possession_loss','foul_committed','foul_suffered','interception','sub_in') and e.deleted_at is null and coalesce(e.status,'confirmado')='confirmado'))
    and not exists(select 1 from public.scout_sessions x where x.match_id=m.id and x.athlete_id=mp.athlete_id and x.team_id=m.team_id)) then
    raise exception 'Sessões incompletas para atletas relacionados.';
  end if;
  perform set_config('scouthouse.closing_atomically','on',true);
  update public.matches set status='finished',phase='done',clock_running=false,clock_started_at=null,clock_base_seconds=p_seconds,
    finished_at=ts,sessions_generated_at=ts,updated_at=ts,atomic_close_version=1 where id=m.id;
  return jsonb_build_object('already_closed',false,'sessions',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.scout_sessions x where x.match_id=m.id and x.team_id=m.team_id and x.deleted_at is null),'[]'::jsonb));
end $$;
revoke all on function public.scout_close_match(uuid,jsonb,jsonb,uuid,integer) from public,anon;
grant execute on function public.scout_close_match(uuid,jsonb,jsonb,uuid,integer) to authenticated;
commit;
