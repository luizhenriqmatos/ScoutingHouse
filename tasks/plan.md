# Plano de implementação: ScoutHouse pronto para cobrar o primeiro clube

Data: 01/12/2026 · Status: **rascunho para revisão humana**. Atualizado em 01/12/2026 (10:30) com: pagador no contrato, aceite LGPD no cadastro e modularização do front. Fase M (M1 a M3) feita e verificada; T9 escrita e testada em Postgres local, não aplicada; M4 e o resto seguem planejados.

## Visão geral

Objetivo único: deixar o app em condição de cobrar o primeiro clube. Nada fora disso entra antes do primeiro pagamento.
Fonte: `claude/plano-pre-venda.md` (23/11/2026, Project) + leitura do repositório (`main`, commit 4e45f8a).
Fora do plano até o primeiro pagamento: refatorar `App.tsx`, renomear chaves `actionlog_*`, GPS, tela de partida interna, relatórios para pais v2, IA de feedback.

## O que o código já tem (não refazer)

- Banco por clube: `teams`, `team_members` (papéis), RLS via `private.is_team_member` / `can_write_team` / `is_team_admin`.
- `contrato` existe, **vazia**, com `limites jsonb`, `status`, `vigencia_inicio/fim`. Policy só de leitura para admin; sem escrita pela API.
- LGPD no banco: `responsavel`, `consentimento` (por finalidade, só revoga), `texto_legal` (imutável, **vazia**), `politica_retencao`, `private.anonimizar_atleta`.
- Limites **fixos em trigger**: 10 clubes por admin (`enforce_admin_club_limit`) e 100 atletas por categoria (`enforce_athlete_limit`). O app repete o 100 em `src/App.tsx:111` (`MAX_ATHLETES_PER_CATEGORY`).
- Papel `leitura` já existe e o app já baixa sem enviar. Isso é o molde do "modo só leitura".
- Testes de banco no padrão rollback em `supabase/tests/`; desfazer em `supabase/rollback/`. Testes de front: `pnpm test` (`node --test src/lib/*.test.ts`).
- `reconciliar_partida_v2` e `espelho_falha` existem (conferidor da dupla escrita).

## O que a leitura do código mostrou (muda o plano)

1. **Nenhum arquivo em `src/` usa `contrato`, `texto_legal` ou `consentimento`.** A tela de consentimento do responsável (item 11 do plano) **não existe**: é construir, não conferir.
2. **Clubes existentes não têm linha em `contrato`.** Se o trigger passar a ler `contrato.limites` sem fallback, os 5 clubes atuais ficam sem limite definido ou travados. Regra de ouro: sem contrato = limites antigos (10 e 100).
3. **Modo só leitura** exige mexer em `private.can_write_team` (todas as policies de escrita dependem dela). Mudança de alto impacto: testar bem e nunca em semana de jogo.
4. `limites` hoje é `'{}'` por padrão: o formato do JSON precisa ser decidido (ver Decisões abertas).
5. `App.tsx` tinha 819 linhas, com 12 componentes, a carga/normalização de dados e o PDF no mesmo arquivo. A tela de entrada era um formulário único (entrar / criar conta / esqueci a senha) sem termos e sem aceite.
6. O botão de tema só aparecia no cabeçalho do hub. Faltava em login, perfil, escolha de categoria e tela de atualização. O relatório para os pais é sempre claro de propósito (decisão da Fase 5.3) e não leva botão.
7. Itens 1 a 4 e 10 e 12 e 13 e 14 do plano original são **ações humanas** (painel Supabase, advogado, documentos). Ficam no plano como tarefas de checagem, não de código.

## Grafo de dependências

