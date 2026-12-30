// PostgreSQL/WASM fixture integration test, with actual migration and existing category helper definitions.
// No credentials, production network, or real athlete data. npm install -D @electric-sql/pglite
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222', R='33333333-3333-4333-8333-333333333333', C='44444444-4444-4444-8444-444444444444', T='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', T2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const q=async(sql,args=[])=> (await db.query(sql,args)).rows
let count=0
const pass=(name)=>{count++; console.log('✓',name)}
const role=async(name,user='')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+name)}
try {
 await db.exec(`create role anon; create role authenticated; create schema auth; create schema private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,private to authenticated; grant usage on schema auth to anon;
 create table public.teams(id uuid primary key);
 create table public.team_members(team_id uuid,user_id uuid,role text,categorias text[]);
 create table public.calendar_events(team_id uuid,id text,category text,type text,title text,date date,md_tag text,deleted_at timestamptz,primary key(team_id,id));
 create table public.athletes(team_id uuid,id text,category text,name text,deleted_at timestamptz,primary key(team_id,id));`)
 const helpers=readFileSync(new URL('../supabase/migrations/20261116190000_v2_escopo_categoria.sql',import.meta.url),'utf8').split('create function private.can_see_category')[1].split('create function private.can_see_match')[0]
 await db.exec('create function private.can_see_category'+helpers)
 await db.exec('revoke all on function private.can_see_category(uuid,text),private.can_write_category(uuid,text) from public,anon; grant execute on function private.can_see_category(uuid,text),private.can_write_category(uuid,text) to authenticated;')
 await db.exec(readFileSync(new URL('../supabase/migrations/20261226010000_scouthouse_load.sql',import.meta.url),'utf8'))
 await q('insert into teams values ($1),($2)',[T,T2])
 await q("insert into team_members values ($1,$2,'admin',null),($3,$4,'admin',null),($1,$5,'leitura',array['Sub-17']),($1,$6,'treinador',array['Sub-15'])",[T,A,T2,B,R,C])
 await q("insert into calendar_events values ($1,'e1','Sub-17','Treino','Treino A','2026-12-16','MD-4',null),($1,'e2','Sub-17','Treino','Treino B','2026-12-16','MD-4',null),($2,'e3','Sub-17','Treino','Outro clube','2026-12-16','MD-4',null)",[T,T2])
 await q("insert into athletes values ($1,'a','Sub-17','Atleta A',null),($1,'b','Sub-17','Atleta B',null),($1,'x','Sub-15','Outro grupo',null),($2,'a','Sub-17','Outro clube',null)",[T,T2])
 await role('authenticated',A)
 const open=async(ev='e1',ids=['a','b'])=>(await q('select public.open_training_load($1,$2,$3::text[]) as id',[T,ev,ids]))[0].id
 await assert.rejects(()=>open('e1',['x']));await assert.rejects(()=>open('e1',['a','a']));pass('abertura recusa atleta fora da categoria e duplicatas')
 const sid=await open(), sid2=await open('e2',['a']);assert.notEqual(sid,sid2);await assert.rejects(()=>open());pass('duas sessões no dia, única coleta por evento')
 const [a,b]=await q('select * from training_load_entries where session_id=$1 order by athlete_id',[sid]);assert.equal(a.status,'pending');assert.equal(a.load_ua,null)
 await assert.rejects(()=>q("update training_load_entries set status='absent' where id=$1",[a.id]));pass('alteração direta bloqueada; apenas RPC auditada')
 const issue=async(id)=>(await q('select public.issue_training_load_link($1,48) as token',[id]))[0].token
 const old=await issue(a.id),token=await issue(a.id), tokenB=await issue(b.id)
 assert.notEqual(old,token);assert.match(token,/^[a-f0-9]{64}$/);pass('token opaco e rotação')
 await role('authenticated',B);assert.equal((await q('select * from training_load_entries')).length,0);await assert.rejects(()=>issue(a.id));pass('isolamento entre clubes')
 await role('authenticated',C);assert.equal((await q('select * from training_load_sessions')).length,0);await assert.rejects(()=>issue(a.id));pass('isolamento entre categorias do mesmo clube')
 await role('authenticated',R);assert.equal((await q('select * from training_load_entries')).length,3);await assert.rejects(()=>issue(a.id));await assert.rejects(()=>q('select public.close_training_load($1)',[sid]));pass('leitura não permite escrita ou fechamento')
 await role('anon')
 const view=async(t)=>(await q('select public.read_training_load_form($1) as form',[t]))[0].form
 const submit=async(t,p,m)=>(await q('select public.submit_training_load_form($1,$2,$3) as ok',[t,p,m]))[0].ok
 await assert.rejects(()=>q('select * from training_load_entries'));await assert.rejects(()=>q('select * from private.training_load_tokens'));assert.equal(await view(old),null);assert.equal(await view('bad'),null)
 const form=await view(token);assert.equal(form.athlete_name,'Atleta A');assert.equal(form.category,'Sub-17');assert.deepEqual(Object.keys(form).sort(),['athlete_name','category','event_date','event_title','md_tag']);pass('anon só recebe metadados do próprio formulário; sem acesso a tabelas')
 assert.equal(await submit(token,11,90),false);assert.equal(await submit(token,7,0),false);assert.equal(await submit(token,7,90),true);assert.equal(await submit(token,7,90),false);assert.equal(await view(token),null);pass('validação PSE/minutos, consumo único e sem sobrescrita')
 await role('authenticated',A);const result=(await q('select * from training_load_entries where id=$1',[a.id]))[0];assert.equal(result.load_ua,630);assert.equal(result.status,'received');assert.equal((await q('select * from training_load_entries where id=$1',[b.id]))[0].status,'pending');pass('UA materializada corretamente e segundo atleta preservado')
 await role('postgres');await q("update private.training_load_tokens set expires_at=now()-interval '1 second' where entry_id=$1",[b.id]);await role('anon');assert.equal(await view(tokenB),null);assert.equal(await submit(tokenB,5,90),false);pass('token expirado rejeitado')
 await role('authenticated',A);const refreshed=await issue(b.id);await q("select public.correct_training_load($1,'received',0,60,'PSE confirmado')",[b.id]);assert.equal((await q('select load_ua from training_load_entries where id=$1',[b.id]))[0].load_ua,0);await role('anon');assert.equal(await submit(refreshed,4,60),false);pass('correção auditada revoga link; zero real é válido')
 await role('authenticated',A);const other=(await q('select id from training_load_entries where session_id=$1',[sid2]))[0].id;const last=await issue(other);await q('select public.close_training_load($1)',[sid2]);await role('anon');assert.equal(await submit(last,6,80),false);pass('fechamento bloqueia respostas pendentes')
 await role('authenticated',A);assert.ok((await q("select * from training_load_audit where action='staff_correction'")).length===1);assert.ok((await q("select * from training_load_audit where action='athlete_response'")).length===1);pass('auditoria preserva submissão e alteração')

 // New migration is additive: first rehearse safe rollback on original data, then test v2.
 await db.exec('reset role')
 const migration=readFileSync(new URL('../supabase/migrations/20261230090000_round1_athlete_monitoring.sql',import.meta.url),'utf8')
 const rollback=readFileSync(new URL('../supabase/rollback/20261230090000_round1_athlete_monitoring.down.sql',import.meta.url),'utf8')
 await db.exec(migration)
 assert.equal((await q('select load_ua from training_load_entries where id=$1',[a.id]))[0].load_ua,630)
 await db.exec(rollback)
 assert.equal((await q("select to_regclass('private.training_load_monitoring') tbl"))[0].tbl,null)
 assert.equal((await q('select load_ua from training_load_entries where id=$1',[a.id]))[0].load_ua,630)
 pass('migração/rollback antes de novas respostas preservam carga antiga')
 await db.exec(migration)
 await q("insert into calendar_events values ($1,'future','Sub-17','Treino','Treino futuro','2099-01-01','MD-2',null),($1,'legacy','Sub-17','Jogo','Jogo futuro','2099-01-02','MD',null),($1,'optout','Sub-17','Treino','Teste opcional','2099-01-03','MD-2',null)",[T])
 await role('authenticated',A)
 const future=await open('future'),legacy=await open('legacy',['a']),optout=await open('optout',['b'])
 const [fa,fb]=await q('select * from training_load_entries where session_id=$1 order by athlete_id',[future])
 const fl=(await q('select id from training_load_entries where session_id=$1',[legacy]))[0].id
 const fo=(await q('select id from training_load_entries where session_id=$1',[optout]))[0].id
 const ta=await issue(fa.id),tb=await issue(fb.id),tl=await issue(fl),to=await issue(fo)
 await q('select public.set_training_load_minutes($1,80)',[fb.id])
 assert.equal((await q('select status from training_load_entries where id=$1',[fb.id]))[0].status,'pending')
 pass('data futura permitida; minutos antes da resposta não criam UA')
 await role('anon')
 const meta=(await q('select public.read_training_load_form_v2($1) as v',[ta]))[0].v
 assert.deepEqual(Object.keys(meta).sort(),['event_date','event_title','event_type','md_tag'])
 const submitV2=async(t,p,reported,regions,intensity,notes='')=>(await q('select public.submit_training_load_form_v2($1,$2,$3,$4::text[],$5,$6) ok',[t,p,reported,regions,intensity,notes]))[0].ok
 assert.equal(await submitV2(ta,7,true,['joelho'],0),false)
 assert.equal(await submitV2(ta,7,true,['joelho','joelho'],4),false)
 assert.equal(await submitV2(ta,7,true,['invalid'],3),false)
 assert.equal(await submitV2(ta,7,false,['joelho'],0),false)
 assert.equal(await submitV2(ta,7,true,[],3),false)
 assert.equal(await submitV2(ta,7,true,['joelho'],3,'x'.repeat(501)),false)
 assert.equal(await submitV2(ta,7,true,['joelho','panturrilha'],3,'Relato fictício'),true)
 assert.equal(await submitV2(ta,7,true,['joelho'],2),false)
 assert.equal(await submitV2(tb,5,false,[],0),true)
 assert.equal(await submit(tl,9,999),true)
 assert.equal(await submitV2(to,6,null,[],null,'nota indevida'),false)
 assert.equal(await submitV2(to,6,null,[],null,''),true)
 assert.equal((await q('select public.read_training_load_form_v2($1) v',[ta]))[0].v,null)
 await assert.rejects(()=>q('select public.read_training_load_monitoring($1)',[fa.id]))
 await assert.rejects(()=>q('select public.set_training_load_minutes($1,70)',[fa.id]))
 await assert.rejects(()=>q('select * from private.training_load_monitoring'))
 pass('resposta anônima v2 valida regiões/intensidade/texto, consome link e não divulga identidade')
 await role('authenticated',A)
 const [first,second]=await q('select * from training_load_entries where session_id=$1 order by athlete_id',[future])
 assert.equal(first.status,'partial');assert.equal(first.pse,7);assert.equal(first.minutes,null);assert.equal(first.load_ua,null)
 assert.equal(second.status,'received');assert.equal(second.load_ua,400)
 const oldEntry=(await q('select * from training_load_entries where id=$1',[fl]))[0];assert.equal(oldEntry.status,'partial');assert.equal(oldEntry.minutes,null)
 const report=(await q('select public.read_training_load_monitoring($1) as v',[fa.id]))[0].v
 assert.deepEqual(report.regions,['joelho','panturrilha']);assert.equal(report.intensity,3);assert.equal(report.notes,'Relato fictício')
 assert.equal((await q('select public.read_training_load_monitoring($1) as v',[fl]))[0].v,null)
 assert.equal((await q('select public.read_training_load_monitoring($1) as v',[fo]))[0].v,null)
 assert.equal((await q('select pse from training_load_entries where id=$1',[fo]))[0].pse,6)
 await q('select public.set_training_load_minutes($1,90)',[fa.id])
 assert.equal((await q('select load_ua from training_load_entries where id=$1',[fa.id]))[0].load_ua,630)
 assert.equal((await q('select public.read_training_load_monitoring($1) v',[fa.id]))[0].v.notes,'Relato fictício')
 assert.ok(!(JSON.stringify(await q('select * from training_load_audit where session_id=$1',[future])).includes('Relato fictício')))
 await assert.rejects(()=>q('select * from private.training_load_monitoring'))
 pass('somente comissão completa UA; resposta anterior e dor privada preservadas, sem dado sensível em auditoria geral')
 for(const actor of [R,C,B]){
  await role('authenticated',actor)
  await assert.rejects(()=>q('select public.read_training_load_monitoring($1)',[fa.id]))
  await assert.rejects(()=>q('select public.set_training_load_minutes($1,100)',[fa.id]))
  await assert.rejects(()=>q('select * from private.training_load_monitoring'))
 }
 pass('leitor, categoria alheia e outro clube não leem dor ou alteram minutos')
 await db.exec('reset role')
 await assert.rejects(()=>db.exec(rollback),/ROLLBACK BLOCKED/)
 // PGlite keeps transaction aborted after a raised exception; reset transaction before checks.
 await db.exec('rollback')
 assert.equal((await q('select count(*)::int n from private.training_load_monitoring'))[0].n,2)
 pass('rollback pós-coleta recusa apagar dados privados/parciais')
 console.log(count+' cenários SQL aprovados')
} finally {await db.close()}
