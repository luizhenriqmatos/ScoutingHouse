-- ScoutHouse v2 · aceite dos Termos de Uso e da Política de Privacidade no cadastro (EXPAND, tabela nova)
-- Uma linha por usuário e versão do texto (src/features/legal/legalText.ts, LEGAL_VERSION). Os dois documentos são aceitos juntos.
-- Isto NÃO é o consentimento do responsável pelo atleta menor (tabela `consentimento`): é o aceite de quem usa o sistema.
-- Só o próprio usuário grava e lê o seu aceite. Não há update nem delete pela API (sem policy = recusado).
-- Pergunta para o advogado: o registro deve sobreviver à exclusão da conta? Hoje some junto (on delete cascade).
-- Status: escrita em 01/12/2026, NÃO aplicada em produção. Aplicar fora de semana de jogo e antes de publicar o front que a lê.
-- Enquanto a tabela não existir, o app não trava ninguém: a conferência falha e o app segue (ver useLegalAcceptance.ts).

create table public.aceite_usuario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  versao int not null check (versao > 0),
  origem text not null check (origem in ('cadastro', 'tela_aceite')),
  -- carimbado pelo servidor; o valor enviado pelo app é ignorado
  aceito_em timestamptz not null default now(),
  -- hora que o aparelho informou no cadastro (evidência complementar, não prova)
  aceito_cliente_em timestamptz,
  unique (user_id, versao)
);
alter table public.aceite_usuario enable row level security;

create policy aceite_usuario_select on public.aceite_usuario for select to authenticated using (user_id = (select auth.uid()));
create policy aceite_usuario_insert on public.aceite_usuario for insert to authenticated with check (user_id = (select auth.uid()));

create function private.aceite_usuario_carimbo() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.aceito_em := now();
  return new;
end $$;
revoke all on function private.aceite_usuario_carimbo() from public, anon, authenticated;
create trigger aceite_usuario_carimbo before insert on public.aceite_usuario
  for each row execute function private.aceite_usuario_carimbo();