```
[H1 Supabase pago + backup]──────────────┐
[H2 SMTP + URLs + teste e-mail externo]──┤
                                         │
[D1 Decisão: preço/plano/limites]──► T1 limites lidos de contrato (banco)
                                         │         │
                                         │         └─► T2 app lê limites (UI)
                                         │
                                         └─► T3 fim de vigência = só leitura (banco)
                                                   └─► T4 só leitura no app + exportação

[D2 3 frases LGPD + advogado]──► T5 popular texto_legal ──► T6 tela de consentimento
[D3 advogado: controlador]──► T7 cláusula no contrato do clube (documento)
[D4 termo de licença + liga]──► (documento, sem código)

[M1 esqueleto modular] ──► [M2 cadastro + termos + aceite] ──► T9 aceite_usuario (banco)
        └──► [M3 botão de tema em todas as páginas]
D1 ──► T10 pagador no contrato (junto com T1)

T1, T3, T5/T6, T9, H1, H2 ──► T8 ensaio: clube novo do zero (fecha o plano)
```

Ordem de código segue o grafo de baixo para cima: banco (T1, T3, T5) antes de app (T2, T4, T6). Cada tarefa é uma fatia vertical: banco + teste + app quando houver.

## Decisões de arquitetura

- **Monolito modular no front (decidido 01/12):** um só app, dividido em módulos por funcionalidade em `src/features/*`, com `src/shared` para o que é comum. Microserviços descartados: um desenvolvedor, um cliente, e o backend já é o Supabase. Se um dia precisar, o primeiro candidato é algo assíncrono e isolado (PDF, e-mail, anonimização agendada) como Edge Function.
- **Regra de fronteira:** uma feature só importa de `shared` e do que outra feature exporta; sem importar arquivos internos de outra feature.
- **Banco:** ficar no Supabase gerenciado (plano pago, região São Paulo). VPS com Supabase auto-hospedado só depois do primeiro cliente, porque o operador de backup, atualização e segurança passaria a ser você. As migrations estão no repositório, então a saída continua aberta.
- **Quem paga:** o clube e/ou a liga acadêmica. `contrato` separa quem usa (`team_id`) de quem paga (pagador). Detalhe em T10.
- **Aceite LGPD no cadastro:** o usuário aceita Termos de Uso e Política de Privacidade para criar a conta; o aceite fica gravado com versão e hora (`aceite_usuario`). Isso **não substitui** o consentimento do responsável pelo atleta menor (T6).

- **Fallback sem contrato:** função `private.limite_clube(clube, chave, padrao)` lê `contrato.limites->>chave` do contrato vigente; sem contrato ou chave ausente, devolve o padrão atual (10 / 100). Zero risco para os clubes existentes.
- **Uma fonte de limites:** triggers e app leem da mesma função. O app consulta via RPC e para de ter constante própria (remove duplicação em `App.tsx:111`).
- **Só leitura derivado do contrato:** `can_write_team` passa a exigir contrato `ativo` e dentro da vigência **quando existir contrato**. Sem contrato (clubes legados) escreve como hoje. Nunca apaga dado.
- **Exportação:** CSV/JSON já existe na aba Desempenho (`PerformanceTab`); o modo só leitura reaproveita e garante acesso a ela.
- **Toda migration com desfazer** em `supabase/rollback/` e teste em `supabase/tests/` terminando em rollback (padrão do repo).
- **Sem mexer em banco em semana de jogo.** Aplicar migrations só em janela sem jogo marcado; conferir calendário antes.

## Lista de tarefas

Detalhe completo, critérios e verificação em `tasks/todo.md`.

### Fase 1: Infraestrutura (humano, 1 dia)
- H1: Supabase pago + backup diário + backup externo semanal testado
- H2: SMTP próprio + Site URL/Redirect URLs + teste com e-mail de fora

### Checkpoint 1: Infra
- Cadastro, "esqueci minha senha" e convite funcionam com e-mail externo. Restauração de backup testada uma vez.

### Fase 2: Contrato e limites (2 a 3 dias)
- D1: decisão de preço, plano, limites
- T1: limites do clube vêm de `contrato` (banco, com fallback)
- T2: app lê limites do servidor
- T3: fim de vigência vira só leitura (banco)
- T4: modo só leitura + exportação no app

### Checkpoint 2: Contrato
- Clube legado sem contrato se comporta como hoje. Clube com contrato vencido só lê e exporta. Testes de banco e `pnpm test` verdes.

