-- SOMENTE LEITURA. Executar no projeto correto após as cinco migrations do release.
-- Não substitui conferir a identidade do projeto, backup recuperável e filas.
-- Nenhum dado individual é retornado. Erro, BLOQUEIO ou ausência de linha = NO-GO.
with expected_triggers(tbl,trg,fn,events) as (values
 ('scout_sessions','scout_sessions_linked_guard','scout_guard_linked_session',31),
 ('match_players','match_players_identity_guard','scout_guard_match_child_identity',19),
 ('match_events','match_events_identity_guard','scout_guard_match_child_identity',19),
 ('matches','matches_release_identity_guard','scout_guard_match_identity',31)
), checks(item,ok) as (
 select 'trigger '||e.trg, exists(
   select 1 from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   join pg_namespace n on n.oid=p.pronamespace
   where t.tgrelid=to_regclass('public.'||e.tbl)
    and t.tgname=e.trg and t.tgenabled in ('O','A') and not t.tgisinternal
    and t.tgtype=e.events and p.proname=e.fn and n.nspname='private'
    and not p.prosecdef and coalesce('search_path=""'=any(p.proconfig),false)
    and not has_function_privilege('anon',p.oid,'EXECUTE')
    and not has_function_privilege('authenticated',p.oid,'EXECUTE'))
 from expected_triggers e
 union all
 select 'tabelas public/private com RLS',not exists(
   select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','private') and c.relkind in ('r','p') and not c.relrowsecurity)
 union all
 select 'nenhuma partida em preparação ou ao vivo',not exists(
   select 1 from public.matches where status is distinct from 'finished')
 union all
 select 'estado consistente da partida atômica',not exists(
   select 1 from public.matches where atomic_close_version is not null and
     (atomic_close_version<>1 or status<>'finished' or sessions_generated_at is null or finished_at is null))
 union all
 select 'sem sessão oficial sem vínculo ou eliminada',not exists(
   select 1 from public.scout_sessions s
   where s.id like 'match-%' and (s.match_id is null or s.deleted_at is not null))
 union all
 select 'vínculo oficial com clube e categoria consistentes',not exists(
   select 1 from public.scout_sessions s join public.matches m on m.id=s.match_id
   where s.team_id is distinct from m.team_id or s.category is distinct from m.category)
 union all
 select 'sem duplicação de atleta em partida atômica',not exists(
   select 1 from public.scout_sessions s join public.matches m on m.id=s.match_id
   where m.atomic_close_version=1 group by s.match_id,s.athlete_id having count(*)>1)
 union all
 select 'sessões atômicas conciliadas com eventos e minutos',not exists(
   select 1 from public.scout_sessions s join public.matches m on m.id=s.match_id
   left join public.match_players p on p.match_id=m.id and p.athlete_id=s.athlete_id
   where m.atomic_close_version=1 and (
     p.athlete_id is null or s.deleted_at is not null
     or s.minutes_played is distinct from private.scout_minutes_for_player(m.id,p.athlete_id,p.starter)
     or (s.goals,s.assists,s.shots,s.shots_on_target,s.accurate_passes,s.wrong_passes,s.tackles,
         s.possession_loss,s.fouls_committed,s.fouls_suffered,s.interceptions)
        is distinct from (select row(
          count(*) filter(where kind='goal')::integer,count(*) filter(where kind='assist')::integer,
          count(*) filter(where kind in ('goal','shot','shot_on_target'))::integer,
          count(*) filter(where kind in ('goal','shot_on_target'))::integer,
          count(*) filter(where kind='pass_ok')::integer,count(*) filter(where kind='pass_bad')::integer,
          count(*) filter(where kind='tackle')::integer,count(*) filter(where kind='possession_loss')::integer,
          count(*) filter(where kind='foul_committed')::integer,count(*) filter(where kind='foul_suffered')::integer,
          count(*) filter(where kind='interception')::integer)
          from public.match_events where match_id=m.id and athlete_id=s.athlete_id
           and deleted_at is null and coalesce(status,'confirmado')='confirmado')))
 union all
 select 'sem titular ou atleta observado ausente no relatório atômico',not exists(
   select 1 from public.matches m join public.match_players p on p.match_id=m.id
   where m.atomic_close_version=1 and
     (p.starter or exists(select 1 from public.match_events e where e.match_id=m.id
       and e.athlete_id=p.athlete_id and e.kind in ('goal','assist','shot','shot_on_target','pass_ok','pass_bad',
       'tackle','possession_loss','foul_committed','foul_suffered','interception','sub_in')
       and e.deleted_at is null and coalesce(e.status,'confirmado')='confirmado'))
   and not exists(select 1 from public.scout_sessions s where s.match_id=m.id
     and s.athlete_id=p.athlete_id and s.team_id=m.team_id and s.deleted_at is null))
)
select item,case when ok is true then 'OK' else 'BLOQUEIO' end resultado
from checks order by (ok is true),item;
