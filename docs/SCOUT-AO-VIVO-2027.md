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
2. Telefone A: atleta #9 registra uma finalização no gol (defendida) e um gol. Telefone B: atleta de outro setor registra um passe certo com rede, ativa modo avião, registra outro passe certo e um passe errado sem rede; desfaz apenas o passe errado. Tente registrar no setor alheio e com o perfil somente leitura; ambos devem ser bloqueados.
3. Reconecte B, confirme fila vazia e ausência de recusas, confira os dois aparelhos e recarregue a partida. Placar esperado 1–0; #9: duas finalizações, ambas no gol (um gol); atleta B: dois passes tentados, dois certos. Sem perdas nem duplicatas. Teste substituição com relógio controlado e confira os minutos.
4. Compare o mesmo roteiro no painel anterior e rápido com dados fictícios isolados, alternando a ordem de execução. Meça a mediana desde o comando de ação com atleta já selecionado até confirmação local (meta ≤ 3 s); sincronização remota é uma medição separada. Registre erros, tempo e contagens.
5. Em partida separada, simule encerramento concorrente com B offline, retorno de rede e nova tentativa de geração de sessões. Confirme que o registro tardio aparece para reconciliação, que as sessões não se duplicam e que a contagem final é coerente. Se não passar, bloqueie a publicação, preserve os eventos e investigue.
6. Regressão Load: três atletas; duas respostas válidas (450 UA e 200 UA), terceira pendente. Média 325 UA entre respondentes, cobertura 2/3; pendência não é zero. Teste a entrega do formulário sem login de comissão no ambiente autorizado.

Aprovação de Preview não autoriza merge nem migração em produção.

## Evolução: fechamento transacional (candidato separado)
O scout só apresenta encerramento confirmado depois da resposta da RPC. Ela bloqueia a linha da partida, compara novamente o snapshot, valida contagens e minutos contra eventos confirmados e grava o fim do período, as sessões e o estado da partida numa única transação. Se algum operador registrar enquanto o comandante revisa o snapshot, a tentativa é recusada e o comandante pode atualizar e repetir. O ID de cada sessão continua determinístico; reenvio após uma resposta HTTP perdida apenas lê as sessões já gravadas.

- Eventos individuais e de placar/escanteios recebidos após o fechamento transacional ficam em revisão no servidor; não entram nos totais. A interface lista esses registros. Alterações estruturais tardias (cronômetro, cartão, substituição, desfazer) são recusadas e permanecem na fila local de recusados para conferência humana. Nenhuma aprovação automática de lances tardios.
- O encerramento de uma partida não garante que todos os aparelhos sem rede transmitiram seus lances. É obrigatório conferir os aparelhos antes de encerrar; a integração real com dois operadores ainda precisa ser homologada. Fechamentos legados não são automaticamente regenerados.
- Os bloqueios impedem que clientes antigos encerrem partidas por escrita direta após instalar a migration. Não aplicar a migration enquanto ainda se testa a versão anterior no mesmo banco. O rollback do frontend sozinho não reverte o protocolo; não apagar registros, coluna de versão ou tabelas. Revisar a migração e o plano de contingência antes de qualquer publicação.

### Preflight e homologação
1. No Supabase **staging**, confira os catálogos: `select codigo from public.tipo_partida order by codigo;` Deve existir oficial, amistoso e jogo_treino. O ensaio local com schema-only reproduziu uma falha de FK ao criar clube se os catálogos estiverem vazios.
2. Somente mediante autorização para staging, aplicar `20261227000000_scout_reference_catalog.sql` (insere apenas referências faltantes) e `20261227010000_scout_atomic_close.sql`. Não aplicar as migrations históricas indiscriminadamente. Produção: não executar.
3. Testar Preview do candidato conectado ao staging: duas contas autorizadas, registro, offline, reconexão, snapshot concorrente, perda de resposta, repetição, fechamento e fila de revisão. Conferir registros oficiais, não apenas a UI.
4. `npm run test:live:sql` roda a fixture local. Com uma cópia schema-only autorizada, `SCOUT_SCHEMA_SQL=/caminho/schema.sql npm run test:live:sql` valida sobre o schema real isolado (sem conexão externa). Chromium usa API simulada; não substitui o teste com dois dispositivos e PostgreSQL hospedado.

## Candidato separado de confiabilidade offline
Consultar [SCOUT-OFFLINE-2027.md](SCOUT-OFFLINE-2027.md). O protocolo deste candidato necessita nova migration e validação; não aplicar sobre o ambiente usado pelo Preview anterior sem janela autorizada.
