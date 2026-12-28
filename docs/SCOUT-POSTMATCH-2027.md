# Relatório pós-jogo — etapa 1

## Fluxo e limites

- Após o fechamento atômico bem-sucedido, o comandante recebe a prévia automaticamente. Partidas já encerradas pelo fluxo atômico podem ser consultadas pelo botão **Abrir relatório pós-jogo** no resumo. Requer conta com permissão de escrita no jogo (RPC existente); perfis de leitura continuam com o resumo normal. Não amplia RLS ou grants, não cria uma tabela e não envia informações a serviços externos.
- A emissão consulta `scout_close_snapshot` novamente, com o id/clube/categoria/evento conferidos, e exige fechamento atômico e sessões confirmadas. Se o servidor falhar, não exporta um relatório vazio nem usa registros locais. **Atualizar dados** refaz a leitura. O arquivo é um retrato daquele snapshot, não um atestado de cobertura integral.
- O relatório usa os mesmos cálculos de contagem e minutagem do fechamento. Incluir apenas eventos confirmados (ou legado sem status, conforme a regra existente), não anulados/deletados. Em revisão ou suspeita de duplicata ficam fora e o estado é explicitamente “Revisão pendente”; caso contrário, “Para conferência da comissão”. Não divulgar antes de conferir cobertura e registros pendentes.
- Referência de requisitos: modelo de relatório de 3 seções encaminhado pelo stakeholder (lances/coletivo, destaques/atenção, tabela individual). O relatório individual inclui todos os relacionados, inclusive reserva não utilizada; legenda e valores por período.
- Melhor aproveitamento de passes: mínimo 10 tentativas, empates preservados. Até três posições por volume, com empates no limite. Não há ranking global de qualidade nem vinculação automática de assistência a gol. Ações com bola usam passes tentados + perdas + finalizações totais; gols não contam duas vezes. Progressões e posse percentual não existem como eventos no catálogo atual e não são estimadas.
- `Imprimir / salvar PDF` abre a impressão nativa do navegador em A4 paisagem; tabelas podem continuar em novas páginas conforme o volume. CSV inclui todos os atletas, status, escopo e proteção contra fórmulas; texto e PDF contêm a metodologia e avisos. O arquivo é privado e não é publicado ou enviado automaticamente.
- Sem nova migration, sem alterações de produção. Homologação física continua pendente.

## Evidência de testes

- Teste unitário dedicado: 257/314 = 81,8%, gols/chutes inclusivos, exclusão de lances invalidados, minutagem em dois tempos/prorrogação, expulsão, empates, mínimo 10 passes, proteção de CSV, falhas de integridade.
- Regressão browser com API simulada: fechamento automático abre relatório, falha do snapshot bloqueia exportação, retry, totais, 12 relacionados, revisão tardia, download CSV, documento PDF com todos os atletas, layout mobile e desktop.
- As métricas não provam que todos os lances físicos foram capturados. O ensaio com Yago e os observadores permanece um gate independente.
