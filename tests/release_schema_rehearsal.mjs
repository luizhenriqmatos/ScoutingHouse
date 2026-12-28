// Local-only rehearsal from a reviewed, sanitized schema-only export taken BEFORE
// the five release migrations. Never use a production connection or real user data.
// SCOUT_BASE_SCHEMA_SQL must name a local file with no COPY or real rows.
import {PGlite} from '@electric-sql/pglite'
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const path=process.env.SCOUT_BASE_SCHEMA_SQL
if(!path)throw new Error('SCOUT_BASE_SCHEMA_SQL must identify a reviewed local schema-only export')
const db=new PGlite({extensions:{pgcrypto}})
const q=async(sql,args=[])=>(await db.query(sql,args)).rows
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const T='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', U='11111111-1111-4111-8111-111111111111'
const saved=async()=>q(`select t.id,t.name,a.id as athlete_id,a.name as athlete_name,e.id as event_id,e.title,s.id as session_id,s.accurate_passes,s.wrong_passes
  from teams t join athletes a on a.team_id=t.id join calendar_events e on e.team_id=t.id
  join scout_sessions s on s.team_id=t.id where t.id=$1`,[T])
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create role supabase_admin;
  create schema auth;create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to anon,authenticated;
  create function public.rls_auto_enable() returns event_trigger language plpgsql as $$begin null; end$$;
  create event trigger ensure_rls on ddl_command_end execute function public.rls_auto_enable();`)
 await db.exec(readFileSync(path,'utf8'))
 assert.equal((await q("select to_regclass('public.training_load_sessions') tbl"))[0].tbl,null,'baseline must predate Load')
 // Schema-only dumps omit existing reference rows. Seed the historical three
 // match types for the synthetic club trigger; the candidate catalog adds events.
 await q("insert into public.tipo_partida(codigo,nome,ordem) values ('oficial','Jogo oficial',1),('amistoso','Amistoso',2),('jogo_treino','Jogo-treino',3)")
 await q('insert into auth.users values ($1)',[U])
 await q("insert into teams(id,name,created_by) values($1,'Clube fictício',$2)",[T,U])
 await q("insert into athletes(team_id,id,category,name) values($1,'a','Sub-17','Atleta fictício')",[T])
 await q("insert into calendar_events(team_id,id,category,type,title,date,inicio_previsto) values($1,'treino','Sub-17','Treino','Treino fictício','2026-12-27','2026-12-27T15:00:00Z')",[T])
 await q("insert into scout_sessions(team_id,id,category,mode,athlete_id,athlete_name,dominant_foot_snapshot,calendar_date,accurate_passes,wrong_passes) values($1,'manual','Sub-17','game','a','Atleta fictício','Direita','2026-12-27',8,2)",[T])
 const before=await saved();assert.equal(before.length,1)
 const migrations=['20261226010000_scouthouse_load','20261227000000_scout_reference_catalog','20261227010000_scout_atomic_close','20261228000000_scout_observer_sync','20261228010000_scout_official_sessions_guard']
 for(const name of migrations){
  const sql=read('../supabase/migrations/'+name+'.sql')
  // The Load migration has no explicit transaction; wrap it. Others have BEGIN/COMMIT.
  await db.exec(/^begin;/im.test(sql)?sql:'begin;\n'+sql+'\ncommit;')
  assert.deepEqual(await saved(),before,'legacy row changed by '+name)
  console.log('✓',name,'preservou clube, atleta, calendário e sessão fictícios')
 }
 for (const name of ['preflight','offline_preflight','release_preflight']){
  const rows=await q(read('../supabase/checks/'+name+'.sql'))
  assert.equal(rows.length,{preflight:47,offline_preflight:7,release_preflight:12}[name])
  assert.ok(rows.every(r=>r.resultado==='OK'),JSON.stringify(rows.filter(r=>r.resultado!=='OK')))
  console.log('✓',name,rows.length+'/'+rows.length)
 }
 // Demonstrate that legacy manual writes still work with the added guard.
 await q("select set_config('request.jwt.claim.sub',$1,false)",[U]);await db.exec('set role authenticated')
 await q("update scout_sessions set accurate_passes=9 where team_id=$1 and id='manual'",[T])
 assert.equal((await saved())[0].accurate_passes,9)
 await db.exec('reset role')
 console.log('✓ sessão manual continua editável; 5 migrations e 66 checks em schema histórico isolado')
}catch(e){console.error(String(e),e.where||'',e.detail||'');process.exitCode=1}finally{await db.close()}
