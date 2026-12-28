# ScoutHouse 2027 — plano de liberação (RC, não autorizado para produção)

**Estado:** candidato para Preview. Não é autorização de migração, compra ou promoção.
A versão atual de produção deve continuar intacta até decisão GO explícita de Luiz.
A homologação física com Yago está pendente. Todas as evidências locais usam registros
fictícios, e os testes de navegador simulam a API.

## 1. Segurança encontrada durante a preparação

No schema histórico revisado em 26/12 + migrations do Scout ao Vivo, reproduzimos
uma alteração por um analista autorizado: o total de 3 passes de uma sessão oficial
já encerrada passou para 999 via UPDATE direto em `scout_sessions`. A RPC de
fechamento não era suficiente porque o fluxo genérico de sincronização também
permitia editar ou apagar as sessões vinculadas ao jogo.

A quinta migração do RC impede, para roles API anon/authenticated, inserção, alteração,
desvinculação e exclusão direta de sessões associadas a partidas (inclui IDs match-).
Apenas o fechamento RPC com autorização e transação escreve novas sessões oficiais.
Não altera sessões manuais, que continuam editáveis por roles com permissão. Histórico
vinculado anteriormente passa a ser somente leitura no app; correções exigem revisão
da comissão, e não um ajuste silencioso de totais. Os triggers também impedem mudar
a identidade de eventos/escalações/partidas e apagar diretamente partidas ao vivo
ou atômicas. A sincronização confirma por leitura as sessões já persistidas e não as
reenvia; divergências não reconhecidas permanecem pendentes, com erro visível.
O frontend oculta edição/exclusão de sessões vinculadas e de sessões em modo leitura.

A proteção não substitui segurança administrativa, autorização para retenção/eliminação,
revisão de RLS de todo o legado ou um processo auditado para correção pós-jogo.
As funções de manutenção do proprietário do banco continuam privilegiadas.
A execução de alterações nas tabelas de produção continua proibida nesta etapa.

## 2. Evidências reproduzíveis

- Build local, 129 testes unitários e 11 verificações operacionais (9 de ambiente e
  2 de manifesto/build). CI repete build, unitário, SQL isolado e browser.
- 15 cenários SQL PSE, 7 cenários de preflight legado, 36 cenários SQL de fechamento
  com fixture sintética; 40 cenários usando a cópia do schema histórico + migrations.
  A regressão bloqueia adulteração, desvinculação, remoção, adulteração de identidade
  e detecta totais previamente adulterados; o retry preserva o resultado original.
- Ensaio com as cinco migrations em PGlite sobre cópia local, sanitizada, do schema
  histórico de 26/12 antes do módulo Load: preservou o clube, atleta, calendário
  e sessão fictícios e permitiu edição de sessão manual. 66/66 checks (47+7+12).
  Não é restauração de um backup de dados atual, nem teste PostgreSQL hospedado.
- Ensaios browser de workspace e fechamento/relatório: UI e regressões offline em
  API simulada. A CI também executa landing, carga e IndexedDB/PWA.
- A autenticação real e os dois aparelhos físicos no ambiente final ainda precisam
  ser verificados, assim como backup completo e restore isolado.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm test:ops
