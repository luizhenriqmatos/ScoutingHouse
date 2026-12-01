-- DOWN do aceite de Termos. ATENÇÃO: apaga os registros de aceite. Exporte antes se houver linhas.
drop trigger if exists aceite_usuario_carimbo on public.aceite_usuario;
drop function if exists private.aceite_usuario_carimbo();
drop table if exists public.aceite_usuario;
