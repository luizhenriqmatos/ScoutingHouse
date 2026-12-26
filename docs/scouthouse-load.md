# ScoutHouse Load v1 — integração ao ScoutHouse 2.3.0

## Fluxo entregue

1. Abra um clube e a categoria. Cadastre ou selecione um compromisso já sincronizado no Calendário MD.
2. Clique em **Controle de carga (PSE)** no compromisso ou na aba **Carga**. Selecione a semana e o compromisso.
3. Escolha os participantes e abra a coleta (a lista e a data do compromisso são congeladas no registro histórico).
4. Gere um link individual por atleta pendente. O link é exibido uma única vez, vale 48 horas e não é enviado automaticamente. Copie pelo canal autorizado do clube. Emitir outro link revoga o anterior.
5. O atleta abre o link sem conta, seleciona 0–10, informa seus minutos e envia uma resposta única. Ausentes não devem preencher: a comissão registra ausência ou ausência de participação.
6. Atualize a tela da comissão. O relatório mostra PSE, minutos, UA, cobertura, situação, histórico individual e médias diárias da semana. O botão **Imprimir / salvar PDF** usa a impressão do navegador; **Exportar semana CSV** baixa a tabela.
7. A comissão pode corrigir status/valores com justificativa obrigatória; o histórico é auditado. Encerrar a coleta impede novas respostas por link, mas permite correções autorizadas.

A carga da sessão = PSE × minutos (inteiros, PSE 0–10 e minutos 1–1440 como limite técnico). PSE zero respondida é uma carga válida. Pendente não é zero. Ausente não conta no denominador. Para várias sessões por dia, somam-se as cargas observadas por atleta antes da média do grupo; dias parciais são sinalizados. No dia sem carga observada, aparece “—”. Não há indicadores de risco de lesão, prescrição ou cálculos por IA.

## Arquitetura

- Módulo independente em `src/features/load`, integrado ao calendário e à navegação existente. O modelo local-first do scout original continua intacto; carga usa exclusivamente o Supabase para não persistir tokens ou respostas privadas em localStorage.
- Migration aditiva: `supabase/migrations/20261226010000_scouthouse_load.sql`. Preserva tabelas existentes e reaproveita `private.can_see_category` e `private.can_write_category`.
- `training_load_sessions`: snapshot do compromisso, clube, categoria, data e estado de coleta.
- `training_load_entries`: participante, situação, valores brutos e coluna gerada de UA.
- `training_load_audit`: histórico de aberturas, emissão de links, submissões, correções e encerramentos.
- `private.training_load_tokens`: digest SHA-256 dos tokens gerados aleatoriamente; apenas RPCs autorizadas podem usá-los. RLS em tabelas públicas, permissões por categoria e sem escrita direta pelas tabelas. Formulário público lê exclusivamente os metadados do atleta/sessão vinculados ao token e não usa a sessão de autenticação da comissão. O token fica no fragmento da URL, não na query HTTP. Nunca publique ou compartilhe links dos atletas além do destinatário autorizado.
- Migração não é aplicada automaticamente pelo app. Se a collection estiver indisponível, UI exibe a falha; sincronize elenco/calendário e aplique a migration no ambiente de homologação.
- V1 exige conexão para carga; alterações offline continuam suportadas somente nos fluxos legados já existentes. A coleta não é um módulo de prontidão clínica.

## Homologação segura

Pré-requisitos: ambiente Supabase **de homologação**, com schema existente equivalente ao do ScoutHouse (o ZIP original contém migrações históricas que referenciam SQL já aplicado no projeto original; não assuma que ele pode reconstruir toda a produção do zero). Faça backup e confirme as migrations anteriores. Aplique a migration aditiva apenas no ambiente de teste com credenciais autorizadas, por exemplo pelo SQL Editor ou Supabase CLI configurada especificamente para staging. Não execute o rollback sem backup: ele remove os dados de carga.

1. Copie `.env.example` para `.env.local` e configure explicitamente URL e chave publicável do staging, nunca a chave service_role.
2. Use Node 24+ e pnpm compatível com o lockfile:
   ```sh
   pnpm install --frozen-lockfile
   pnpm test
   pnpm test:load:sql
   pnpm build
   pnpm dev
   ```
3. No navegador, com dados fictícios, teste o ciclo completo (comissão e atleta em janelas distintas). Confirme e ajuste a escala, a instrução e o momento da coleta com a comissão. Valide que link expirado, substituído, consumido ou fechado não retorna dados.
4. Valide regras de proteção de dados e autorização de atletas/menores com o clube; não use dados reais até a homologação.
5. Só depois do aceite, planeje o deploy da nova interface e migration em produção. Nada foi publicado nem executado sobre o banco de produção nesta entrega.

## Testes

`pnpm test` executa as regressões existentes e unidades de carga (fórmula, bandas válidas, ausência, cobertura, semana, múltiplas sessões, CSV). `pnpm test:load:sql` executa a migration e seus controles em PostgreSQL/PGlite local com dados fictícios e as funções reais de escopo de categoria extraídas do código anterior. Não substitui homologação do PostgREST/Auth no Supabase real.

## Próximas etapas (fora desta versão)

Relatório pós-jogo no padrão do PDF Galicia x Atlântico, carga planejada versus realizada, automação de envio autorizada, histórico visual ampliado e resumos narrativos auditáveis. Não dependem de substituir a base existente.

### Teste no navegador com API simulada

`pnpm test:load:browser` constrói um bundle isolado com URL Supabase fictícia, simula as rotas de API e navega pela interface real. Requer Chromium instalado pelo Playwright (`pnpm exec playwright-core install chromium`) ou a variável de ambiente `CHROMIUM_PATH` apontando para um Chromium compatível. Verifica entrada pelo calendário, abertura da coleta, formulário mobile, resposta única, cálculo, cobertura, correção, exportação e encerramento. Todos os registros do teste são fictícios. A execução não contata a produção.

O teste simulado em navegador e os testes SQL locais são complementares; a conexão real Supabase/PostgREST e a publicação continuam pendentes de homologação.

## Atualização 2.3.1 — página de vendas e Vercel

A página pública foi atualizada para apresentar scout, calendário, avaliações e ScoutHouse Load com uma demonstração visual claramente fictícia. As rotas existentes de login, cadastro e páginas legais foram preservadas; o texto distingue o scout que pode registrar offline da coleta de carga que depende de conexão.

O fallback para URL/chave padrão foi removido para impedir que um ambiente Preview não configurado acesse produção. Antes de promover a versão, configure explicitamente `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` na Vercel, separando Preview de Production. Uma build sem elas fica desconectada ou opera apenas no modo local legado; o módulo Load não se conecta. Não configure a chave service_role.
