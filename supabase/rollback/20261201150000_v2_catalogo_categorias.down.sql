-- Volta às quatro categorias. FALHA se já existir linha com categoria nova (Sub-9, Sub-11, Sub-13, Sub-14, Profissional):
-- nesse caso mova ou apague essas linhas antes. Não apague dados sem o clube concordar.
do $$
declare
  antigas constant text[] := array['Sub-15', 'Sub-16', 'Sub-17', 'Sub-20'];
  t text;
begin
  foreach t in array array['athletes', 'calendar_events', 'scout_sessions', 'athlete_evaluations', 'matches'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_category_check');
    execute format('alter table public.%1$I add constraint %2$I check (category = any (%3$L::text[]))', t, t || '_category_check', antigas);
  end loop;
  foreach t in array array['team_members', 'team_invites'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_categorias_check');
    execute format('alter table public.%1$I add constraint %2$I check (categorias is null or (cardinality(categorias) > 0 and categorias <@ %3$L::text[]))', t, t || '_categorias_check', antigas);
  end loop;
end $$;
