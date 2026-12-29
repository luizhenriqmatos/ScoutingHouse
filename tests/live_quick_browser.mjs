import {chromium} from 'playwright-core'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const dist=mkdtempSync(join(tmpdir(),'scout-live-ui-'))
execFileSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--outDir',dist,'--emptyOutDir'],{env:{...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:54321',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testlocal'},stdio:'ignore'})
const USER='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',TEAM='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',MATCH='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',SESSION='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const date=new Date(),now=date.toISOString(),iso=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
const event={team_id:TEAM,id:'evt',category:'Sub-17',type:'Jogo',title:'Copa de demonstração',date:iso,md_tag:'MD',opponent:'Visitante',location:'CT',time:'15:00',updated_at:now,deleted_at:null}
const roster=[['1','Atleta A','GOL','DEF'],['8','Atleta B','MC','MEI'],['9','Atleta C','ATA','ATA'],['11','Atleta D','PE','ATA'],['2','Atleta E','LD','DEF'],['3','Atleta F','ZAG','DEF'],['4','Atleta G','ZAG','DEF'],['6','Atleta H','LE','DEF'],['5','Atleta I','VOL','MEI'],['10','Atleta J','MEI','MEI'],['7','Atleta K','PD','ATA'],['12','Atleta L','GOL','DEF']]
const athletes=roster.map(([number,name,positions],i)=>({team_id:TEAM,id:'a'+i,category:'Sub-17',name,number,positions,age:'16',height:'',weight:'',dominant_foot:'Direita',updated_at:now,deleted_at:null}))
const players=roster.map(([number,athlete_name,positions,sector],i)=>({match_id:MATCH,team_id:TEAM,athlete_id:'a'+i,athlete_name,number,positions,sector,dominant_foot:'Direita',starter:i!==11,on_field:i!==11,updated_at:now}))
const m={id:MATCH,team_id:TEAM,category:'Sub-17',calendar_event_id:'evt',opponent:'Visitante',match_date:iso,status:'live',phase:'first',period:1,clock_running:false,clock_started_at:null,clock_base_seconds:780,commander_user_id:USER,commander_name:'Comissão Demo',opponent_goals:0,sessions_generated_at:null,updated_at:now}
let ownScope='ALL'
let events=[{id:'other-1',match_id:MATCH,team_id:TEAM,kind:'pass_ok',athlete_id:'a0',period:1,clock_seconds:600,created_by:OTHER,created_by_name:'Observador Defesa',created_at:new Date(date-30000).toISOString(),deleted_at:null}]
const user={id:USER,aud:'authenticated',role:'authenticated',email:'teste@example.invalid',app_metadata:{},user_metadata:{},created_at:now}
const jwt=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:USER,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url')+'.test'
const session={access_token:jwt,refresh_token:'test',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
let offline=false, closeAttempts=0, savedSessions=[], delayClosedBundle=false, loseResponseOnce=false, skipUndoOnce=false, observerConfirmed=true, reportFailOnce=false
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'})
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
 const safety=page.getByRole('region',{name:'Segurança do registro'})
 assert.ok(await safety.getByText('Gravação local antes do envio',{exact:true}).isVisible())
 assert.ok(await safety.getByText('1/1 observadores confirmados',{exact:true}).isVisible())
 assert.ok(await safety.getByText(/Retomada após recarga ainda não preparada/).isVisible())
 assert.ok(await safety.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 for(const button of await safety.getByRole('button').all()){const box=await button.boundingBox();assert.ok(box&&box.height>=44)}

 assert.ok(await quick.getByRole('button',{name:'Passe certo',exact:true}).isDisabled())
 await quick.getByRole('button',{name:/1 · Atleta A/}).click()
 assert.ok(await quick.getByRole('button',{name:'Passe certo: Atleta A'}).isDisabled())
 assert.ok(await quick.getByText(/Setor de Observador Defesa/).isVisible())
 await quick.getByRole('button',{name:'8 · Atleta B'}).click()
 await quick.getByRole('button',{name:'Passe certo: Atleta B'}).click()
 await quick.getByText('Passe certo · Atleta B',{exact:true}).waitFor()
 assert.ok(await quick.getByRole('button',{name:'Passe certo: Atleta B'}).getByText('1',{exact:true}).isVisible())
 await quick.getByRole('button',{name:'Passe errado: Atleta B'}).click()
 await quick.getByText('Passe errado · Atleta B',{exact:true}).waitFor()
 await quick.getByRole('button',{name:'Desfazer último registro mostrado'}).click()
 await quick.getByRole('button',{name:'Passe errado: Atleta B'}).getByText('0',{exact:true}).waitFor()
 assert.ok(await quick.getByRole('button',{name:'Passe certo: Atleta B'}).getByText('1',{exact:true}).isVisible())
 await quick.getByRole('button',{name:'9 · Atleta C'}).click()
 await quick.getByRole('button',{name:'Finalização no gol: Atleta C'}).click()
 await quick.getByRole('button',{name:'Gol: Atleta C',exact:true}).click()
 await quick.getByText('Gol · Atleta C',{exact:true}).waitFor()
 assert.ok(await page.getByLabel(/Placar: Clube Demo 1 a 0/).isVisible())
 await page.waitForFunction(()=>document.querySelector('.live-sync-state')?.textContent==='Sem pendências locais',{},{timeout:15000})
 await page.evaluate(()=>document.querySelector('.live-shell')?.scrollTo(0,0))
 assert.ok(await page.evaluate(()=>document.querySelector('.live-shell').scrollWidth<=document.querySelector('.live-shell').clientWidth))
 const timeline=page.getByRole('region',{name:'Últimos lances'})
 assert.ok(await timeline.getByText('Servidor',{exact:true}).first().isVisible())
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844})
  assert.ok(await quick.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'registro rápido sem overflow '+width)
  for(const action of await quick.locator('.quick-action').all()){
   const box=await action.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,'alvo de ação '+width)
  }
 }
 await page.locator('.live-shell').getByRole('button',{name:'Mudar para o tema claro'}).click()
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
 assert.equal(await page.locator('.live-footer').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)')
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'quick-mobile-light.png')})
 await page.locator('.live-shell').getByRole('button',{name:'Mudar para o tema escuro'}).click()
 
 if(process.env.SCOUT_SCREENSHOT_DIR){await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'quick-mobile.png')});await quick.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'quick-controls.png')})}
 await page.getByRole('button',{name:'Painel completo',exact:true}).click()
 await page.getByRole('region',{name:'Substituições'}).waitFor()
 await page.getByRole('button',{name:'Registro rápido',exact:true}).click()
 await quick.getByRole('button',{name:'8 · Atleta B'}).click()
 offline=true;await page.evaluate(()=>window.dispatchEvent(new Event('offline')))
 await quick.getByRole('button',{name:'Desarme: Atleta B'}).click()
 await page.getByText(/Sem conexão · 1 na fila/).waitFor()
 await page.locator('.mobile-sync-strip.has-pending').getByText(/1 registro\(s\) na fila · ainda não confirmados/).waitFor()
 assert.ok(await page.getByRole('region',{name:'Últimos lances'}).getByText('Na fila',{exact:true}).first().isVisible())
 
 assert.ok(await page.getByRole('button',{name:'Aguarde sincronização'}).isDisabled())
 await page.reload()
 await page.getByRole('button',{name:/Clube Demo/}).click({timeout:15000})
 await page.getByRole('button',{name:/Sub-17/}).click({timeout:15000})
 await page.getByRole('button',{name:/Calendário MD|Agenda/}).click({timeout:15000})
 await page.getByRole('button',{name:'Abrir Jogo ao vivo'}).click({timeout:15000})
 await page.getByLabel('Nome do operador').fill('Comissão Demo')
 await page.getByRole('button',{name:'Iniciar scout',exact:true}).click()
 await page.getByText(/Sem conexão · 1 na fila/).waitFor({timeout:15000})
 await quick.getByRole('button',{name:'8 · Atleta B'}).click()
 await quick.getByRole('button',{name:'Passe certo: Atleta B'}).click()
 await page.getByText(/Sem conexão · 2 na fila/).waitFor()
 offline=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await page.waitForFunction(()=>document.querySelector('.live-sync-state')?.textContent==='Sem pendências locais',{},{timeout:15000})
 // Lost response after the server committed an event: retry must not duplicate it.
 loseResponseOnce=true
 await quick.getByRole('button',{name:'Passe certo: Atleta B'}).click()
 await quick.getByRole('button',{name:'Passe certo: Atleta B'}).getByText('3',{exact:true}).waitFor()
 await page.waitForFunction(()=>document.querySelector('.live-sync-state')?.textContent==='Sem pendências locais',{},{timeout:20000})
 assert.equal(events.filter(e=>e.kind==='pass_ok'&&e.athlete_id==='a1'&&!e.deleted_at).length,3)
 await quick.getByRole('button',{name:'Passe errado: Atleta B'}).click()
 await quick.getByText('Passe errado · Atleta B',{exact:true}).waitFor()
 skipUndoOnce=true
 await quick.getByRole('button',{name:'Desfazer último registro mostrado'}).click()
 await page.getByText('1 registro recusado pelo servidor',{exact:true}).waitFor({timeout:15000})
 await page.getByRole('button',{name:'Tentar de novo'}).click()
 await page.waitForFunction(()=>document.querySelector('.live-sync-state')?.textContent==='Sem pendências locais',{},{timeout:20000})
 assert.equal(events.filter(e=>e.kind==='pass_bad'&&e.athlete_id==='a1'&&!e.deleted_at).length,0)
 await page.getByRole('button',{name:'Resumo',exact:true}).click()
 await page.getByText('Resumo parcial',{exact:true}).waitFor()
 assert.ok(await page.getByRole('button',{name:'Copiar relatório parcial'}).isVisible())
 assert.equal(await page.getByRole('button',{name:'Abrir relatório pós-jogo'}).count(),0)
 assert.equal(await page.locator('.quick-summary-overview > div').filter({hasText:'No gol (inclui gols)'}).locator('strong').textContent(),'2')
 assert.ok(await page.locator('.quick-summary-overview').getByText('No gol (inclui gols)',{exact:true}).isVisible())
 assert.equal(await page.getByRole('row',{name:/Finalizações no gol/}).getByRole('cell').last().textContent(),'2')
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'quick-summary.png')})
 assert.equal(events.filter(e=>e.created_by===OTHER&&!e.deleted_at).length,1)
 assert.ok(events.some(e=>e.kind==='pass_bad'&&e.deleted_at))
 assert.ok(events.some(e=>e.kind==='tackle'&&!e.deleted_at))
 assert.equal(events.filter(e=>e.kind==='pass_ok'&&e.athlete_id==='a1'&&!e.deleted_at).length,3)
 await page.getByRole('button',{name:'Voltar ao jogo'}).click()
 page.on('dialog',d=>d.accept())
 observerConfirmed=false
 await page.getByText('0/1 observadores confirmados',{exact:true}).waitFor({timeout:15000})
 assert.ok(await page.getByRole('button',{name:'Aguarde sincronização'}).isDisabled())
 observerConfirmed=true
 await page.getByRole('button',{name:'Finalizar partida'}).click({timeout:15000})
 await page.getByText('Encerramento não confirmado',{exact:true}).waitFor()
 assert.equal(savedSessions.length,0)
 assert.equal(m.status,'live')
 await page.getByRole('button',{name:'Finalizar partida'}).click()
 await page.getByText('Fechamento e sessões confirmados no servidor.',{exact:false}).waitFor()
 assert.equal(savedSessions.length,11)
 assert.equal(new Set(savedSessions.map(s=>s.id)).size,11)
 const automatic=page.getByRole('dialog',{name:'Relatório pós-jogo'})
 await automatic.getByRole('heading',{name:'Relatório de jogo',exact:true}).waitFor()
 assert.ok(await automatic.getByText('Para conferência da comissão',{exact:true}).isVisible())
 await automatic.getByRole('button',{name:'Fechar relatório pós-jogo'}).click()
 events.push({id:'late-action',match_id:MATCH,team_id:TEAM,kind:'pass_bad',athlete_id:'a0',period:1,clock_seconds:500,created_by:OTHER,created_by_name:'Observador Defesa',created_at:new Date().toISOString(),deleted_at:null,status:'revisao'})
 await page.getByText('Registros aguardando revisão',{exact:true}).waitFor({timeout:15000})
 assert.equal(savedSessions.find(s=>s.athlete_id==='a0').wrong_passes,0)
 delayClosedBundle=true
 await page.reload()
 await page.getByRole('button',{name:/Clube Demo/}).click({timeout:15000})
 await page.getByRole('button',{name:/Sub-17/}).click({timeout:15000})
 await page.getByRole('button',{name:/Calendário MD|Agenda/}).click({timeout:15000})
 await page.getByRole('button',{name:'Abrir Jogo ao vivo'}).click({timeout:15000})
 await page.getByLabel('Nome do operador').fill('Comissão Demo')
 await page.getByRole('button',{name:'Iniciar scout',exact:true}).click()
 await page.getByText('Carregando registros oficiais…',{exact:true}).waitFor({timeout:10000})
 assert.equal(await page.locator('.quick-summary-overview').count(),0)
 await page.getByText('Fechamento e sessões confirmados no servidor.',{exact:false}).waitFor({timeout:15000})
 assert.equal(await page.locator('.quick-summary-overview > div').filter({hasText:'No gol (inclui gols)'}).locator('strong').textContent(),'2')
 assert.ok(await page.getByLabel(/Placar: Clube Demo 1 a 0/).isVisible())
 // Post-match output uses the atomic server snapshot, not the local overlay.
 reportFailOnce=true
 await page.getByRole('button',{name:'Abrir relatório pós-jogo'}).click()
 const report=page.getByRole('dialog',{name:'Relatório pós-jogo'})
 await report.getByText('Relatório não emitido',{exact:true}).waitFor()
 assert.equal(await report.getByRole('button',{name:'Imprimir / salvar PDF'}).count(),0)
 await report.getByRole('button',{name:'Tentar obter relatório'}).click()
 await report.getByRole('heading',{name:'Relatório de jogo',exact:true}).waitFor()
 assert.ok(await report.getByText('Revisão pendente',{exact:true}).isVisible())
 const kpis=report.locator('.postmatch-kpis')
 assert.equal(await kpis.locator('div').filter({hasText:'Passes tentados'}).locator('strong').textContent(),'4')
 assert.equal(await kpis.locator('div').filter({hasText:'Aproveitamento'}).locator('strong').textContent(),'100,0%')
 assert.equal(await kpis.locator('div').filter({hasText:'Finalizações'}).locator('strong').textContent(),'2')
 assert.equal(await report.locator('.postmatch-individual tbody tr').count(),12)
 assert.match(await report.locator('.postmatch-individual tbody tr').last().textContent(),/Atleta/)
 assert.ok(await report.getByText('Não entrou',{exact:true}).isVisible())
 assert.ok(await report.getByText(/Cobertura não aferida/).first().isVisible())
 const downloadPromise=page.waitForEvent('download')
 await report.getByRole('button',{name:'Exportar CSV'}).click()
 const download=await downloadPromise
 const csv=readFileSync(await download.path(),'utf8')
 assert.match(csv,/Atleta L/);assert.match(csv,/Revisão pendente/);assert.match(csv,/Cobertura não aferida/)
 assert.equal(csv.split('\r\n').length,13)
 assert.ok(await page.evaluate(()=>{const d=document.querySelector('.postmatch-overlay');return d.scrollWidth<=d.clientWidth+1}))
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'postmatch-mobile.png')})
 await page.setViewportSize({width:1280,height:960})
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'postmatch-desktop.png')})
 const pdfPath=join(process.env.SCOUT_SCREENSHOT_DIR||dist,'postmatch-demo.pdf')
 const pdf=await page.pdf({path:pdfPath,preferCSSPageSize:true,printBackground:true})
 assert.equal(pdf.subarray(0,4).toString(),'%PDF')
 const media=pdf.toString('latin1').match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);assert.ok(media&&Number(media[1])>Number(media[2]),'relatório deve ser paisagem')
 if(process.env.SCOUT_SCREENSHOT_DIR){const txt=execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8'});for(const token of ['Relatório de jogo','Desempenho individual','Atleta L','Revisão pendente','100,0%'])assert.ok(txt.includes(token),token)}
 await report.getByRole('button',{name:'Fechar relatório pós-jogo'}).click()
 assert.equal(await report.count(),0)
 const otherPdf=await page.pdf({preferCSSPageSize:true});const otherBox=otherPdf.toString('latin1').match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);assert.ok(otherBox&&Number(otherBox[1])<Number(otherBox[2]),'a orientação dos outros relatórios não deve mudar')
 assert.deepEqual(errors,[])
 console.log('LIVE QUICK OK: entrada pelo calendário, titular escolhido, setor bloqueado, ações e placar, desfazer específico, painel completo, fila offline/reabertura/reconexão, resposta perdida, atualização sem efeito rejeitada, confirmação de observador, resumo parcial, snapshot obsoleto recusado, fechamento confirmado, lance tardio em revisão, relatório de snapshot confirmado, falha e retomada, CSV e PDF.')
}finally{await browser.close();rmSync(dist,{recursive:true,force:true})}
