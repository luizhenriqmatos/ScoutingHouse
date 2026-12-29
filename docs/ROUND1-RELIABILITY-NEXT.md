# Round1 — confiabilidade de campo
Base: release publicado `7f6c939e7ef777f7a3c1129d821b555e2e7fca42`.
Não altera banco, credenciais, regras de encerramento nem dados oficiais.
## Três melhorias
1. Scout por voz: fases de decodificação, modelo, inferência e gravação da revisão; tempo decorrido, progresso somente quando o modelo informa a porcentagem real de um arquivo, sem ETA enganosa. Cancelamento mantém o áudio local e é bloqueado durante a gravação da revisão.
2. Pull e jogo ao vivo: contagem por página, detecção de IDs duplicados/ausentes e reinício único da leitura integral. Falhas preservam visão anterior; participantes também são paginados. Não equivale a snapshot transacional: o fechamento continua validado pelo RPC existente.
3. Exportação local de todos os candidatos do Scout por Voz (pendentes, confirmados, descartados) para auditoria/contingência, protegida contra fórmulas de planilha. Tempos inválidos não podem ser confirmados e não compõem o relatório. O CSV de auditoria não é o relatório oficial.
## Validação
Testes unitários para concorrência/paginação, integridade dos tempos e CSV. Fixture do navegador verifica progresso, cancelamento, preservação do áudio e exportação. Áudio longo em hardware real ainda exige homologação; não envie gravações particulares ao CI. Testes usam dados fictícios, sem migração.
