-- Minimal synthetic fixture for closure, matching the relevant columns of the project schema.
create schema private;
grant usage on schema private to authenticated;
create table public.teams(id uuid primary key,name text,created_by uuid);
create table public.team_members(team_id uuid,user_id uuid,role text,categorias text[],primary key(team_id,user_id));
create function private.can_write_match(mid uuid) returns boolean language plpgsql stable security definer set search_path='' as $$ begin
return exists(select 1 from public.matches m join public.team_members tm on tm.team_id=m.team_id where m.id=mid and tm.user_id=auth.uid() and tm.role in ('admin','analista','treinador') and (tm.role='admin' or tm.categorias is null or m.category=any(tm.categorias)));
end $$;
create table public.calendar_events(team_id uuid,id text,category text,type text,title text,date date,inicio_previsto timestamptz,md_tag text default 'MD',deleted_at timestamptz,primary key(team_id,id));
create table public.matches(id uuid primary key,team_id uuid,category text,calendar_event_id text,match_date date,status text,phase text,period smallint,clock_running boolean default false,clock_started_at timestamptz,clock_base_seconds integer default 0,commander_user_id uuid,commander_name text,opponent_goals integer default 0,updated_at timestamptz default now(),finished_at timestamptz,sessions_generated_at timestamptz);
create table public.match_players(match_id uuid,team_id uuid,athlete_id text,athlete_name text,sector text,starter boolean,on_field boolean,dominant_foot text default 'Direita',primary key(match_id,athlete_id));
create table public.match_events(id uuid primary key,match_id uuid,team_id uuid,kind text,athlete_id text,period integer,clock_seconds integer,created_by uuid,created_by_name text default '',created_at timestamptz default now(),deleted_at timestamptz,status text default 'confirmado');
create table public.scout_sessions(team_id uuid,id text,category text,mode text,athlete_id text,athlete_name text,dominant_foot_snapshot text,calendar_date date,periodization_tag text,event_id text,event_title text,event_type text,goals int,assists int,shots int,shots_on_target int,accurate_passes int,wrong_passes int,tackles int,possession_loss int,fouls_committed int,fouls_suffered int,interceptions int,minutes_played int,match_id uuid,created_at timestamptz,updated_at timestamptz,deleted_at timestamptz,primary key(team_id,id));
grant select,insert,update on public.matches,public.match_events,public.match_players,public.scout_sessions to authenticated;
create table public.sessao_registro(id uuid primary key,match_id uuid,team_id uuid,user_id uuid,user_name text,escopo text,inicio timestamptz default now(),fim timestamptz);
grant select on public.sessao_registro to authenticated;
alter table public.sessao_registro enable row level security;
create policy fixture_sessao_select on public.sessao_registro for select to authenticated using (private.can_write_match(match_id));
