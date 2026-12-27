# ScoutHouse — evolução de frontend 2027 (candidato)
Base: versão 2.3.1, feature/scouthouse-load. Alterações restritas à interface. Nenhuma migração, política de acesso ou configuração de produção alterada.

## O problema observado
- A categoria, o cabeçalho e o gráfico disputavam o primeiro viewport com a tarefa principal. Cobertura e pendências só apareciam ao rolar.
- Na tela estreita, a tabela exigia rolagem lateral.
- A página comercial tinha imagens ilustrativas, mas o lead precisava criar conta para experimentar a proposta.
- O bundle JS principal compilado era de aproximadamente 717 KB (minificado); todo o aplicativo era importado na entrada.

## O que foi implementado
- Painel de carga: sessão em foco, média das respostas válidas, barra de cobertura, pendentes e ausentes, acesso direto aos registros, gráfico do microciclo com eixo UA, distinção textual e visual de dados incompletos, filtros por situação, layout de cartões no celular. CSV continua exportando todos os registros da semana; impressão preserva a lista inteira.
- Formulário de atleta: contexto compacto, escolha PSE explícita e alvos de toque maiores; mantém os limites e validações originais.
- Landing: proposta específica para futebol de base, CTA para uma demonstração local sem cadastro, cálculo usando o mesmo módulo puro de métricas, resultados e cobertura que mudam conforme a resposta; dados fictícios identificados. O nome atual continua provisório.
- Rotas públicas, app e formulários carregados sob demanda com Suspense; fonte Instrument Sans auto-hospedada (SIL OFL, licença junto aos arquivos).

## Como rodar
Use Node e pnpm compatíveis com package.json. No diretório raiz:
1. `pnpm install --frozen-lockfile`
2. `pnpm dev` (landing na raiz; a demonstração funciona sem Supabase).
3. Para uso no staging, copie .env.example para .env.local e configure exclusivamente o URL e a chave publishable de staging, nunca service_role.
4. `pnpm build` e `pnpm test`
5. `pnpm test:load:browser` e `pnpm test:site:browser` (Chromium instalado; use CHROMIUM_PATH se necessário). Testes Playwright usam API simulada e dados fictícios.

## Evidência local
- Build TypeScript/Vite passou; 111 testes unitários passaram.
- Testes Chromium confirmaram navegação staff simulada, abertura de coleta, link, resposta do atleta, bloqueio de reuso, cálculo, filtro, ausência, CSV e fechamento; visual inspecionado desktop e 390px.
- Demonstração comercial confirmada em 1440px e 390px: PSE 6 × 75 = 450 UA, PSE 4 × 50 = 200 UA, média 325 UA, cobertura 2/3 e terceiro atleta pendente; reinício e rota #demo.
- Build sem credenciais: maior chunk JS ~232 KB, contra ~717 KB no candidato anterior à divisão por rota. Isso não é uma medição de latência em produção.
- Homologação real Vercel/Supabase e aceitação do stakeholder continuam pendentes. A escala PSE 0–10 já existente no protótipo não foi alterada; confirmar na homologação.

## Direção
Referências de produto (não cópias): PlayerData (sessão/agenda/carga), Catapult (interpretação a partir de métricas), Teamworks AMS (contexto individual/coletivo).
A próxima evolução deve ser um fluxo de operação ao vivo com navegação estável e controle de ações no scout, seguido de relatório pós-jogo. Só depois expandir integrações ou inteligência automática. Antes de marketing pago, medir tempo para abrir coleta, cobertura e uso recorrente em um piloto.
