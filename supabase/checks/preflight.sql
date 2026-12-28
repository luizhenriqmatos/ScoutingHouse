-- ScoutHouse | preflight de leitura - gate de compatibilidade do Scout ao Vivo 2027
-- Conferir o projeto no dashboard ANTES de executar. Staging: cutlxrjlziehdidkpxqo.
-- Somente SELECT: não faz deploy, não escreve e não lê fichas de atletas.
-- Todos os checks devem retornar OK antes da validação de campo.
-- O catálogo é uma referência estática: ausência, divergência ou erro bloqueia.
with
expected_tables(schema_name,table_name) as (values
 ('public','teams'),('public','calendar_events'),('public','athletes'),
 ('public','matches'),('public','match_players'),('public','match_events'),
 ('public','scout_sessions'),('public','training_load_sessions'),
 ('public','training_load_entries'),('public','training_load_audit'),
 ('private','training_load_tokens')
),
expected_rpc(signature,allow_anon) as (values
 ('public.scout_close_snapshot(uuid)',false),
 ('public.scout_close_match(uuid,jsonb,jsonb,uuid,integer)',false),
 ('public.open_training_load(uuid,text,text[])',false),
 ('public.issue_training_load_link(uuid,integer)',false),
 ('public.correct_training_load(uuid,text,integer,integer,text)',false),
 ('public.close_training_load(uuid)',false),
 ('public.read_training_load_form(text)',true),
 ('public.submit_training_load_form(text,integer,integer)',true)
),
expected_trigger(table_name,trigger_name) as (values
 ('matches','matches_atomic_close_guard'),
 ('match_events','match_events_atomic_close_guard'),
 ('match_players','match_players_atomic_close_guard')
),
expected_match(code) as (values ('oficial'),('amistoso'),('jogo_treino')),
expected_event(code) as (values ('pass_ok'),('pass_bad'),('tackle'),
 ('interception'),('possession_loss'),('shot'),('shot_on_target'),
 ('goal'),('assist'),('foul_committed'),('foul_suffered'),('corner_for'),
 ('corner_against'),('opponent_goal'),('sub_out'),('sub_in'),
 ('period_start'),('period_end')),
checks as (
 select '01 tabela + RLS' as grupo, e.schema_name||'.'||e.table_name as item,
   coalesce(c.relrowsecurity,false) as ok
 from expected_tables e left join pg_namespace n on n.nspname=e.schema_name
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name
   and c.relkind in ('r','p')
 union all
 select '02 RPC + grants',signature,
   coalesce(has_function_privilege('authenticated',to_regprocedure(signature),'EXECUTE'),false)
   and (has_function_privilege('anon',to_regprocedure(signature),'EXECUTE') = allow_anon)
 from expected_rpc
 union all
 select '03 trigger habilitado',e.table_name||'.'||e.trigger_name,
   exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=e.table_name
    and t.tgname=e.trigger_name and t.tgenabled in ('O','A') and not t.tgisinternal)
 from expected_trigger e
 union all
 select '04 protocolo','matches.atomic_close_version',
   exists(select 1 from information_schema.columns where table_schema='public'
    and table_name='matches' and column_name='atomic_close_version' and data_type='smallint')
 union all
 select '05 catálogo partida',e.code,
   exists(select 1 from public.tipo_partida t where t.codigo=e.code)
 from expected_match e
 union all
 select '06 catálogo evento',e.code,
   exists(select 1 from public.tipo_evento t where t.codigo=e.code and t.clube_id is null)
 from expected_event e
 union all
 select '07 acesso carga','anon sem leitura training_load_entries',
   not has_table_privilege('anon',to_regclass('public.training_load_entries'),'SELECT')
 union all
 select '07 acesso carga','staff lê, mas não atualiza diretamente',
   has_table_privilege('authenticated',to_regclass('public.training_load_entries'),'SELECT')
   and not has_table_privilege('authenticated',to_regclass('public.training_load_entries'),'UPDATE')
 union all
 select '07 acesso carga','tokens privados sem leitura anon/staff',
   not has_table_privilege('anon',to_regclass('private.training_load_tokens'),'SELECT')
   and not has_table_privilege('authenticated',to_regclass('private.training_load_tokens'),'SELECT')
)
select grupo,item,case when ok is true then 'OK' else 'BLOQUEIO' end as resultado
from checks order by (ok is true),grupo,item;
