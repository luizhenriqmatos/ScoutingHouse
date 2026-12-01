# TODO: ScoutHouse pronto para cobrar o primeiro clube

Plano: `tasks/plan.md`. Marcar `[x]` só com verificação feita.
Legenda: **[H]** ação humana (sem código) · **[D]** decisão do Luiz · **[T]** tarefa de código.
Regra: não publicar mudança no banco em semana de jogo. Toda migration tem desfazer em `supabase/rollback/`.

## Fase 1: Infraestrutura

- [ ] **H1 · Supabase pago, backup diário e backup externo semanal** [H, S]
  - Aceite: projeto `flniuxtlodyumvfennyw` no plano pago (sem pausa por inatividade); backup diário ligado; rotina semanal de dump para fora do Supabase definida.
  - Verificação: restaurar um dump em projeto/branch de teste uma vez e contar linhas das tabelas principais.
  - Dependências: nenhuma

- [ ] **H2 · SMTP próprio e URLs de autenticação** [H, S]
  - Aceite: SMTP (ex.: Brevo) configurado; Site URL e Redirect URLs com o domínio da Vercel.
  - Verificação: com e-mail de fora da organização Supabase, concluir cadastro, "esqueci minha senha" e convite (`/?convite=CÓDIGO`).
  - Dependências: nenhuma

### Checkpoint 1: Infra
- [ ] Cadastro, recuperação de senha e convite funcionam com e-mail externo
- [ ] Restauração de backup testada
- [ ] Revisão com o Luiz antes de seguir

## Fase 2: Contrato e limites

- [ ] **D1 · Decidir preço, plano, limites e regra de vencimento** [D]
  - Aceite: texto curto com preço, o que o plano inclui, valores de limites (atletas/categoria, categorias, membros), formato do JSON e regra de vencimento durante jogo.
  - Dependências: nenhuma (bloqueia T1)

- [ ] **T1 · Limites do clube vêm de `contrato` (banco)** [M]
  - Descrição: função `private.limite_clube(clube, chave, padrao)`; triggers `enforce_athlete_limit` (e o de clubes, se couber no contrato) passam a usá-la. Lançar o contrato do primeiro clube em `contrato`.
  - Aceite:
    - [ ] Clube sem contrato: limite 100 atletas/categoria e 10 clubes por admin, igual a hoje
    - [ ] Clube com contrato e `limites.atletas_por_categoria = N`: bloqueia o atleta N+1 com a mesma mensagem atual
    - [ ] Contrato lançado para o primeiro clube com a vigência e o plano definidos em D1
  - Verificação:
    - [ ] `supabase/tests/v2_contrato.sql` (novo, padrão rollback) termina com "OK (rollback)"
    - [ ] Desfazer em `supabase/rollback/` executado em branch de teste
  - Dependências: D1
  - Arquivos: `supabase/migrations/<ts>_v2_limites_por_contrato.sql`, `supabase/rollback/<ts>_...down.sql`, `supabase/tests/v2_contrato.sql`

- [ ] **T2 · App lê os limites do servidor** [S]
  - Descrição: RPC pública de leitura dos limites do clube ativo; `MAX_ATHLETES_PER_CATEGORY` deixa de ser constante.
  - Aceite:
    - [ ] Cadastro bloqueado no limite do contrato com a mensagem existente
    - [ ] Sem contrato: continua 100
    - [ ] Sem rede: usa último valor conhecido, o servidor (trigger) continua sendo a barreira real
  - Verificação:
    - [ ] `pnpm test` (teste novo da regra pura em `src/lib/`)
    - [ ] `pnpm build` sem erro
    - [ ] Manual: clube de teste com limite 3, tentar o 4º atleta
  - Dependências: T1
  - Arquivos: `src/App.tsx`, `src/lib/sync.ts`, `src/lib/limites.ts` (novo), `src/lib/limites.test.ts` (novo)

