-- Inventário pré-release, somente leitura. Conferir projeto no Dashboard antes.
-- Não é autorização de publicação; a consulta não identifica por si só o ref.
-- A versão registrada NÃO prova que as definições são as esperadas.
select current_database() banco, current_setting('server_version') versao_postgres,
       to_regclass('supabase_migrations.schema_migrations') historico,
       to_regclass('public.teams') clubes,
       to_regclass('public.athletes') atletas,
       to_regclass('public.matches') partidas,
       to_regclass('public.calendar_events') calendario,
       to_regprocedure('private.can_see_category(uuid,text)') leitura,
       to_regprocedure('private.can_write_category(uuid,text)') escrita;
select version from supabase_migrations.schema_migrations order by version;
select status,count(*) as quantidade from public.matches group by status order by status;
select n.nspname as esquema,count(*) as tabelas,
       count(*) filter(where c.relrowsecurity) as tabelas_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','private') and c.relkind in ('r','p') group by 1 order by 1;
-- Cada grupo pode estar presente integralmente, ausente ou parcialmente aplicado.
-- Parcial, histórico divergente ou objeto inesperado => interromper e comparar schema.
select to_regclass('public.training_load_sessions') load_sessions,
       to_regclass('public.training_load_entries') load_entries,
       to_regclass('public.training_load_audit') load_audit,
       to_regclass('private.training_load_tokens') load_tokens,
       to_regprocedure('public.submit_training_load_form(text,integer,integer)') load_submit,
       to_regclass('public.tipo_evento') catalogo_eventos,
       to_regclass('public.tipo_partida') catalogo_partidas,
       to_regprocedure('public.scout_close_match(uuid,jsonb,jsonb,uuid,integer)') fechamento,
       to_regprocedure('public.scout_confirm_observer_sync(uuid,boolean)') observadores,
       to_regprocedure('private.scout_guard_linked_session()') protecao_sessoes;
select chave,valor from public.app_config where chave='build_minimo';
