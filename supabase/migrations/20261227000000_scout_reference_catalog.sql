-- Restore only immutable reference catalog entries on schema-only staging, without replacing existing rows.
begin;
insert into public.tipo_partida (codigo, nome, ordem) values
  ('oficial', 'Jogo oficial', 1), ('amistoso', 'Amistoso', 2), ('jogo_treino', 'Jogo-treino', 3) on conflict(codigo) do nothing;
insert into public.tipo_evento (codigo, nome, nome_curto, escopo, exige_atleta, familia_metrica, afeta_placar, janela_dedupe_s, ordem, cor_token) values
  ('pass_ok',         'Passe certo',        'Passe ✓',    'individual', true,  'passe',        false, 3,    1,  'green'),
  ('pass_bad',        'Passe errado',       'Passe ✗',    'individual', true,  'passe',        false, 3,    2,  'red'),
  ('tackle',          'Desarme',            'Desarme',    'individual', true,  'defesa',       false, 4,    3,  'purple'),
  ('interception',    'Interceptação',      'Intercep.',  'individual', true,  'defesa',       false, 4,    4,  'purple'),
  ('possession_loss', 'Perda de posse',     'Perda',      'individual', true,  'posse',        false, null, 5,  'orange'),
  ('shot',            'Finalização',        'Final.',     'individual', true,  'finalizacao',  false, 6,    6,  'blue'),
  ('shot_on_target',  'Finalização no gol', 'No gol',     'individual', true,  'finalizacao',  false, 6,    7,  'blue'),
  ('goal',            'Gol',                'Gol',        'individual', true,  'finalizacao',  true,  15,   8,  'yellow'),
  ('assist',          'Assistência',        'Assist.',    'individual', true,  'criacao',      false, null, 9,  'yellow'),
  ('foul_committed',  'Falta cometida',     'Falta com.', 'individual', true,  'falta',        false, null, 10, 'red'),
  ('foul_suffered',   'Falta sofrida',      'Falta sof.', 'individual', true,  'falta',        false, null, 11, 'green'),
  ('corner_for',      'Escanteio a favor',  'Esc. favor', 'coletivo',   false, 'bola_parada',  false, null, 12, ''),
  ('corner_against',  'Escanteio contra',   'Esc. contra','coletivo',   false, 'bola_parada',  false, null, 13, ''),
  ('opponent_goal',   'Gol do adversário',  'Gol adv.',   'coletivo',   false, 'placar',       true,  15,   14, ''),
  ('sub_out',         'Saiu',               'Saiu',       'individual', true,  'substituicao', false, null, 15, ''),
  ('sub_in',          'Entrou',             'Entrou',     'individual', true,  'substituicao', false, null, 16, ''),
  ('period_start',    'Início de período',  'Início',     'coletivo',   false, 'periodo',      false, null, 17, ''),
  ('period_end',      'Fim de período',     'Fim',        'coletivo',   false, 'periodo',      false, null, 18, '') on conflict(codigo) where clube_id is null do nothing;
commit;