- [ ] **T3 · Fim de vigência vira só leitura (banco)** [M]
  - Descrição: `private.can_write_team` passa a negar escrita quando existe contrato `suspenso`/`encerrado` ou vencido. Sem contrato = comportamento atual. Nunca apaga dado.
  - Aceite:
    - [ ] Contrato vencido ou encerrado: SELECT funciona, INSERT/UPDATE/DELETE recusados em athletes, matches, match_events, avaliações
    - [ ] Contrato ativo e clube legado: escrita como hoje
    - [ ] Regra de vencimento em jogo conforme D1
  - Verificação:
    - [ ] Teste de banco cobre: admin, treinador, leitura, contrato vencido, contrato ativo, clube legado
    - [ ] Desfazer testado em branch
    - [ ] Aplicar só em semana sem jogo (conferir calendário)
  - Dependências: T1
  - Arquivos: `supabase/migrations/<ts>_v2_somente_leitura_por_contrato.sql`, rollback, `supabase/tests/v2_contrato.sql`

- [ ] **T4 · Modo só leitura e exportação no app** [M]
  - Descrição: app detecta contrato vencido, esconde/desabilita ações de escrita, mostra aviso claro e mantém exportação (CSV/JSON da aba Desempenho e relatório) acessível. Reaproveita o fluxo do papel `leitura`.
  - Aceite:
    - [ ] Aviso "contrato encerrado: só leitura e exportação" visível
    - [ ] Nenhuma tentativa de escrita parte do app; fila do jogo não acumula recusas
    - [ ] Exportação completa funciona
  - Verificação:
    - [ ] `pnpm test` e `pnpm build`
    - [ ] Manual: clube de teste com contrato vencido, navegar todas as abas e exportar
  - Dependências: T3
  - Arquivos: `src/hooks/useSync.ts`, `src/lib/sync.ts`, `src/App.tsx`, `src/screens/PerformanceTab.tsx`

### Checkpoint 2: Contrato
- [ ] `pnpm test` e `pnpm build` verdes
- [ ] Testes de banco com saída "OK (rollback)"
- [ ] Clube legado igual a antes; clube vencido só lê e exporta
- [ ] Revisão com o Luiz antes de seguir

## Fase M: Modularização do front e cadastro

- [x] **M1 · Esqueleto modular e extração de `App.tsx`** [L, feito em 01/12]
  - Aceite: `App.tsx` só compõe; cada funcionalidade em `src/features/<nome>`; `shared` para o comum; comportamento igual.
  - Verificação: `pnpm test` (77 antes, nenhum a menos) e `pnpm build`.
- [x] **M2 · Entrada, cadastro, termos, privacidade e aceite obrigatório** [M, feito em 01/12; texto legal é RASCUNHO]
  - Aceite: cadastro exige aceitar Termos e Privacidade; páginas públicas `?pagina=termos` e `?pagina=privacidade`; usuário já cadastrado vê o aceite antes de usar o app; versão do texto registrada.
  - Verificação: testes das regras de cadastro e de aceite; conferência visual claro/escuro.
- [x] **M3 · Botão de tema em todas as páginas** [S, feito em 01/12]
  - Aceite: login, cadastro, termos, perfil, categorias, hub e tela de atualização têm o botão; relatório para os pais continua sempre claro.
- [ ] **T9 · Tabela `aceite_usuario`** [S, escrita e testada em Postgres local; **não aplicada em produção**]
  - Aceite: guarda usuário, documento, versão e hora; só insere o próprio aceite; nunca edita nem apaga.
  - Verificação: `supabase/tests/v2_aceite_usuario.sql` com "OK (rollback)" e desfazer testado em branch. Aplicar só fora de semana de jogo.
  - Dependências: nenhuma
- [ ] **T10 · Pagador no contrato** [S]
  - Descrição: separar quem usa (`team_id`) de quem paga (clube, liga ou os dois com percentual). Faz parte da migration de T1.
  - Dependências: D1 e decisão 7 do `plan.md`

- [ ] **M4 · Segunda etapa da modularização** [M, pendente]
  - `App.tsx` ficou com 315 linhas (era 819): ainda concentra estado, atalhos de "voltar" e ações. Próximo corte: um hook por funcionalidade (atletas, calendário, avaliações, sessões) e `HubHeader`/`HubTabs` como componentes.
  - Impor a regra de fronteira com lint (dependency-cruiser): hoje há importações diretas entre features (ex.: `reports` lê `scout/gameMetrics`).
  - Mover `ParentReport`/`AthleteFile` ao serem tocados por T6.

