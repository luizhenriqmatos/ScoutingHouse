# Etapa 3 — landing comercial premium

## Brief e reference lock (antes do desenvolvimento)

Público: analistas de desempenho, treinadores, preparadores e gestores de clubes da base ao profissional. A página vende uma rotina operacional, não um painel genérico. O visitante precisa entender em segundos, experimentar sem cadastro e poder abrir o produto existente. O usuário aprovou a direção Nike .SWOOSH/SAP e informou que não tem previsão de fotografias.

- **Primária:** linguagem visual .SWOOSH original, [projeto do diretor de arte Myles Thompson](https://www.mylesthompsoncreative.com/selected-works) e [arquivo One Page Love](https://onepagelove.com/swoosh): fundo preto/grafite, grid fino visível, tipografia monumental sem serifas e elemento digital dominante. Trazer a energia editorial esportiva, não logos ou layout copiado.
- **Secundária:** [SAP Good Energy](https://sapgoodenergy.com/) e [conceito Figur](https://figur123.com/fig54-sap/): simplicidade material, apresentar o produto no centro da narrativa, benefícios concretos e mensuráveis a partir do próprio produto; evitar alegações sem evidência. Não copiar embalagem, fotografia ou tipografia proprietária.
- **Produto:** interface ScoutHouse da etapa 2 e fluxo de campo consistente com [Hudl Sportscode](https://www.hudl.com/products/sportscode): captura, organização e leitura pós-jogo, sem alegar tracking/vídeo/IA que não temos.
- Refero MCP retornou NO_SUBSCRIPTION. Usamos referências públicas e craft do Refero, sem compra.

### Decisões e limites

1. Grafite quase preto #101110, papel #f5f4ef, laranja ScoutHouse #e95537 para CTA e contadores/estados selecionados. Instrument Sans local, hero em caixa-alta com peso 700 e composição ampla. Sem gradiente violeta, imagens esportivas genéricas ou uma fileira de cartões repetitivos.
2. Hero “O jogo termina. O dado fica.” e uma jogada esquemática interativa, feita em SVG original: cada clique inclui um evento fictício e atualiza o placar/indicadores com `reportCollective`, as mesmas definições do scout. Ilustração explicitamente sem tracking. Sem autoplay, sem API, sem analytics/pixel, sem armazenamento de dados do visitante.
3. Dor → mecanismo de solução → demonstração PSE real local → prova de interface: capturas reais da homologação, com dados fictícios, não mockups inventados. Seção pós-jogo revela PDF e tabela do produto já construído. Movimento por feedback após clique, redução de movimento respeitada.
4. CTA principal para demonstrar; CTA de conta vai para `/app?cadastro=1` e Entrar para `/app`. Rotas de convites, relatórios, PSE, login e recuperação preservadas. Links de anúncio com somente parâmetros de campanha conhecidos mostram landing (sem armazenar parâmetros); parâmetros desconhecidos/mistos continuam no app. Nenhuma alteração em domínios, pagamentos, banco ou produção.
5. Transparência: scout offline exige acesso e preparação prévios; confirmar sincronização antes do fechamento. Controle de carga via link exige internet. Nenhum dado garante ausência de lesão, cobertura integral ou resultados esportivos. Sem depoimentos, logos de clubes, preços, time savings ou cliente profissional não comprovado.
