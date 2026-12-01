-- ScoutHouse v2 · catálogo de categorias ampliado (EXPAND, só alarga travas)
-- Antes: Sub-15, Sub-16, Sub-17, Sub-20. Agora também Sub-9, Sub-11, Sub-13, Sub-14 e Profissional.
-- O clube liga as que usa na tabela `categoria` (ativo = true); aqui só se permite gravar os novos nomes.
-- Todas as linhas atuais continuam válidas. Quem escolhe as categorias do clube é o admin (RLS de `categoria`).
-- Status: escrita em 01/12/2026. Aplicar antes de publicar o front que deixa o clube adicionar categorias.

do $$
declare
  catalogo constant text[] := array['Sub-9', 'Sub-11', 'Sub-13', 'Sub-14', 'Sub-15', 'Sub-16', 'Sub-17', 'Sub-20', 'Profissional'];
  t text;
begin
  foreach t in array array['athletes', 'calendar_events', 'scout_sessions', 'athlete_evaluations', 'matches'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_category_check');
    execute format('alter table public.%1$I add constraint %2$I check (category = any (%3$L::text[]))', t, t || '_category_check', catalogo);
  end loop;

  foreach t in array array['team_members', 'team_invites'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_categorias_check');
    execute format('alter table public.%1$I add constraint %2$I check (categorias is null or (cardinality(categorias) > 0 and categorias <@ %3$L::text[]))', t, t || '_categorias_check', catalogo);
  end loop;
end $$;