### Checkpoint M
- [x] `pnpm test` (87 testes) e `pnpm build` verdes
- [x] Telas de entrada, cadastro, aceite e termos conferidas em claro, escuro e celular (Chrome headless)
- [ ] Conferir no navegador, com login real, o botão de tema em perfil, categorias, hub e Jogo ao vivo (não deu para logar nos testes)
- [ ] Aplicar T9 em produção ANTES de publicar este front (sem a tabela o app não trava ninguém, mas também não registra o aceite)
- [ ] Texto legal revisado por advogado antes de ir para produção
- [ ] Revisão com o Luiz antes de publicar

## Fase 3: LGPD e papéis

- [ ] **D2 · Luiz escreve as 3 frases de LGPD; advogado revisa** [D]
  - Aceite: texto literal aprovado para `texto_legal`.
  - Dependências: nenhuma (bloqueia a versão final de T5)

- [ ] **D3 · Advogado define o controlador dos dados (clube x ScoutHouse)** [D]
  - Aceite: definição escrita, pronta para entrar no contrato do clube.
  - Dependências: nenhuma

- [ ] **T5 · Popular `texto_legal` com a versão publicada** [XS]
  - Aceite:
    - [ ] Uma linha por chave/versão com o texto final de D2
    - [ ] Tentativa de alterar ou apagar continua recusada (imutável)
  - Verificação: consulta à tabela + teste existente de imutabilidade
  - Dependências: D2
  - Arquivos: `supabase/migrations/<ts>_v2_texto_legal_v1.sql`, rollback
  - Nota: pode ser feito antes com texto marcado "rascunho" apenas em ambiente de teste, nunca em produção

- [ ] **T6 · Tela de consentimento do responsável** [M]
  - Descrição: cadastrar responsável de um atleta, registrar consentimento por finalidade (ao menos `desempenho_interno` e `relatorio_familia`), revogar. Usa `responsavel`, `responsavel_atleta`, `consentimento`. Respeita expiração na maioridade (já existe `birth_date`).
  - Aceite:
    - [ ] Registrar consentimento exibe a versão do texto legal vigente
    - [ ] Revogar um consentimento não afeta os outros
    - [ ] Atleta maior de idade: consentimento outorgado pelo próprio atleta
    - [ ] Gerar relatório para os pais avisa quando falta consentimento `relatorio_familia`
  - Verificação:
    - [ ] `pnpm test` (regras puras: vigente/expirado/revogado)
    - [ ] `pnpm build`
    - [ ] Manual: registrar, revogar, reabrir
  - Dependências: T5 (ou texto provisório em teste)
  - Arquivos: `src/screens/ConsentimentoTab.tsx` (novo), `src/lib/consentimento.ts` (novo) e `.test.ts`, `src/components/AthleteFile.tsx`, `src/types/index.ts`

- [ ] **T7 · Cláusula de controlador no modelo de contrato do clube** [H, XS]
  - Aceite: texto de D3 incluído no modelo.
  - Dependências: D3

### Checkpoint 3: LGPD
- [ ] Consentimento registrável e revogável pela tela
- [ ] Texto legal versionado exibido
- [ ] Revisão com o Luiz antes de seguir

## Fase 4: Papel assinado e fechamento

- [ ] **D4 · Termo de licença (software, marca, metodologia) e contrato de assinatura** [D]
  - Aceite: termo com a liga acadêmica assinado; modelo único de assinatura do clube pronto.
  - Dependências: T7

- [ ] **T8 · Ensaio: clube novo do zero como cliente** [S]
  - Descrição: criar clube novo, contrato, convite, atleta, jogo ao vivo, relatório, consentimento, exportação.
  - Aceite:
    - [ ] Fluxo completo sem intervenção manual no banco além de lançar o contrato
    - [ ] `select * from reconciliar_partida_v2('<clube>')` sem linhas `ok = false`
    - [ ] `select * from espelho_falha` vazio para o clube
  - Verificação: roteiro manual registrado em `docs/` (checklist de venda)
  - Dependências: H1, H2, T1 a T6

### Checkpoint final
- [ ] Todos os critérios acima atendidos
- [ ] Revisão com o Luiz: pronto para cobrar o primeiro clube
