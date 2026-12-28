# Etapa 2 — Centro de operações

## Referências e decisões antes do desenvolvimento
- Fonte visual principal: ScoutHouse existente, com a identidade grafite/laranja e tipografia Instrument Sans/Archivo Black, já aprovada pelo proprietário. A etapa 2 não substitui a landing comercial (etapa 3).
- [Linear: redesenho do produto](https://linear.app/now/how-we-redesigned-the-linear-ui): reduzir o ruído da navegação, compactar cabeçalhos e distinguir superfícies por contraste, mantendo temas claro/escuro.
- [Hudl Insight](https://www.hudl.com/products/insight) e [Sportscode](https://www.hudl.com/products/sportscode): fluxo de preparação, operação ao vivo e pós-jogo; o próximo compromisso vira a ação central e o último com registros leva ao histórico. Não imitamos os recursos de vídeo, rastreamento ou IA dessas plataformas.
- [Apple tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars): cinco destinos estáveis, texto junto ao ícone, targets de 44 px, navegação separada dos controles da tela. No celular, dock com as mesmas seções do desktop.
- Refero MCP indisponível (NO_SUBSCRIPTION); referências primárias acima e guia de craft do Refero utilizados sem assinatura ou compra.

## Reference lock
Primária: ScoutHouse; manter preto/grafite, branco alto contraste, laranja apenas na ação e seleção, neutralidade das superfícies e tipografia existente. Linear acrescenta estrutura compacta e legibilidade, Hudl acrescenta sequência operacional. Semana MD com densidade editorial é o detalhe distintivo, usando os compromissos reais já salvos. Sem fotografia, ilustração aleatória, gradientes, gráficos fictícios ou avaliações automatizadas. O aplicativo de trabalho deve ser mais sóbrio que a landing.

## Decisões de implementação
- Categoria abre no painel “Hoje”, com próximo compromisso, semana clicável, quantidade de atletas sem posição, quantitativo de atletas avaliados e último evento com sessões vinculadas; todos calculados a partir dos registros existentes, sem consultar o banco por uma nova rota ou declarar conclusão de sincronização.
- A agenda é o ponto de acesso a todas as ações. Atalho de jogo usa o fluxo existente de seleção de operador, escopo de categoria, registro seguro e relatório pós-jogo. A leitura não inicia novo scout no painel.
- Se agenda vazia, apresentar estado vazio e acesso ao calendário; sem inventar treino, cronograma ou placar.
- Elenco tem busca local por nome, camisa e posição. Agenda mobile abre na semana, com navegação mês/semana e seleção de data intactas.
- Seleção de categorias mostra apenas as categorias liberadas e seus totais, sem somar categorias ocultas; cabeçalho compactado e estado de sincronização continua visível.
- No scout ao vivo, os avisos e ações de armazenamento e confirmação ficam em linhas distintas, com texto não truncado e alvos de 44 px; mesmos handlers/condições de bloqueio.
- Nenhuma modificação de banco, RLS/RPC, autenticação, PWA, regras de sincronização, registro ou fechamento; PR #6 preservada.
