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
 await db.exec(readFileSync(new URL('../supabase/migrations/20261228000000_scout_observer_sync.sql',import.meta.url),'utf8'))
 await db.exec(readFileSync(new URL('../supabase/migrations/20261228010000_scout_official_sessions_guard.sql',import.meta.url),'utf8'))
 const preflight=await q(readFileSync(new URL('../supabase/checks/offline_preflight.sql',import.meta.url),'utf8'));assert.equal(preflight.length,7);assert.ok(preflight.every(r=>r.resultado==='OK'));pass('7 guardas offline de schema e grants verificadas')
 const releaseSql=readFileSync(new URL('../supabase/checks/release_preflight.sql',import.meta.url),'utf8')
 const releaseScan=async()=>await q(releaseSql)
 const release=await releaseScan();assert.equal(release.length,12);assert.equal(release.filter(r=>r.item.startsWith('trigger ')&&r.resultado==='OK').length,4);
 if(process.env.SCOUT_SCHEMA_SQL) assert.ok(release.every(r=>r.resultado==='OK'),JSON.stringify(release))
 await db.exec('alter table public.scout_sessions disable trigger scout_sessions_linked_guard');
 assert.equal((await releaseScan()).find(r=>r.item==='trigger scout_sessions_linked_guard').resultado,'BLOQUEIO');
 await db.exec('alter table public.scout_sessions enable trigger scout_sessions_linked_guard');pass('preflight detecta guarda desligada')
 await q('insert into auth.users values ($1),($2),($3)',[A,B,R])
 await role('postgres',A)
 await q("insert into teams(id,name,created_by) values($1,'Clube fictício',$2)",[T,A])
 await q("insert into team_members(team_id,user_id,role) values($1,$2,'admin'),($1,$3,'analista'),($1,$4,'leitura') on conflict do nothing",[T,A,B,R])
 await q("insert into calendar_events(team_id,id,category,type,title,date,inicio_previsto) values($1,'e1','Sub-17','Jogo','Partida fictícia','2026-12-26','2026-12-26T15:00:00Z')",[T])
 await q("insert into matches(id,team_id,category,calendar_event_id,match_date,status,phase,period,clock_base_seconds,commander_user_id,commander_name) values($1,$2,'Sub-17','e1','2026-12-26','live','first',1,600,$3,'A')",[M,T,A])
 await q("insert into match_players(match_id,team_id,athlete_id,athlete_name,sector,starter,on_field) values($1,$2,'a','Atleta A','ATA',true,true),($1,$2,'b','Atleta B','MEI',true,true)",[M,T])
 assert.equal((await releaseScan()).find(r=>r.item==='nenhuma partida em preparação ou ao vivo').resultado,'BLOQUEIO');pass('preflight bloqueia jogo em andamento')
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
 let current=await snapshot()
 await assert.rejects(()=>close(current,[expected[0],row('b',{accurate_passes:99})]),/Contagens divergentes/);pass('números inventados recusados')
 await assert.rejects(()=>close(current,[{...expected[0],minutes_played:99},expected[1]]),/Minutagem divergente/);pass('minutagem inventada recusada')
 assert.equal((await q("select count(*)::int n from scout_sessions where match_id=$1",[M]))[0].n,0);assert.equal((await q("select count(*)::int n from match_events where id=$1",[eid(99)]))[0].n,0);assert.equal((await q("select status from matches where id=$1",[M]))[0].status,'live');pass('falha reverte todas as escritas')
 await assert.rejects(()=>close(current,[expected[0]]),/Sessões incompletas/);pass('omissão de titular recusada')
 // A displaced observer remains accountable until their own attestation.
 await role('postgres',A)
 await q("insert into sessao_registro(id,match_id,team_id,user_id,user_name,escopo,inicio,fim) values($1,$2,$3,$4,'B','ALL',now()-interval '1 hour',now()-interval '1 minute'),($5,$2,$3,$4,'B','MEI',now(),null)",[eid(301),M,T,B,eid(302)])
 await role('authenticated',A);await assert.rejects(()=>close(current,expected),/OBSERVERS_PENDING/);pass('observador sem confirmação bloqueia fechamento atômico')
 assert.equal((await q("select count(*)::int n from scout_sessions where match_id=$1",[M]))[0].n,0)
 await role('anon');await assert.rejects(()=>q('select public.scout_confirm_observer_sync($1,true)',[M]));pass('anônimo não pode confirmar')
 await role('authenticated',R);await assert.rejects(()=>q('select public.scout_confirm_observer_sync($1,true)',[M]),/indisponível/);pass('leitura não pode confirmar')
 await role('authenticated',A);await assert.rejects(()=>q('select public.scout_confirm_observer_sync($1,true)',[M]),/sem sessão/);pass('comandante sem sessão não confirma por outro usuário')
 await role('authenticated',B);await assert.rejects(()=>q('update sessao_registro set sync_confirmed_at=now() where match_id=$1',[M]),/permission denied/);pass('cliente não forja confirmação por escrita direta');assert.equal((await q('select public.scout_confirm_observer_sync($1,true) ok',[M]))[0].ok,true)
 assert.equal((await q('select count(*)::int n from sessao_registro where match_id=$1 and user_id=$2 and sync_confirmed_at is not null',[M,B]))[0].n,2);pass('observador confirma suas duas sessões')
 await add(7,'pass_ok','b',B)
 assert.equal((await q('select count(*)::int n from sessao_registro where match_id=$1 and user_id=$2 and sync_confirmed_at is not null',[M,B]))[0].n,0);pass('novo lance invalida confirmação')
 await role('authenticated',A);current=await snapshot();expected=[expected[0],row('b',{accurate_passes:3})]
 await assert.rejects(()=>close(current,expected),/OBSERVERS_PENDING/);pass('nova confirmação exigida')
 await role('authenticated',B);await q('select public.scout_confirm_observer_sync($1,true)',[M]);await role('authenticated',A)
 const result=await close(current,expected)
 assert.equal(result.already_closed,false);assert.equal(result.sessions.length,2);assert.equal(result.sessions[0].goals,1);assert.equal(result.sessions[0].shots_on_target,2);assert.equal(result.sessions[1].accurate_passes,3);pass('fechamento e sessões persistidos juntos')
 const again=await close(current,expected);assert.equal(again.already_closed,true);assert.deepEqual(again.sessions,result.sessions);pass('retry não duplica nem sobrescreve')
 await role('authenticated',B);
 await assert.rejects(()=>q("update scout_sessions set accurate_passes=999 where match_id=$1 and athlete_id='b'",[M]),/Sessão de jogo ao vivo protegida/);
 await assert.rejects(()=>q("update scout_sessions set match_id=null where match_id=$1 and athlete_id='b'",[M]),/Sessão de jogo ao vivo protegida/);
 await assert.rejects(()=>q("update scout_sessions set deleted_at=now() where match_id=$1 and athlete_id='b'",[M]),/Sessão de jogo ao vivo protegida/);
 await assert.rejects(()=>q("insert into scout_sessions(team_id,id,category,match_id) values($1,'match-forged','Sub-17',$2)",[T,M]),/Sessão de jogo ao vivo protegida/);
 assert.equal((await q("select accurate_passes from scout_sessions where match_id=$1 and athlete_id='b'",[M]))[0].accurate_passes,3);
 pass('analista não adultera, desvincula, exclui ou forja sessão oficial');
 await assert.rejects(()=>q("update match_events set team_id=$1 where id=$2",['dddddddd-dddd-4ddd-8ddd-dddddddddddd',eid(4)]),/Identidade da partida protegida|Jogo encerrado/);pass('evento protegido contra mudança de identidade');
 await role('authenticated',A);
 await assert.rejects(()=>q("delete from scout_sessions where match_id=$1",[M]),/Sessão de jogo ao vivo protegida|permission denied/);
 await assert.rejects(()=>q("delete from matches where id=$1",[M]),/Partida protegida|permission denied/);
 await assert.rejects(()=>q("update matches set calendar_event_id='changed' where id=$1",[M]),/Identidade da partida protegida/);
 pass('comando não exclui nem desloca partida consolidada');
 const protectedRetry=await close(current,expected);assert.deepEqual(protectedRetry.sessions,result.sessions);pass('retry retorna os totais originalmente persistidos');

 await role('authenticated',B);await add(5,'pass_bad','b',B);assert.equal((await q('select status from match_events where id=$1',[eid(5)]))[0].status,'revisao');assert.equal((await q("select wrong_passes from scout_sessions where match_id=$1 and athlete_id='b'",[M]))[0].wrong_passes,0);pass('lance tardio preservado para revisão')
 await role('authenticated',A);await assert.rejects(()=>add(6,'period_end',null,A),/revisão/);pass('fim de período tardio não altera espelhos')
 await role('authenticated',B);await assert.rejects(()=>q("update match_events set deleted_at=now() where id=$1",[eid(4)]),/revisão/);pass('desfazer tardio não altera relatório oficial')
 await assert.rejects(()=>q("update matches set status='live' where id=$1",[M]),/protegido/);pass('cliente antigo não reabre jogo encerrado')
 // Rehearsal on a second fictitious match: two 45-minute periods, a replacement and a dismissal.
 await role('postgres',A)
 const M2='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
 await q("insert into calendar_events(team_id,id,category,type,title,date,inicio_previsto) values($1,'e2','Sub-17','Jogo','Ensaio fictício','2026-12-28','2026-12-28T15:00:00Z')",[T])
 await q("insert into matches(id,team_id,category,calendar_event_id,match_date,status,phase,period,clock_base_seconds,commander_user_id,commander_name) values($1,$2,'Sub-17','e2','2026-12-28','live','second',2,2700,$3,'A')",[M2,T,A])
 await q("insert into match_players(match_id,team_id,athlete_id,athlete_name,sector,starter,on_field) values($1,$2,'a','Atleta A','ATA',true,false),($1,$2,'b','Atleta B','MEI',true,false),($1,$2,'c','Reserva C','ATA',false,true),($1,$2,'d','Reserva D','DEF',false,false)",[M2,T])
 const act=async(n,kind,athlete,period,seconds,user=A)=>q("insert into match_events(id,match_id,team_id,kind,athlete_id,period,clock_seconds,created_by) values($1,$2,$3,$4,$5,$6,$7,$8)",[eid(n),M2,T,kind,athlete,period,seconds,user])
 await role('authenticated',A)
 await act(101,'period_start',null,1,0);await act(102,'cartao_amarelo','b',1,600)
 await act(103,'sub_out','a',1,1800);await act(104,'sub_in','c',1,1800)
 await act(105,'period_end',null,1,2700);await act(106,'period_start',null,2,0)
 if(process.env.SCOUT_SCHEMA_SQL) {
  await role('authenticated',B);await assert.rejects(()=>act(107,'cartao_amarelo','c',2,300,B),/Só o comando/);pass('observador não registra cartão')
  await assert.rejects(()=>act(108,'sub_out','c',2,300,B),/Só o comando/);pass('observador não registra substituição')
  await role('authenticated',A)
 }
 await act(109,'cartao_amarelo','b',2,1200)
 if(process.env.SCOUT_SCHEMA_SQL) {
  const reds=await q("select count(*)::int n from match_events where match_id=$1 and athlete_id='b' and kind='cartao_vermelho_2o_amarelo' and deleted_at is null",[M2])
  assert.equal(reds[0].n,1);pass('segundo amarelo gera exatamente uma expulsão')
  await assert.rejects(()=>act(110,'pass_ok','b',2,1800),/Atleta já expulso/);pass('lance após expulsão recusado')
 }
 await act(111,'goal','c',2,1800)
 const snap2=(await q('select public.scout_close_snapshot($1) s',[M2]))[0].s
 const expected2=[row('a',{minutes_played:30}),row('b',{minutes_played:65}),row('c',{minutes_played:60,goals:1,shots:1,shots_on_target:1})]
 const close2=async(rows)=>(await q('select public.scout_close_match($1,$2::jsonb,$3::jsonb,$4,2700) r',[M2,JSON.stringify(snap2),JSON.stringify(rows),eid(199)]))[0].r
 await assert.rejects(()=>close2(expected2.slice(0,2)),/Sessões incompletas/);pass('reserva que entrou não pode ser omitido')
 const closed2=await close2(expected2)
 const actual=closed2.sessions.map(s=>[s.athlete_id,s.minutes_played,s.goals])
 assert.deepEqual(actual,[['a',30,0],['b',65,0],['c',60,1]]);pass('minutagem 30/65/60 verificada em dois tempos; reserva não utilizado ausente')
 await assert.rejects(()=>act(112,'sub_in','d',2,2500),/revisão/);pass('substituição tardia bloqueada')
 const retry2=await close2(expected2);assert.deepEqual(retry2.sessions,closed2.sessions);pass('retry após perda de resposta preserva sessões do ensaio')
 await role('postgres',A);
 await q("update scout_sessions set accurate_passes=999 where match_id=$1 and athlete_id='b'",[M]);
 assert.equal((await releaseScan()).find(r=>r.item==='sessões atômicas conciliadas com eventos e minutos').resultado,'BLOQUEIO')
 await q("update scout_sessions set accurate_passes=3 where match_id=$1 and athlete_id='b'",[M])
 pass('gate detecta adulteração anterior à proteção')
 const finalGate=await releaseScan()
 assert.equal(finalGate.find(r=>r.item==='nenhuma partida em preparação ou ao vivo').resultado,'OK')
 if(process.env.SCOUT_SCHEMA_SQL) assert.ok(finalGate.every(r=>r.resultado==='OK'),JSON.stringify(finalGate))
 pass('gate após encerramentos reconciliados');
 console.log(count+' cenários de fechamento SQL aprovados')
}catch(e){console.error(String(e),e.where||'',e.detail||'');process.exitCode=1}finally{await db.close()}

