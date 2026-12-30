# Scout por voz no jogo ao vivo (beta)

O painel do jogo (Registro rápido e Painel completo) oferece **Scout por voz**. Antes do jogo, a comissão deve ativar o recurso, confirmar autorização para gravar a própria voz, preparar o modelo com internet (aproximadamente 250 MB, mais o motor) e testar o aparelho. Não usar como única forma de scout enquanto a homologação de campo e Safari/iPhone estiver pendente.

1. Toque em **Gravar lance** e fale uma ação individual por vez, com o nome exato do atleta cadastrado ou uma camisa única no elenco. Ex.: “Léo Jardim, passe certo”, “passe certo, Léo Jardim” ou “camisa 8, passe certo”. A gravação termina ao tocar **Parar e reconhecer** ou após 12 segundos.
2. Confira nome, ação, período e relógio (momento de início da gravação, não o instante exato da fala). Corrija as seleções se necessário.
3. Somente **Confirmar lance** gera um evento de scout; o fluxo utiliza a mesma fila durável do registro manual. O texto “confirmado no aparelho” não significa que o servidor recebeu a ação. Confira o indicador de sincronização.
4. Cancelar ou descartar não cria evento. Voz não identificada, nome/camisa duplicados, setor de outro observador, reserva e mudanças de partida/período impedem seleção automática ou registro fora do contexto. Se o contexto mudou, registre manualmente.

O áudio curto é processado localmente, em memória, e descartado; não é enviado para a nuvem. Apenas o evento revisado (não o áudio ou a transcrição) segue pelo caminho existente de sincronização. O modelo público é baixado no primeiro uso. A função de gravação/importação e relatório por voz pós-jogo continua disponível separadamente.

O recurso usa a habilitação de voz existente `VITE_VOICE_PREVIEW`/ `VITE_VOICE_BETA`. Não há migração de banco de dados. Rollback: restaurar o deploy anterior a este commit, preservando os eventos já armazenados e a fila existente.

Validação: parser e contexto em `src/features/voice/liveVoiceModel.test.ts`; teste pelo calendário/jogo `pnpm test:live:voice:browser` usa captura/decodificação Chromium com microfone virtual, reconhecimento determinístico, dados fictícios e mock do backend. Ele cobre revisão, toque duplicado, atleta desconhecido, bloqueio de setor, cancelamento/falha, fila offline, resposta perdida/reenvio e tamanhos 320/390/768/1280, claro/escuro. O teste não mede a acurácia real do modelo no estádio, consumo de bateria nem homologação de iPhone.


Ensaio adicional em Chromium com microfone virtual e Whisper ONNX q8 real (revisão `36050c46d777d46dc4b5f43f6d90574fc38f8732`, modelo de ~242 MB disponibilizado localmente para o teste), usando somente voz sintética PT-BR:
- “Camisa oito, passe certo” saiu “Amis-Oito, passe certo!”. A seleção do atleta permaneceu vazia e o lance não foi gravado.
- “Passe certo, Léo Jardim” com 1,1 s de silêncio inicial saiu “Passe certo, Leo Jardim!” em dois trechos consecutivos. Ambos preencheram atleta e ação corretos; permaneciam rascunhos e foram descartados. O mesmo worker pré-aquecido foi reutilizado, sem novo download do modelo.
- Foram zero eventos oficiais nesses ensaios reais de reconhecimento; os testes separados de confirmação usam o backend de fixture.

Este é um teste controlado de funcionamento e falha segura, não uma estimativa de acurácia em campo. Aguarde a indicação **Gravando** antes de falar; confirme sempre os dados exibidos.
