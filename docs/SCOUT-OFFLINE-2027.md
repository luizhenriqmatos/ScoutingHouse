# ScoutHouse — candidato de operação offline

**Gate:** branch isolada, dados fictícios. Não aplicar a migration deste candidato no staging usado pelo Preview anterior enquanto ele estiver em teste. Nenhuma alteração em produção.

## Protocolo
- Cada operação recebe identificador próprio na fila IndexedDB, no escopo projeto/usuário/clube/evento. A tela somente confirma após concluir a transação local com durabilidade strict. Operações relacionadas, por exemplo substituição + atualização da relação, entram na mesma transação local.
- Web Locks coordena abas de uma origem. Envios em ordem; ACK remove somente IDs daquele lote. O cliente consulta os IDs de eventos gravados antes/depois de escrever. Resposta perdida e atualização 2xx sem efeito não autorizam remover dados. Eventos idempotentes; alterações estruturais são verificadas e podem exigir revisão.
- Respostas transitórias aguardam; recusados ficam persistentemente na lista com motivo. Envio só com a identidade correspondente ao escopo. Os recibos confirmados ficam disponíveis até a próxima leitura do servidor. Snapshot contém apenas dados de jogo, sem senha ou token.
- Se os dados antigos da fila estiverem pendentes ou ilegíveis, a versão bloqueia gravação e mantém os bytes, sem interpretar como vazio. Antes de mudar de versão, drene a fila antiga com a respectiva conta e confira no banco; não limpe armazenamento nem troque o domínio no meio de uma partida. Não há migração automática de operações antigas de propriedade desconhecida.
- O service worker pré-carrega o shell estático e os assets do build. Não intercepta APIs, login, links de relatório/PSE ou respostas de autenticação. Só `/app` sem parâmetros tem fallback de navegação; sem primeira visita online, conta válida, clube e snapshot previamente carregado, não há retomada segura. Cache do jogo tem limite de 12h. Em um navegador novo, valide que o shell está preparado antes da partida.
- O operador pode exportar pendências localmente em JSON (contêm dados do clube; guardar em local autorizado). O botão de retenção solicita storage persistente ao navegador; se não aceito, ainda existe risco de expulsão de cache. Nenhum software pode garantir sobrevivência a limpeza deliberada, perda do aparelho ou falha física do armazenamento.
- Cada observador deve usar sua própria conta, em apenas um aparelho. Ao terminar, pressionar **Confirmar sincronização**, o que sela sua fila e registra atestado no banco após zero pendentes/recusados. Retomar exige conexão e revoga confirmação. Uma escrita posterior invalida atestados. Sessões anteriores/transferidas também entram no gate de fechamento. O comandante deve confirmar sua própria fila na tela. O banco recusa fechamento atômico se qualquer outro participante registrado não tiver confirmado. Não transferir comando/setor durante queda de rede; novas/estruturais alterações não aceitas devem ir para reconciliação humana.
- O banco não consegue atestar dados que nunca lhe foram enviados por um aparelho não registrado, ou por usuário compartilhado entre aparelhos. A declaração do operador e o teste físico continuam obrigatórios.

## Sequência de verificação e liberação
1. Manter Preview anterior e main intactos. O candidato muda o protocolo e é incompatível com a antiga tela depois de aplicar a migration.
2. Aprovar uma janela de mudança no staging, com filas vazias e backup/schema conferido; ou criar um staging separado compatível com a configuração do build. Não usar dados de produção.
3. Aplicar apenas `20261228000000_scout_observer_sync.sql` após confirmar as migrations anteriores. Rodar `supabase/checks/preflight.sql` e `supabase/checks/offline_preflight.sql`; 47 + 7 checks devem estar OK.
4. Configurar o domínio Preview exato em variáveis e Authentication URLs do staging autorizado.
5. Executar CI e ensaio real com Luiz e Yago: abrir partida nos dois celulares; modo avião em B; registrar passe certo, mais um passe errado e desfazer; fechar/reabrir `/app` offline e selecionar novamente clube/categoria/partida; registrar novo passe. Após voltar à rede, confirmar zero perda/duplicação, conferir ambos aparelhos e relatório; tentar fechar antes da confirmação de B, deve bloquear. Confirmar B, retomar, registrar, e verificar invalidação; confirmar novamente e encerrar.
6. Testar resolução de pendências, acesso por conta separada e capacidade de operar com internet instável. Meta: mediana local ≤3 segundos e zero perda/duplicação, não inferida a partir de testes sintéticos.
7. Enquanto não validado, utilizar kit de contingência para jogos reais. Qualquer publicação/produção requer autorização separada e plano de reversão. Não reverter schema removendo atestados ou filas sem exportação e revisão.

## Testes automáticos
- `pnpm test`, `pnpm test:ops`, `pnpm test:load:sql`, `pnpm test:live:sql`, `pnpm test:preflight`, `pnpm build`.
- `pnpm test:site:browser`, `pnpm test:load:browser`, `pnpm test:live:browser`, `pnpm test:offline:browser`.
- `SCOUT_SCHEMA_SQL=/caminho/schema-v2.sql pnpm test:live:sql` é opcional: schema-only autorizado, PGlite local, nenhum banco hospedado.
- O ensaio de app usa API simulada; o de IndexedDB usa duas abas reais do Chromium e um servidor HTTP local para provar reload sem rede. Não substituem iOS/Android em rede física ou dois observadores independentes.
