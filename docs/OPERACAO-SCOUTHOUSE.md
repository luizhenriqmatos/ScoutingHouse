# Operação ScoutHouse

## Fluxo de entrega

```
Branch de trabalho → PR → CI (build, unitário, SQL e navegador)
                              ↓
              Vercel Preview + Supabase staging
                              ↓
             Homologação real e aceite do responsável
                              ↓
            autorização expressa → release em produção
```

O GitHub é a fonte de verdade. A CI usa Node 24, pnpm exato definido em package.json,
lockfile congelado e ações fixadas por SHA. Não recebe credenciais de banco ou Vercel,
não faz deploy diretamente, não escreve em bancos hospedados e não publica artefatos
com dados reais. Os testes SQL usam PGlite/fixtures; os fluxos de navegador simulam a API.
Eles não substituem a homologação real de dois observadores.

## Ambientes

| Ambiente | Banco | App |
|---|---|---|
| Desenvolvimento/testes isolados | fixture local, sem dados reais | localhost |
| Homologação | Supabase `cutlxrjlziehdidkpxqo` | Vercel Preview |
| Produção | Supabase `flniuxtlodyumvfennyw` | Vercel Production |

A validação de build bloqueia URL vazia, URL de outro projeto e chave que não tenha o
formato publicável em builds hospedados. Não imprime segredos. Configure as duas
variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente correspondente;
o tipo deve ser configuração pública (o cliente Vite torna os valores visíveis).
Nunca armazene uma chave administrativa ou senha em VITE_.
A validação garante formato e destino, não autenticação: confirme no navegador e na API.
Para um único staging compartilhado, use configuração Preview geral apenas após
confirmar que todas as branches de preview realmente devem usar esse banco.
Branches concorrentes que exigem schemas incompatíveis não podem testar juntas.

## Homologação pendente e primeiro rollout

1. Não altere `main`. Confira a cadeia de PRs Load → Scout ao Vivo → fechamento → operação.
2. Confirme o estado atual do catálogo e das migrações de staging por leitura. Se faltar o
   catálogo, use a migração versionada e idempotente de referência, apenas no staging.
3. Verifique se observadores encerraram os testes do cliente anterior. A migração de
   fechamento bloqueia a antiga operação de encerrar partida. Valide pré-condições,
   backup e recuperação antes de aplicar.
4. Confirme o Preview conectado ao ref de staging (sem fallback local-first), e faça
   as jornadas de dois observadores, PSE, reconexão, correção e fechamento.
5. Mantenha PRs em draft até validação e revisão; não use auto-merge e não promova
   o Preview antes de aceite explícito. Merge para main pode disparar deploy Vercel.

## Automação de banco: próximo passo, após reconciliar histórico

- Não usar db push contra os projetos existentes antes de comparar versões e schema.
- Registrar exatamente a migração aprovada, ambiente, hash e resultado.
- Montar preflight somente leitura no staging; para escrita, limitar execução ao
  staging, validar identidade do projeto e estado esperado, com autorização da
  migração, backup e transação quando suportado.
- Não habilitar automaticamente a integração de migrations em produção. A migração
  existente e os timestamps históricos podem divergir; resolver isso primeiro.
- Acesso por sessão autorizada no navegador ou credenciais restritas, armazenadas no
  cofre do serviço (não no repositório, nem no chat). Produção exige autorização
  separada e rollback de aplicativo não reverte alterações SQL.
- GitHub Actions pode executar os testes a cada PR; se houver suporte no plano,
  exigir o status de CI e revisão na branch principal. Caso contrário, manter
  o gate de release operacional manual.

## Comandos para reproduzir

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm test:ops
pnpm test:load:sql
pnpm test:live:sql
pnpm build
pnpm exec playwright-core install --with-deps chromium
pnpm test:site:browser
pnpm test:load:browser
pnpm test:live:browser
```

O teste de browser usa dados fictícios e bloqueia requisições externas aos fixtures.
Verificar deploy, falhas de CI e revisões no GitHub/Vercel; comunicar apenas mudanças
relevantes. Se falhar, investigar causa e corrigir em branch, sem promover produção.
