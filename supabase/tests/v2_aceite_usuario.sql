-- ScoutHouse v2 · aceite dos Termos · testes no banco.
-- Usa dois usuários reais com o papel "authenticated", então o RLS vale de verdade.
-- Sempre termina em exceção: nada fica gravado. Saída esperada: "ACEITE OK (rollback): ...".
do $$
declare
  a uuid; b uuid; n int; ok text := ''; falhou boolean; carimbo timestamptz;
begin
  select user_id into a from public.team_members order by created_at limit 1;
  select user_id into b from public.team_members where user_id <> a order by created_at limit 1;
  if a is null or b is null then raise exception 'FALHA preparo: preciso de 2 usuários'; end if;

  -- usuário A grava o próprio aceite; o app manda uma hora falsa no passado e o servidor ignora
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.aceite_usuario (user_id, versao, origem, aceito_em) values (a, 1, 'cadastro', now() - interval '10 years');
  select aceito_em into carimbo from public.aceite_usuario where user_id = a and versao = 1;
  if carimbo < now() - interval '1 minute' then raise exception 'FALHA: hora do aceite não é a do servidor (%)', carimbo; end if;
  ok := ok || 'grava ';

  -- A não grava em nome de B
  falhou := false;
  begin insert into public.aceite_usuario (user_id, versao, origem) values (b, 1, 'cadastro'); exception when others then falhou := true; end;
  if not falhou then raise exception 'FALHA: gravou aceite em nome de outro usuário'; end if;
  ok := ok || 'so-o-proprio ';

  -- mesma versão duas vezes: recusa (duplo clique não duplica)
  falhou := false;
  begin insert into public.aceite_usuario (user_id, versao, origem) values (a, 1, 'tela_aceite'); exception when unique_violation then falhou := true; end;
  if not falhou then raise exception 'FALHA: aceitou a mesma versão duas vezes'; end if;
  ok := ok || 'sem-duplicata ';

  -- versão nova entra
  insert into public.aceite_usuario (user_id, versao, origem) values (a, 2, 'tela_aceite');
  select count(*) into n from public.aceite_usuario;
  if n <> 2 then raise exception 'FALHA: A deveria ver 2 aceites e vê %', n; end if;
  ok := ok || 'nova-versao ';

  -- A não edita nem apaga
  update public.aceite_usuario set versao = 9 where user_id = a;
  if exists (select 1 from public.aceite_usuario where versao = 9) then raise exception 'FALHA: usuário editou o aceite'; end if;
  delete from public.aceite_usuario where user_id = a;
  select count(*) into n from public.aceite_usuario;
  if n <> 2 then raise exception 'FALHA: usuário apagou o aceite'; end if;
  ok := ok || 'imutavel ';

  -- B não enxerga o aceite de A
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.aceite_usuario;
  if n <> 0 then raise exception 'FALHA: B enxerga % aceite(s) de outro usuário', n; end if;
  ok := ok || 'isolado ';

  reset role;
  raise exception 'ACEITE OK (rollback): %', ok;
end $$;
