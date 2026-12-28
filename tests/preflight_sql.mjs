// Inspect the same SQL delivered for hosted staging, but only in isolated PGlite.
// The legacy tables and their RLS flags are synthetic; new migrations are real.
import {PGlite} from '@electric-sql/pglite'
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite({extensions:{pgcrypto}})
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const sql = read('../supabase/checks/preflight.sql')
const scan = async () => {
  const rows = (await db.query(sql)).rows
  assert.equal(rows.length, 47, 'unexpected/incomplete checklist')
  assert.equal(new Set(rows.map(r => r.grupo + ':' + r.item)).size, rows.length)
  assert(rows.every(r => ['OK','BLOQUEIO'].includes(r.resultado)))
  return rows.filter(r => r.resultado !== 'OK').map(r => r.item)
}
let count=0
const pass=name=>{count++;console.log('✓',name)}
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon, authenticated;`)
  await db.exec(read('./fixtures/live-close-schema.sql'))
  await db.exec(`create table public.athletes(team_id uuid,id text,category text,name text,deleted_at timestamptz,primary key(team_id,id));
    create table public.tipo_partida(codigo text primary key,nome text,ordem integer);
    create table public.tipo_evento(codigo text,nome text,nome_curto text,escopo text,exige_atleta boolean,familia_metrica text,afeta_placar boolean,janela_dedupe_s integer,ordem integer,cor_token text,clube_id uuid);
    create unique index fixture_event_global on public.tipo_evento(codigo) where clube_id is null;
    alter table public.teams enable row level security;
    alter table public.calendar_events enable row level security;
    alter table public.athletes enable row level security;
    alter table public.matches enable row level security;
    alter table public.match_players enable row level security;
    alter table public.match_events enable row level security;
    alter table public.scout_sessions enable row level security;`)
  const helpers = read('../supabase/migrations/20261116190000_v2_escopo_categoria.sql').split('create function private.can_see_category')[1].split('create function private.can_see_match')[0]
  await db.exec('create function private.can_see_category'+helpers)
  await db.exec(read('../supabase/migrations/20261226010000_scouthouse_load.sql'))
  const before=await scan()
  assert.equal(before.length,27)
  assert(before.includes('public.scout_close_snapshot(uuid)'))
  assert(before.includes('pass_ok'))
  pass('schema sem catálogo e fechamento bloqueia (27/47)')
  await db.exec(read('../supabase/migrations/20261227000000_scout_reference_catalog.sql'))
  await db.exec(read('../supabase/migrations/20261227010000_scout_atomic_close.sql'))
  assert.deepEqual(await scan(),[])
  pass('47/47 verificações OK após migrations reais na fixture')
  await db.exec('alter table public.matches disable trigger matches_atomic_close_guard')
  assert.deepEqual(await scan(),['matches.matches_atomic_close_guard'])
  pass('trigger desabilitado detectado')
  await db.exec('alter table public.matches enable trigger matches_atomic_close_guard')
  await db.exec('grant execute on function public.scout_close_snapshot(uuid) to anon')
  assert.deepEqual(await scan(),['public.scout_close_snapshot(uuid)'])
  pass('grant direto indevido detectado')
  await db.exec('revoke execute on function public.scout_close_snapshot(uuid) from anon')
  await db.exec('alter table public.training_load_entries disable row level security')
  assert.deepEqual(await scan(),['public.training_load_entries'])
  pass('RLS desabilitada detectada')
  await db.exec('alter table public.training_load_entries enable row level security')
  await db.exec("delete from public.tipo_evento where codigo='pass_ok' and clube_id is null")
  assert.deepEqual(await scan(),['pass_ok'])
  pass('referência ausente detectada')
  await db.exec(read('../supabase/migrations/20261227000000_scout_reference_catalog.sql'))
  assert.deepEqual(await scan(),[])
  pass('catálogo restaurado: checklist íntegro')
  console.log(`${count} cenários passaram; nenhum banco hospedado foi acessado.`)
} finally {
  await db.close()
}