pnpm test:load:sql
pnpm test:preflight
pnpm test:live:sql
pnpm build
pnpm exec playwright-core install --with-deps chromium
pnpm test:workspace:browser
pnpm test:site:browser
pnpm test:load:browser
pnpm test:live:browser
pnpm test:offline:browser
```

Com artefato *local, revisado, schema-only*, antes do Load:
`SCOUT_BASE_SCHEMA_SQL=/caminho/base-sanitizada.sql node tests/release_schema_rehearsal.mjs`.
Para repetir o ensaio detalhado de fechamento:
`SCOUT_SCHEMA_SQL=/caminho/schema-com-load.sql pnpm test:live:sql`.
Estes comandos nunca conectam a um banco remoto. Não introduzir dumps de clubes,
dados reais ou segredos no repositório/CI.

## 3. Manifesto, ordem e ambientes

O arquivo `supabase/release-manifest.json` fixa hashes SHA-256 de cinco scripts
revisados; `pnpm test:ops` bloqueia drift. A ordem é:

1. 20261226010000 — Load, **não idempotente**; executar em transação explícita.
2. 20261227000000 — catálogo de referência, preserva registros existentes.
3. 20261227010000 — fechamento atômico, incompatível com encerramento legado.
4. 20261228000000 — confirmação dos observadores, incompatível com cliente antigo.
5. 20261228010000 — guarda de sessões oficiais/identidade; nova, ainda não aplicada no staging.

A ordem não significa aplicar as cinco indiscriminadamente. Executar somente as
pendentes, depois de comparar catálogo, funções, triggers, grants, políticas e histórico.
As quatro primeiras foram implementadas anteriormente em staging; a quinta é candidata.
A exportação de schema de 26/12 é antiga; verificar ambos os estados atuais antes de
qualquer escrita, sem assumir que a versão registrada corresponde ao DDL. Supabase
SQL Editor não registra automaticamente o histórico do CLI. **Não usar db push, db reset,
restore de schema inteiro nem migration repair automático** em nenhum projeto existente.
Registrar no controle de mudança cada hash, pré-check, ambiente, executor, horário e
resultado. Se uma parte já existir ou houver drift, STOP; comparar e corrigir em cópia
isolada; nunca reaplicar scripts parcialmente instalados.

| Camada | Staging/Preview | Produção |
| --- | --- | --- |
| Vercel | branch candidata, ambiente Preview | branch main, domínio público |
| Supabase | cutlxrjlziehdidkpxqo | flniuxtlodyumvfennyw |
| VITE_SUPABASE_URL | HTTPS do projeto staging | HTTPS do projeto produção |
| VITE_SUPABASE_PUBLISHABLE_KEY | chave publicável de staging | chave publicável de produção |

Conferir referências na tela e as URLs nas requisições. As variáveis VITE são
visíveis no navegador; nunca usar service_role/secret/senha. O guard de build
valida o host exato e formato da chave, não prova que a autenticação é válida.
Alterações de env exigem novo build. Cuidado: promover/mesclar main pode desencadear
publicação automática, e uma implantação de produção sem domínio já pode usar banco
de produção. Não usar Preview de staging como se fosse release final.

## 4. Gate de homologação (somente leitura)

`supabase/checks/release_inventory.sql` é inventário de estrutura, histórico e
contagens agregado, sem fichas de atletas. Confirmar projeto no dashboard; não
confundir banco de mesmo nome postgres em projetos diferentes. Se houver falha
em qualquer SELECT, investigar e não prosseguir. Confrontar inventário com
manifesto e exportação nova somente do schema.

Após aplicar **apenas** migrações autorizadas, sem jogo em andamento e fora de
janela de atividade, rodar:

- supabase/checks/preflight.sql (47 linhas OK)
- supabase/checks/offline_preflight.sql (7 linhas OK)
- supabase/checks/release_preflight.sql (12 linhas OK)

66/66 é condição necessária e não suficiente. O último arquivo confere triggers,
RLS, inexistência de jogo aberto, vínculos, duplicação, contagens e minutos de
partidas atômicas. Dados legados ou uma sessão protegida previamente adulterada
podem impedir o gate: preservar evidências e corrigir em procedimento humano.
Não apagar linhas para "fazer passar". Nenhuma dessas consultas confirma que
todos os celulares drenaram as filas locais. Verificar no aparelho e exportar
pendências em caso de inconsistência.

Na homologação final, usar dados fictícios e dois usuários de clubes distintos
para testar isolamento; em um clube, dois observadores, leitura somente, setor
exclusivo, PSE link único, edição manual, login e recuperação. Teste físico:
comando e observador em aparelhos separados; ativar modo avião, registrar,
desfazer, reabrir offline, reconectar e verificar fila/recibo; finalizar somente
após ambas confirmações, reconciliar placar, passes e relatório com planilha.
Zero perda/duplicação no conjunto conhecido. Não usar dados de atletas reais
em staging.

## 5. Backup e recuperação

**Um dump de schema não é backup de dados.** Antes de abrir janela de mudança:
1. Identificar projeto e janela, versão/dia do banco, última implantação compatível,
   estado de produção e responsáveis. Confirmar que todos os operadores finalizaram
   jogos, exportaram pendências e estão fora do sistema.
2. Inventariar backup nativo (retenção, hora, possibilidade de restauração).
   Se não houver backup nativo adequado, utilizar método oficial de backup lógico,
   com roles/schema/data e histórico de migrações; armazenar criptografado e
   fora do repositório. Nunca expor URI, senha, tokens ou dados nos logs/chat.
   O procedimento oficial tem ressalvas para auth/storage e customizações.
   Backups do banco não restauram objetos do Storage; verificar uso e exportar
   conteúdo necessário separadamente. Registrar configurações de autenticação,
   redirects, envs (nomes e ambientes), permissões, sem copiar valores secretos.
3. Restaurar em ambiente **isolado**, com autorização de tratamento dos dados;
   preferir teste sintético/máscara quando possível, sem copiar clientes para
   staging. Checar schema, constraints, contagens, integridade, usuários,
   arquivos e recuperação do app. Registrar tempo medido (RTO) e distância
   temporal do snapshot (RPO). Se não puder restaurar/testar, decisão NO-GO.
4. Metas iniciais propostas: RPO zero para lances confirmados durante a janela
   (congelamento e backup verificado); alvo de RTO 60 min para incidente sem
   perda de dados. Não afirmar que foram atingidas sem ensaio real e tempo medido.

Backup/restore real de produção **não foi executado**. O ensaio local verifica
migrações em cópia histórica com dados sintéticos, não a capacidade de recuperar
a base de produção atual.

## 6. Janela de lançamento (depende de autorização separada)

GO somente com: revisão e CI verde do HEAD imutável; 66 checks hospedados; teste
físico e passagens de autenticação concluídos; restore verificado; validação
comercial/contratual e privacidade; hospedagem compatível com uso comercial;
responsável e janela aprovados. Qualquer pendência => mantenha Preview e
contingência manual. Supabase SMTP padrão restringe destinatários e volume;
configurar/testar remetente e confirmação/recuperação de usuários externos
antes do onboarding comercial; não desativar confirmação para contornar.

Ordem de operação:
- Preparar release imutável a partir das PRs empilhadas, sem merge automático.
- Interromper novas operações no horário combinado e reconciliar filas/partidas.
  Como migrations de fechamento incompatíveis com clientes legados, não fazer
  rollout enquanto houver partida ativa, aba de operação antiga ou offline
  pendente. Manter caminho de contingência manual; validar guardas de servidor.
- Backup final e restore validado. Inventário de leitura do projeto correto.
- Aplicar scripts pendentes exatos individualmente com lock timeout e transação
  quando aplicável; executar gates após cada etapa e completo antes de liberar.
  Load: um único BEGIN/COMMIT ao redor. Scripts seguintes já têm transação;
  não aninhar COMMIT inadvertidamente. Em erro de DDL/lock não repetir às cegas.
- Construir código com envs de produção conferidos, conferir deployment/commit
  e resultado dos testes; somente então executar promoção autorizada.
- APP_BUILD do candidato = 2. Depois de todos os dispositivos atualizados e
  filas drenadas, avaliar elevar `app_config.build_minimo` a 2 **com aprovação
  separada**, verificando valor atual; gate cliente funciona online e não é
  barreira universal de segurança. Não gravar o flag agora.
- Smoke test autorizado com conta e clube de teste segregados (login/logout,
  calendário, scout, PSE, PDF, permissões e rota de campanha), sem alterar
  dados reais dos clientes; registrar evidência. Desbloquear operação apenas
  após confirmação. Validar sessão antiga/refresh no dispositivo e PWA.

## 7. Incidentes e monitoramento

| Sinal | Limiar operacional proposto | Ação |
| --- | --- | --- |
| CI ou build Vercel falho, origem/env divergente | qualquer falha | STOP; impedir deploy |
| Erro de login, redirecionamento ou RLS indevida | qualquer reprodução | congelar onboarding; revisar auth, permissões |
| Evento perdido, duplicado, fechamento divergente, fila rejeitada sem recuperação | qualquer ocorrência | bloquear fechamento, preservar fila/recibo; contingência manual |
| Gate de schema/relatório BLOQUEIO | qualquer linha | suspender mudança; investigar sem apagar dados |
| Consumo infra | alertas propostos 50/80/100% | revisar demanda e gastos; sem upgrade automático |

Durante piloto: revisar a cada partida e no dia seguinte, e primeiro dia após
release. GitHub CI e Vercel status monitorados pelo radar existente. Supabase
logs/advisors, crescimento de banco e latência: iniciar leitura autorizada
quando disponível; registrar hora, ambiente, código/contagem, jamais token,
nome de atleta ou conteúdo sensível. Configurar limites pagos só mediante
autorização, evitar captura de payload/PII em logs ou analytics.

**Rollback de frontend não reverte banco.** O app legado não é compatível com
fechamento e guardas novas. Se a falha for só visual, manter guardas e fazer
roll-forward de código compatível, ou retornar a uma implantação compatível
previamente testada. Não apontar main antiga à base já migrada e considerar
resolvido. Vercel Instant Rollback restaura implantação anterior e seu build,
não schema nem novas variáveis. Se um script falhar antes de COMMIT, confirmar
rollback; se alguma migração já foi confirmada, congelar e avaliar recuperação
em cópia isolada. Nunca usar down destrutivo do módulo Load depois de coletar
dados; uma restauração de snapshot pode perder dados posteriores. Preservar
e reconciliar alterações após o backup, validar modelo antes de reabrir.
Decisão de restore real, alteração de configuração e troca de domínio só após
autorização de Luiz e instrução de recuperação validada.

## 8. Referências oficiais

- [Supabase — backups](https://supabase.com/docs/guides/platform/backups)
- [Supabase — backup e restore via CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Supabase — migrações e histórico](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase — SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Vercel — ambientes](https://vercel.com/docs/deployments/environments)
- [Vercel — variáveis de ambiente](https://vercel.com/docs/environment-variables/managing-environment-variables)
- [Vercel — promoção](https://vercel.com/docs/deployments/promoting-a-deployment)
- [Vercel — rollback](https://vercel.com/docs/instant-rollback)
