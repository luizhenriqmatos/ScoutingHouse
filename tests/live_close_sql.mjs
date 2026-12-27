import {PGlite} from '@electric-sql/pglite'
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite({extensions:{pgcrypto}})
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',R='33333333-3333-4333-8333-333333333333',T='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',M='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const eid=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const q=async(sql,args=[])=> (await db.query(sql,args)).rows
const role=async(name,user='')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+name)}
let count=0;const pass=s=>{count++;console.log('✓',s)}
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create role supabase_admin;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to anon,authenticated;
 create function public.rls_auto_enable() returns event_trigger language plpgsql as $$begin null; end$$; create event trigger ensure_rls on ddl_command_end execute function public.rls_auto_enable();`)
 // Optional: run against a schema-only staging export, never against a live database.
 // Default fixture uses the relevant table definitions and guards from the project schema.
 if(process.env.SCOUT_SCHEMA_SQL) await db.exec(readFileSync(process.env.SCOUT_SCHEMA_SQL,'utf8'))
 else await db.exec(readFileSync(new URL('./fixtures/live-close-schema.sql',import.meta.url),'utf8'))
 if(process.env.SCOUT_SCHEMA_SQL) await db.exec(readFileSync(new URL('../supabase/migrations/20261227000000_scout_reference_catalog.sql',import.meta.url),'utf8'))
 await db.exec(readFileSync(new URL('../supabase/migrations/20261227010000_scout_atomic_close.sql',import.meta.url),'utf8'))
 await q('insert into auth.users values ($1),($2),($3)',[A,B,R])
 await role('postgres',A)
 await q("insert into teams(id,name,created_by) values($1,'Clube fictício',$2)",[T,A])
 await q("insert into team_members(team_id,user_id,role) values($1,$2,'admin'),($1,$3,'analista'),($1,$4,'leitura') on conflict do nothing",[T,A,B,R])
 await q("insert into calendar_events(team_id,id,category,type,title,date,inicio_previsto) values($1,'e1','Sub-17','Jogo','Partida fictícia','2026-12-26','2026-12-26T15:00:00Z')",[T])
 await q("insert into matches(id,team_id,category,calendar_event_id,match_date,status,phase,period,clock_base_seconds,commander_user_id,commander_name) values($1,$2,'Sub-17','e1','2026-12-26','live','first',1,600,$3,'A')",[M,T,A])
 await q("insert into match_players(match_id,team_id,athlete_id,athlete_name,sector,starter,on_field) values($1,$2,'a','Atleta A','ATA',true,true),($1,$2,'b','Atleta B','MEI',true,true)",[M,T])
 const add=async(n,kind,athlete,user)=>q("insert into match_events(id,match_id,team_id,kind,athlete_id,period,clock_seconds,created_by) values($1,$2,$3,$4,$5,1,300,$6)",[eid(n),M,T,kind,athlete,user])
 await add(1,'goal','a',A);await add(2,'shot_on_target','a',A);await add(3,'pass_ok','b',B)
 await role('authenticated',A)
 const snapshot=async()=> (await q('select public.scout_close_snapshot($1) s',[M]))[0].s
 const close=async(snap,rows,end=eid(99))=>(await q('select public.scout_close_match($1,$2::jsonb,$3::jsonb,$4,600) r',[M,JSON.stringify(snap),JSON.stringify(rows),end]))[0].r
 const row=(athlete_id,extra={})=>({athlete_id,minutes_played:10,goals:0,assists:0,shots:0,shots_on_target:0,accurate_passes:0,wrong_passes:0,tackles:0,possession_loss:0,fouls_committed:0,fouls_suffered:0,interceptions:0,...extra})
 let expected=[row('a',{goals:1,shots:2,shots_on_target:2}),row('b',{accurate_passes:2})]
 const old=await snapshot()
 await assert.rejects(()=>q("update matches set status='finished' where id=$1",[M]),/Encerramento atômico/);pass('fechamento direto legado bloqueado')
 await role('authenticated',B);await add(4,'pass_ok','b',B)
 await assert.rejects(()=>close(old,expected),/Somente o comando/);pass('observador não encerra')
 await role('authenticated',R);await assert.rejects(snapshot,/Sem acesso/);pass('leitura não acessa RPC de escrita')
 await role('anon');await assert.rejects(snapshot);pass('anônimo bloqueado')
 await role('authenticated',A);await assert.rejects(()=>close(old,expected),/SNAPSHOT_CHANGED/);pass('snapshot obsoleto não encerra')
 const current=await snapshot()
 await assert.rejects(()=>close(current,[expected[0],row('b',{accurate_passes:99})]),/Contagens divergentes/);pass('números inventados recusados')
 await assert.rejects(()=>close(current,[{...expected[0],minutes_played:99},expected[1]]),/Minutagem divergente/);pass('minutagem inventada recusada')
 assert.equal((await q("select count(*)::int n from scout_sessions where match_id=$1",[M]))[0].n,0);assert.equal((await q("select count(*)::int n from match_events where id=$1",[eid(99)]))[0].n,0);assert.equal((await q("select status from matches where id=$1",[M]))[0].status,'live');pass('falha reverte todas as escritas')
 await assert.rejects(()=>close(current,[expected[0]]),/Sessões incompletas/);pass('omissão de titular recusada')
 const result=await close(current,expected)
 assert.equal(result.already_closed,false);assert.equal(result.sessions.length,2);assert.equal(result.sessions[0].goals,1);assert.equal(result.sessions[0].shots_on_target,2);assert.equal(result.sessions[1].accurate_passes,2);pass('fechamento e sessões persistidos juntos')
 const again=await close(current,expected);assert.equal(again.already_closed,true);assert.deepEqual(again.sessions,result.sessions);pass('retry não duplica nem sobrescreve')
 await role('authenticated',B);await add(5,'pass_bad','b',B);assert.equal((await q('select status from match_events where id=$1',[eid(5)]))[0].status,'revisao');assert.equal((await q("select wrong_passes from scout_sessions where match_id=$1 and athlete_id='b'",[M]))[0].wrong_passes,0);pass('lance tardio preservado para revisão')
 await role('authenticated',A);await assert.rejects(()=>add(6,'period_end',null,A),/revisão/);pass('fim de período tardio não altera espelhos')
 await role('authenticated',B);await assert.rejects(()=>q("update match_events set deleted_at=now() where id=$1",[eid(4)]),/revisão/);pass('desfazer tardio não altera relatório oficial')
 await assert.rejects(()=>q("update matches set status='live' where id=$1",[M]),/protegido/);pass('cliente antigo não reabre jogo encerrado')
 console.log(count+' cenários de fechamento SQL aprovados')
}catch(e){console.error(String(e),e.where||'',e.detail||'');process.exitCode=1}finally{await db.close()}
