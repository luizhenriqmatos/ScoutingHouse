# ScoutHouse — Scout ao vivo, candidato 2027
Base: candidato visual de 2027 entregue anteriormente, derivado da versão 2.3.1. O fluxo real permanece no código existente: calendário → operador → jogo, usando Supabase e a fila de eventos já implementados. Nenhuma mudança de schema, RLS, Vercel ou produção.

## O que mudou
- Registro rápido é a tela inicial no celular. No desktop o painel completo continua sendo o padrão; ambos podem ser alternados.
- Selecione explicitamente uma camisa: os 11 titulares cabem em duas linhas no viewport de 390 px; o nome e posição aparecem antes da grade de ações. Nenhum atleta é selecionado automaticamente.
- Ações de atleta com contador atualizado, placar, confirmação do último lance e desfazer do registro mostrado. O código confere atleta em campo, setor e permissão existente antes de registrar; não permite que a nova tela desfaça eventos de outro usuário.
- Opções de ajuste e encerramento de tempo ficam recolhidas no modo rápido. Pausar e retomar continuam acessíveis.
- Estado visível da fila deste aparelho, incluindo pendentes, ausência de conexão e recusados. Finalização fica bloqueada quando há problema conhecido de sincronização local. A sincronização dos demais aparelhos deve ser conferida antes de fechar a partida.
- Painel completo mantém disciplina, substituições, histórico, elenco e estatísticas existentes.
- Resumo atual inclui placar, passes certos e finalizações no gol, além das tabelas existentes e botão de copiar. Em jogo, usa o relógio observado na tela.

## Teste operacional
Rodar a landing com pnpm dev, sem credenciais; para o jogo real, configurar somente staging.
`pnpm build` · `pnpm test` · `pnpm test:live:browser` (Chromium instalado ou CHROMIUM_PATH).
O teste Chromium navega pelo app, calendário e nome do operador, usa API simulada, 11 titulares e um reserva.
Confere seleção explícita, bloqueio de atleta de outro setor, passe, finalização/gol e placar, desfazer somente a ação registrada pelo usuário e não outra pessoa, alternância do painel, fila sem conexão, reconexão e resumo parcial. A prévia HTML separada usa o mesmo componente visual e regras puras; não acessa o Supabase.

## Limite e próxima validação
Não foi testado em partidas reais nem com dois dispositivos conectados ao Supabase de staging. A finalização concorrente e a geração de sessões exigem homologação específica; o bloqueio protege apenas pendências conhecidas pelo aparelho. Testar duas pessoas, setores distintos, troca de titular, modo somente leitura, perda de rede, recusa real e reconciliação pós-jogo. O relatório pós-jogo completo continua sendo a segunda entrega do stakeholder.

## Roteiro de aceite em dois celulares (staging, dados fictícios)
1. Confirme o commit do Preview, as variáveis de staging (nunca produção), e use duas contas distintas autorizadas, por setor. Escale 11 titulares e um reserva; inclua também um perfil somente leitura.
2. Telefone A: atleta #9 registra uma finalização no gol (defendida) e um gol. Telefone B: atleta de outro setor registra dois passes certos, registra um passe errado sem rede e desfaz esse passe. Tente registrar no setor alheio e com o perfil somente leitura; ambos devem ser bloqueados.
3. Reconecte B, confirme fila vazia e ausência de recusas, confira os dois aparelhos e recarregue a partida. Placar esperado 1–0; #9: duas finalizações, ambas no gol (um gol); atleta B: dois passes tentados, dois certos. Sem perdas nem duplicatas. Teste substituição com relógio controlado e confira os minutos.
4. Compare o mesmo roteiro no painel anterior e rápido com dados fictícios isolados, alternando a ordem de execução. Meça a mediana desde o comando de ação com atleta já selecionado até confirmação local (meta ≤ 3 s); sincronização remota é uma medição separada. Registre erros, tempo e contagens.
5. Em partida separada, simule encerramento concorrente com B offline, retorno de rede e nova tentativa de geração de sessões. Confirme que o registro tardio aparece para reconciliação, que as sessões não se duplicam e que a contagem final é coerente. Se não passar, bloqueie a publicação, preserve os eventos e investigue.
6. Regressão Load: três atletas; duas respostas válidas (450 UA e 200 UA), terceira pendente. Média 325 UA entre respondentes, cobertura 2/3; pendência não é zero. Teste a entrega do formulário sem login de comissão no ambiente autorizado.

Aprovação de Preview não autoriza merge nem migração em produção.
