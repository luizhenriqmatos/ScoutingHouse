# Round1 — confiabilidade de campo
Base: release publicado `7f6c939e7ef777f7a3c1129d821b555e2e7fca42`.
Não altera banco, credenciais, regras de encerramento nem dados oficiais.
## Três melhorias
1. Scout por voz: fases de decodificação, modelo, inferência e gravação da revisão; tempo decorrido, progresso somente quando o modelo informa a porcentagem real de um arquivo, sem ETA enganosa. Cancelamento mantém o áudio local e é bloqueado durante a gravação da revisão.
2. Pull e jogo ao vivo: contagem por página, detecção de IDs duplicados/ausentes e reinício único da leitura integral. Falhas preservam visão anterior; participantes também são paginados. Não equivale a snapshot transacional: o fechamento continua validado pelo RPC existente.
3. Exportação local de todos os candidatos do Scout por Voz (pendentes, confirmados, descartados) para auditoria/contingência, protegida contra fórmulas de planilha. Tempos inválidos não podem ser confirmados e não compõem o relatório. O CSV de auditoria não é o relatório oficial.
## Validação
Testes unitários para concorrência/paginação, integridade dos tempos e CSV. Fixture do navegador verifica progresso, cancelamento, preservação do áudio e exportação. Áudio longo em hardware real ainda exige homologação; não envie gravações particulares ao CI. Testes usam dados fictícios, sem migração.

## Preview e homologação de campo
A extensão de voz experimental é habilitada pela variável pública `VITE_VOICE_PREVIEW=true` somente no Preview da branch `feature/round1-field-reliability`. O build hospedado deve rodar `scripts/check-deploy-env.mjs`: no ambiente Preview ele exige exatamente a URL do Supabase staging `cutlxrjlziehdidkpxqo`, aceita somente o formato público da chave e rejeita o sinalizador beta de produção. Não configure nem copie credenciais de produção.
Use sempre o domínio imutável da implantação que corresponde ao commit revisado. A URL oficial e o alias de release anterior não são ambientes de homologação. Não promova a implantação enquanto o ensaio abaixo não for realizado e aprovado.
1. Abra o Preview em computador conectado à tomada e com internet; use apenas conta, clube e áudio fictícios com autorização. O primeiro uso pode baixar arquivos grandes do modelo.
2. Importe gravação sintética curta. Confira etapa, tempo decorrido e progresso do arquivo atual do modelo, quando disponível. Durante a inferência deve aparecer progresso indeterminado, não previsão de conclusão.
3. Cancele antes da gravação da revisão: o áudio deve sobreviver. Reinicie a transcrição, revise e exporte os candidatos, verificando se pendentes/descartados aparecem apenas no CSV de auditoria, não no relatório oficial.
4. Execute um ensaio de scout com observadores em celulares reais e internet intermitente; não finalize sem confirmar sincronização. A leitura paginada detecta determinadas instabilidades, não garante snapshot transacional (o encerramento RPC continua sendo a autoridade).
5. Valide gravações de duração próxima ao limite de 30 minutos no hardware de campo; o teste automatizado simula o motor de voz e não mede desempenho real do reconhecimento. Não use o áudio privado de Yago na CI. Antes do amistoso, combine método oficial de registro e contingência manual.
