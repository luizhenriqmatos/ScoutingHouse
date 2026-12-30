import {chromium} from 'playwright-core'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const dist=mkdtempSync(join(tmpdir(),'scout-live-ui-'))
execFileSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--outDir',dist,'--emptyOutDir'],{env:{...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:54321',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testlocal',VITE_VOICE_PREVIEW:'true'},stdio:'ignore'})
const USER='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',TEAM='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',MATCH='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',SESSION='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const date=new Date(),now=date.toISOString(),iso=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
const event={team_id:TEAM,id:'evt',category:'Sub-17',type:'Jogo',title:'Copa de demonstração',date:iso,md_tag:'MD',opponent:'Visitante',location:'CT',time:'15:00',updated_at:now,deleted_at:null}
const roster=[['1','Atleta A','GOL','DEF'],['8','Léo Jardim','MC','MEI'],['9','Atleta C','ATA','ATA'],['11','Atleta D','PE','ATA'],['2','Atleta E','LD','DEF'],['3','Atleta F','ZAG','DEF'],['4','Atleta G','ZAG','DEF'],['6','Atleta H','LE','DEF'],['5','Atleta I','VOL','MEI'],['10','Atleta J','MEI','MEI'],['7','Atleta K','PD','ATA'],['12','Atleta L','GOL','DEF']]
const athletes=roster.map(([number,name,positions],i)=>({team_id:TEAM,id:'a'+i,category:'Sub-17',name,number,positions,age:'16',height:'',weight:'',dominant_foot:'Direita',updated_at:now,deleted_at:null}))
const players=roster.map(([number,athlete_name,positions,sector],i)=>({match_id:MATCH,team_id:TEAM,athlete_id:'a'+i,athlete_name,number,positions,sector,dominant_foot:'Direita',starter:i!==11,on_field:i!==11,updated_at:now}))
const m={id:MATCH,team_id:TEAM,category:'Sub-17',calendar_event_id:'evt',opponent:'Visitante',match_date:iso,status:'live',phase:'first',period:1,clock_running:false,clock_started_at:null,clock_base_seconds:780,commander_user_id:USER,commander_name:'Comissão Demo',opponent_goals:0,sessions_generated_at:null,updated_at:now}
let ownScope='ALL'
let events=[{id:'other-1',match_id:MATCH,team_id:TEAM,kind:'pass_ok',athlete_id:'a0',period:1,clock_seconds:600,created_by:OTHER,created_by_name:'Observador Defesa',created_at:new Date(date-30000).toISOString(),deleted_at:null}]
const user={id:USER,aud:'authenticated',role:'authenticated',email:'teste@example.invalid',app_metadata:{},user_metadata:{},created_at:now}
const jwt=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:USER,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url')+'.test'
const session={access_token:jwt,refresh_token:'test',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
let offline=false, closeAttempts=0, savedSessions=[], delayClosedBundle=false, loseResponseOnce=false, skipUndoOnce=false, observerConfirmed=true, reportFailOnce=false
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block',permissions:['microphone']})
 await ctx.addInitScript(({session,user})=>{localStorage.setItem('sb-127-auth-token',JSON.stringify(session));localStorage.setItem('scouthouse_legal_'+user.id,'999')},{session,user})
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url()),path=u.pathname,method=route.request().method()
  if(u.hostname==='localhost'){
   const p=path.startsWith('/assets/')||path.startsWith('/fonts/')||path==='/scout-offline-worker.js'?dist+path:join(dist,'index.html')
   if(!existsSync(p))return route.fulfill({status:404,body:'missing'})
   const ct=p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.woff2')?'font/woff2':'text/html'
   return route.fulfill({status:200,contentType:ct,body:readFileSync(p)})
  }
  if(u.hostname!=='127.0.0.1'||u.port!=='54321')return route.abort()
  if(offline)return route.abort()
  const hdr={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'content-range','content-type':'application/json'}
  if(method==='OPTIONS')return route.fulfill({status:204,headers:hdr})
  const answer=(body,status=200)=>route.fulfill({status,headers:{...hdr,...(Array.isArray(body)?{'content-range':body.length?'0-'+(body.length-1)+'/'+body.length:'*/0'}:{})},body:JSON.stringify(body)})
  if(path==='/auth/v1/user')return answer(user)
  if(path.startsWith('/rest/v1/rpc/')){
   const rpc=path.split('/').pop(),payload=route.request().postDataJSON()??{}
   if(rpc==='my_clubs')return answer([{team_id:TEAM,name:'Clube Demo',role:'admin',athletes:12,sessions:0,evaluations:0,categorias:null}])
   if(rpc==='can_create_club')return answer(true)
   if(rpc==='server_now')return answer(new Date().toISOString())
   if(rpc==='scout_close_snapshot'){if(reportFailOnce){reportFailOnce=false;return answer({message:'Servidor indisponível para relatório'},503)}return answer({match:m,players,events})}
   if(rpc==='scout_close_match'){
     closeAttempts++;
     if(closeAttempts===1)return answer({code:'P0001',message:'SNAPSHOT_CHANGED: chegaram registros; atualize e tente novamente.'},400)
     assert.equal(payload.p_match,MATCH);assert.equal(payload.p_sessions.filter(r=>r.athlete_id==='a2')[0].goals,1);assert.equal(payload.p_sessions.filter(r=>r.athlete_id==='a2')[0].shots_on_target,2)
     savedSessions=payload.p_sessions;
     events.push({id:payload.p_end_id,match_id:MATCH,team_id:TEAM,kind:'period_end',athlete_id:null,period:1,clock_seconds:payload.p_seconds,created_by:USER,created_at:new Date().toISOString(),deleted_at:null})
     Object.assign(m,{status:'finished',phase:'done',clock_running:false,clock_base_seconds:payload.p_seconds,atomic_close_version:1,sessions_generated_at:new Date().toISOString()})
     return answer({already_closed:false,sessions:savedSessions})
   }
   if(rpc==='assumir_setor'){ownScope=payload.p_escopo;return answer({id:SESSION,user_id:USER,user_name:'Comissão Demo',escopo:ownScope})}
   return answer(null)
  }
  const tbl=path.split('/').pop()
  if(tbl==='match_events'){
   if(method==='POST'){const rows=route.request().postDataJSON();for(const row of rows){assert.ok(row.created_by===USER);assert.ok(row.athlete_id!=='a0');if(!events.some(e=>e.id===row.id))events.push({...row,deleted_at:null})}if(loseResponseOnce){loseResponseOnce=false;return route.abort()}return route.fulfill({status:201,headers:hdr,body:''})}
   if(method==='PATCH'){const id=u.searchParams.get('id')?.slice(3);const row=events.find(e=>e.id===id);assert.ok(row&&row.created_by===USER);if(skipUndoOnce){skipUndoOnce=false;return route.fulfill({status:204,headers:hdr,body:''})}Object.assign(row,route.request().postDataJSON());return route.fulfill({status:204,headers:hdr,body:''})}
   if(delayClosedBundle) await new Promise(resolve=>setTimeout(resolve,1400))
   return answer(events)
  }
  if(tbl==='matches'){if(method==='PATCH'){Object.assign(m,route.request().postDataJSON());return route.fulfill({status:204,headers:hdr,body:''})}return method==='GET'?answer(m):route.fulfill({status:201,headers:hdr,body:''})}
  if(tbl==='scout_sessions'&&method==='GET')return answer(savedSessions)
  if(tbl==='match_players')return answer(players)
  if(tbl==='sessao_registro')return answer([{id:SESSION,user_id:USER,user_name:'Comissão Demo',escopo:ownScope},{id:'other-session',user_id:OTHER,user_name:'Observador Defesa',escopo:'DEF',sync_confirmed_at:observerConfirmed?now:null}])
  if(method!=='GET')return answer([])
  if(tbl==='app_config')return answer({valor:1})
  if(tbl==='categoria')return answer([{nome:'Sub-17'}])
  if(tbl==='athletes')return answer(athletes)
  if(tbl==='calendar_events')return answer([event])
  if(tbl==='teams')return answer({name:'Clube Demo'})
  if(tbl==='aceite_usuario')return answer([{versao:999}])
  return answer([])
 })
 // Only the ASR output is mocked; real browser capture, decode, UI, durable queue and server fixture run.
 await ctx.route('**/assets/voice.worker-*.js',route=>route.fulfill({status:200,contentType:'application/javascript',body:`
 let calls=0;
 self.onmessage=(e)=>{
  if(e.data.kind==='prepare') { self.postMessage({kind:'ready'});return }
  calls++;
  if(calls===3){self.postMessage({kind:'error',text:'recognition unavailable'});return}
  const text=calls===1?'Passe certo, Léo Jardim.':calls===2?'Gol camisa 28.':'Camisa 8, desarme.';
  self.postMessage({kind:'done',text,words:[{text,start:0,end:1}]});
 }
 `}))
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://localhost:32291/app')
 await page.getByRole('button',{name:/Clube Demo/}).click({timeout:15000})
 await page.getByRole('button',{name:/Sub-17/}).click({timeout:15000})
 await page.getByRole('button',{name:/Calendário MD|Agenda/}).click({timeout:15000})
 await page.getByRole('button',{name:'Abrir Jogo ao vivo'}).click({timeout:15000})
 await page.getByLabel('Nome do operador').fill('Comissão Demo')
 await page.getByRole('button',{name:'Iniciar scout',exact:true}).click()
 await page.getByRole('button',{name:'Registro rápido',exact:true}).waitFor({timeout:15000})
 const quick=page.getByRole('region',{name:'Modo de registro rápido'})
 await quick.waitFor()

 const voice=page.getByRole('region',{name:'Registro por voz ao vivo'})
 await voice.waitFor()
 const count=()=>events.filter(e=>e.created_by===USER&&['pass_ok','goal','tackle'].includes(e.kind)&&!e.deleted_at).length
 async function prepare(){
  const activate=voice.getByRole('button',{name:'Ativar voz'})
  if(await activate.isVisible())await activate.click()
  await voice.getByRole('checkbox').check()
  await voice.getByRole('button',{name:'Preparar voz'}).click()
  await voice.getByRole('button',{name:'Gravar lance'}).waitFor({timeout:20000})
 }
 async function record(){
  await voice.getByRole('button',{name:'Gravar lance'}).click()
  await voice.getByRole('button',{name:'Parar e reconhecer'}).waitFor()
  await page.waitForTimeout(650)
  await voice.getByRole('button',{name:'Parar e reconhecer'}).click()
 }
 await prepare()
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844})
  assert.ok(await voice.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'voice overflow '+width)
  const box=await voice.getByRole('button',{name:'Gravar lance'}).boundingBox();assert.ok(box.width>=44&&box.height>=44)
 }
 await page.setViewportSize({width:390,height:844})
 await record()
 await voice.getByText('Passe certo, Léo Jardim.').waitFor()
 assert.equal(await voice.getByLabel('Atleta do lance por voz',{exact:true}).inputValue(),'a1')
 assert.equal(await voice.getByLabel('Ação do lance por voz',{exact:true}).inputValue(),'pass_ok')
 assert.equal(count(),0,'draft must not be an official event')
 assert.equal(await quick.getByRole('button',{name:'Passe certo',exact:true}).isDisabled(),true)
 await page.locator('.live-shell').getByRole('button',{name:'Mudar para o tema claro'}).click()
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
 assert.ok(await voice.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 if(process.env.SCOUT_SCREENSHOT_DIR){await page.waitForTimeout(250);await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'live-voice-review-mobile.png')})}
 await page.locator('.live-shell').getByRole('button',{name:'Mudar para o tema escuro'}).click()
 // Two immediate attempts at confirmation still produce exactly one event.
 await voice.getByRole('button',{name:'Confirmar lance'}).evaluate(b=>{b.click();b.click()})
 await voice.getByText(/Passe certo · Léo Jardim — confirmado no aparelho/).waitFor()
 await page.waitForFunction(()=>document.querySelector('.live-sync-state')?.textContent==='Sem pendências locais',{},{timeout:20000})
 assert.equal(count(),1)
 assert.equal(events.find(e=>e.athlete_id==='a1'&&e.kind==='pass_ok')?.clock_seconds,780)
 // Unknown shirt: action may be offered, but athlete cannot be invented.
 await record();await voice.getByText('Gol camisa 28.').waitFor()
 assert.equal(await voice.getByLabel('Atleta do lance por voz',{exact:true}).inputValue(),'')
 assert.equal(await voice.getByRole('button',{name:'Confirmar lance'}).isDisabled(),true)
 const athleteSelect=voice.getByLabel('Atleta do lance por voz',{exact:true})
 assert.equal(await athleteSelect.locator('option[value="a0"]').count(),0,'locked athlete not offered')
 await athleteSelect.selectOption('a1')
 assert.ok(await voice.getByRole('button',{name:'Confirmar lance'}).isEnabled())
 await page.getByRole('tab',{name:/Ataque/}).click()
 await page.waitForFunction(()=>document.querySelector('.live-voice-review-actions button')?.disabled===true)
 await voice.getByRole('button',{name:'Descartar rascunho'}).click()
 await page.getByRole('tab',{name:/Todos/}).click()
 await page.waitForFunction(()=>[...document.querySelectorAll('.sector-chips button')].some(b=>b.textContent.startsWith('Todos')&&b.getAttribute('aria-selected')==='true'))
 assert.equal(count(),1)
 // Cancel during a real fake-mic recording, then retry and simulate ASR failure.
 await voice.getByRole('button',{name:'Gravar lance'}).click()
 await voice.getByRole('button',{name:'Parar e reconhecer'}).waitFor()
 await voice.getByRole('button',{name:'Cancelar'}).click()
 await voice.getByRole('button',{name:'Gravar lance'}).waitFor()
 assert.equal(count(),1)
 await record()
 await voice.getByRole('alert').waitFor()
 assert.equal(count(),1)
 assert.ok(await quick.getByRole('button',{name:'8 · Léo Jardim'}).isVisible())
 // Restart the voice engine, use complete panel, and record offline.
 await prepare()
 await page.getByRole('button',{name:'Painel completo',exact:true}).click()
 await voice.getByRole('button',{name:'Gravar lance'}).waitFor()
 await page.setViewportSize({width:1280,height:960})
 offline=true;await page.evaluate(()=>window.dispatchEvent(new Event('offline')))
 // Previously prepared local motor remains usable without network.
 await record()
 await voice.getByText('Passe certo, Léo Jardim.').waitFor()
 assert.ok(await voice.getByRole('button',{name:'Confirmar lance'}).isEnabled())
 await voice.getByRole('button',{name:'Confirmar lance'}).click()
 await voice.getByText(/confirmado no aparelho/).waitFor()
 await page.locator('.live-sync-state').getByText(/Sem conexão · 1 na fila/).waitFor({timeout:15000})
 assert.equal(count(),1,'offline must not pretend server accepted')
 loseResponseOnce=true;offline=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await page.waitForFunction(()=>document.querySelector('.live-sync-state')?.textContent==='Sem pendências locais',{},{timeout:20000})
 assert.equal(count(),2)
 await page.getByRole('button',{name:'Registro rápido',exact:true}).click()
 await quick.getByRole('button',{name:'8 · Léo Jardim'}).click()
 assert.equal(await quick.getByRole('button',{name:'Passe certo: Léo Jardim'}).getByText('2',{exact:true}).isVisible(),true)
 assert.deepEqual(errors,[])
 console.log('LIVE VOICE OK: real capture + local ASR fixture, exact roster, explicit confirmation, duplicate touch, unknown athlete, cancel, failure, manual counter, offline and reconnect, 320–1280px, light/dark.')
}finally{await browser.close();rmSync(dist,{recursive:true,force:true})}