### Fase 3: LGPD e papéis (1 a 2 dias + advogado)
- D2: 3 frases LGPD escritas por Luiz; D3: advogado define controlador
- T5: popular `texto_legal`
- T6: tela de consentimento do responsável
- T7: cláusula de controlador no modelo de contrato

### Checkpoint 3: LGPD
- Consentimento registrado e revogável pela tela; texto versionado exibido.

### Fase 4: Papel assinado e fechamento (1 dia)
- D4: termo de licença com a liga acadêmica; modelo de contrato de assinatura
- T8: ensaio de clube novo do zero

### Checkpoint final
- Ensaio sem falhas em `reconciliar_partida_v2` e `espelho_falha`. Pronto para cobrar.

### Fase M: Modularização do front e cadastro (M1 a M3 feitas em 01/12; falta revisão, T9 em produção, M4 e deploy)
- M1: esqueleto `src/features` + `src/shared` + `src/app`; `App.tsx` de 819 para 315 linhas, sem mudar comportamento
- M2: telas de entrada, cadastro, termos de uso, política de privacidade e aceite obrigatório
- M3: botão de tema claro/escuro em todas as páginas (exceto o relatório, sempre claro)
- T9: tabela `aceite_usuario` (migration + desfazer + teste), **escrita, testada em Postgres local, não aplicada em produção**
- M4: cortar o que sobrou em `App.tsx` em hooks por funcionalidade e impor a regra de fronteira com lint

### Checkpoint M
- `pnpm test` e `pnpm build` verdes; telas conferidas em claro e escuro; Luiz aprova o texto legal provisório antes de publicar

## Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Trigger lendo `contrato` trava clubes legados (sem linha) | Alto | Fallback para 10/100; teste de banco com clube sem contrato (T1) |
| `can_write_team` alterado bloqueia escrita indevida em jogo ao vivo | Alto | Teste de banco cobrindo membro, leitura, contrato vencido e legado; aplicar fora de semana de jogo (T3) |
| Fila offline do jogo recusada quando contrato vence no meio do jogo | Médio | Janela de tolerância ou vencimento só vale a partir do dia seguinte; decidir em D1 (aberto) |
| Texto LGPD atrasa por depender de advogado | Médio | T5/T6 construídos com texto provisório marcado "rascunho"; publicar versão final como nova versão (a tabela é imutável por desenho) |
| Migration em produção sem rollback testado | Alto | Desfazer obrigatório e executado uma vez em branch Supabase antes de produção |
| Refatoração quebra algo que funciona em jogo ao vivo | Alto | Extração sem mudar comportamento, testes verdes a cada passo, `LiveMatch` e filas offline movidos sem edição; publicar fora de semana de jogo |
| Texto legal escrito por IA sem revisão jurídica | Alto | Marcado como RASCUNHO na tela e no código; advogado revisa antes do primeiro cliente (D2/D3) |
| Plano pago não cobre o que o plano grátis limitava (e-mail, pausa) | Baixo | H1/H2 verificados no checkpoint 1 |

## Decisões abertas (precisam do Luiz antes de T1)

1. Preço, o que o plano inclui e **limites** (atletas por categoria, categorias, membros). Sem isso, T1 não tem valores.
2. Formato do `limites` em JSON (sugestão: `{"atletas_por_categoria":100,"categorias":4,"membros":10}`).
3. Vencimento de contrato durante um jogo: bloquear na hora ou só no dia seguinte?
4. Galícia assina como clube único ou por categoria? (muda quantas linhas de `contrato`)
5. Quem executa as ações humanas (H1, H2, D2 a D4) e até quando? Elas travam o checkpoint, não o código.
6. Dados de negócio ainda em aberto no Project (preço, concorrentes, equipe): as notas de Receita seguem estimativa.
7. Quem paga na prática: clube, liga ou os dois (e em que proporção)? Define o campo de pagador (T10) e o desenho contratual com o advogado (D3).
8. Contato do encarregado de dados (DPO) e prazo de retenção para o texto legal final.
