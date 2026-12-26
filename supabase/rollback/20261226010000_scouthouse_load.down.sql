-- Destrutivo: exporte os dados de carga antes de executar este rollback.
drop function if exists public.open_training_load(uuid,text,text[]);
drop function if exists public.issue_training_load_link(uuid,integer);
drop function if exists public.read_training_load_form(text);
drop function if exists public.submit_training_load_form(text,integer,integer);
drop function if exists public.correct_training_load(uuid,text,integer,integer,text);
drop function if exists public.close_training_load(uuid);
drop table if exists private.training_load_tokens;
drop table if exists public.training_load_audit;
drop table if exists public.training_load_entries;
drop table if exists public.training_load_sessions;
