-- Read-only additional gate for offline-hardening; combine with preflight.sql.
with checks(name,ok) as (values
 ('observer table RLS',coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.sessao_registro')),false)),
 ('sync confirmation column',exists(select 1 from information_schema.columns where table_schema='public' and table_name='sessao_registro' and column_name='sync_confirmed_at' and data_type='timestamp with time zone')),
 ('observer RPC authenticated',coalesce(has_function_privilege('authenticated',to_regprocedure('public.scout_confirm_observer_sync(uuid,boolean)'),'EXECUTE'),false)),
 ('observer RPC not anonymous',coalesce(not has_function_privilege('anon',to_regprocedure('public.scout_confirm_observer_sync(uuid,boolean)'),'EXECUTE'),false)),
 ('observer table read only to staff',coalesce(has_table_privilege('authenticated',to_regclass('public.sessao_registro'),'SELECT') and not has_table_privilege('authenticated',to_regclass('public.sessao_registro'),'UPDATE') and not has_table_privilege('authenticated',to_regclass('public.sessao_registro'),'INSERT') and not has_table_privilege('authenticated',to_regclass('public.sessao_registro'),'DELETE'),false)),
 ('observer close gate enabled',exists(select 1 from pg_trigger where tgrelid=to_regclass('public.matches') and tgname='matches_observer_sync_gate' and tgenabled in ('O','A') and not tgisinternal)),
 ('observer invalidation enabled',exists(select 1 from pg_trigger where tgrelid=to_regclass('public.match_events') and tgname='match_events_observer_sync_invalidate' and tgenabled in ('O','A') and not tgisinternal))
)
select name,case when ok then 'OK' else 'BLOQUEIO' end resultado from checks order by ok,name;
