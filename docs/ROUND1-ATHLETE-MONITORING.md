# Round1 — monitoramento do atleta e sincronização
**Base da produção:** 7f6c939e7ef777f7a3c1129d821b555e2e7fca42.
## Coleta
- Link individual/único, sem pedir nome, categoria ou minutos. Escala PSE 0–10, dor sim/não ou prefiro não informar, regiões, intensidade e observação opcional.
- Comissão informa minutos efetivamente realizados na tabela (antes ou depois da resposta). PSE sem minutos = aguardando minutos; minutos sem PSE = pendente; só PSE e minutos completos entram em UA/média.
- Relatório individual restrito à comissão com permissão de escrita nessa categoria. Monitoramento não é diagnóstico.
- Dados de dor ficam em schema privado; não fazem parte de tabelas públicas, auditoria geral, exportação semanal ou compartilhamento automático. Registros antigos permanecem e são identificados como dor não coletada. O link legado preserva PSE mas ignora minutos enviados pelo atleta.
- Dados de saúde, especialmente de menores, devem ser coletados e usados somente com base legal e autorização aplicáveis do clube; não inserir dados reais em homologação. Observações devem limitar-se ao necessário. O atleta pode optar por não informar dor e enviar apenas PSE; não se cria registro privado nesse caso. Não publicar os relatórios.
## Calendário e sincronização
Não existe bloqueio de data futura. Um cache divergente de scout oficial antes parava todo o lote, inclusive agenda e elenco. A solução mantém conflito local sem upsert/delete oficial e sincroniza alterações independentes. A abertura de coleta aguarda confirmação da sincronização de agenda/elenco. O normalizador preserva matchId e minutesPlayed no reload; recuperação de metadados antigos só quando todos os demais campos correspondem à versão oficial. Nenhum lance/outbox alterado.
## Release e retorno seguro
1. CI com migração real em PostgreSQL/WASM isolado + fixture browser futura com scout divergente e formulário móvel.
2. Ensaiar Supabase staging, testar app Preview, confirmar restrições anônimas e por clube/categoria e só depois aplicar migration aditiva no projeto oficial. Sem dados reais de teste.
3. Deploy produção exclusivamente do commit validado, após verificar backup e migração. No rollback antes de coletar novos dados, a migration down preserva todos os registros antigos. Após novos registros, a down recusa a execução: manter schema e usar frontend compatível, sem apagar respostas parciais ou monitoramento.
