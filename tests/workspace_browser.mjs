import {chromium} from 'playwright-core'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const dist=mkdtempSync(join(tmpdir(),'scout-workspace-ui-'))
execFileSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--outDir',dist,'--emptyOutDir'],{env:{...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:54321',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testlocal'},stdio:'ignore'})
const USER='11111111-1111-4111-8111-111111111111',TEAM='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',MATCH='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const date=new Date(),now=date.toISOString()
const iso=(offset=0)=>{const d=new Date(date);d.setDate(d.getDate()+offset);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const makeEvent=(id,title,type,offset,time)=>({team_id:TEAM,id,category:'Sub-17',type,title,date:iso(offset),md_tag:type==='Jogo'?'MD':'MD-2',opponent:type==='Jogo'?'Visitante':'',location:'CT Demo',hora_presumida:false,inicio_previsto:iso(offset)+'T'+time+':00-03:00',updated_at:now,deleted_at:null})
const calendar=[makeEvent('evt','Amistoso de demonstração','Jogo',0,'14:00'),makeEvent('treino','Treino técnico','Treino',1,'15:00'),makeEvent('past','Jogo anterior','Jogo',-1,'15:00'),makeEvent('next','Próximo amistoso','Jogo',2,'16:00'),makeEvent('old','Partida anterior sem scout','Jogo',-2,'16:00')]
const roster=[['1','Atleta A','GOL'],['8','João Teste','MC'],['9','Atleta C','ATA'],['11','Atleta D','PE'],['2','Atleta E','LD'],['3','Atleta F','ZAG'],['4','Atleta G','ZAG'],['6','Atleta H','LE'],['5','Atleta I','VOL'],['10','Atleta J','MEI'],['7','Atleta K','PD'],['12','Atleta L','']]
const athletes=roster.map(([number,name,positions],i)=>({team_id:TEAM,id:'a'+i,category:'Sub-17',name,number,positions,age:'16',height:'',weight:'',dominant_foot:'Direita',updated_at:now,deleted_at:null}))
const sessions=roster.slice(0,11).map(([number,athlete_name],i)=>({team_id:TEAM,id:'s'+i,category:'Sub-17',mode:'game',athlete_id:'a'+i,athlete_name,dominant_foot_snapshot:'Direita',calendar_date:iso(-1),periodization_tag:'MD',event_title:'Jogo anterior',event_id:'past',event_type:'Jogo',match_id:MATCH,minutes_played:90,accurate_passes:i+5,wrong_passes:1,goals:0,created_at:now,updated_at:now,deleted_at:null}))
const user={id:USER,aud:'authenticated',role:'authenticated',email:'teste@example.invalid',app_metadata:{},user_metadata:{},created_at:now}
const jwt=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:USER,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url')+'.test'
const session={access_token:jwt,refresh_token:'test',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,colorScheme:'dark',serviceWorkers:'block'})
 await ctx.addInitScript(({session,user})=>{localStorage.setItem('sb-127-auth-token',JSON.stringify(session));localStorage.setItem('scouthouse_legal_'+user.id,'999')},{session,user})
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url()),path=u.pathname,method=route.request().method()
  if(u.hostname==='localhost'){
   const p=path.startsWith('/assets/')||path.startsWith('/fonts/')||path==='/scout-offline-worker.js'?dist+path:join(dist,'index.html')
   if(!existsSync(p))return route.fulfill({status:404,body:'missing'})
   return route.fulfill({status:200,contentType:p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.woff2')?'font/woff2':'text/html',body:readFileSync(p)})
  }
  if(u.hostname!=='127.0.0.1'||u.port!=='54321')return route.abort()
  const hdr={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'content-range','content-type':'application/json'}
  if(method==='OPTIONS')return route.fulfill({status:204,headers:hdr})
  const answer=(body,status=200)=>route.fulfill({status,headers:{...hdr,...(Array.isArray(body)?{'content-range':body.length?'0-'+(body.length-1)+'/'+body.length:'*/0'}:{})},body:JSON.stringify(body)})
  if(path==='/auth/v1/user')return answer(user)
  if(path.startsWith('/rest/v1/rpc/')){
   const rpc=path.split('/').pop()
   if(rpc==='my_clubs')return answer([{team_id:TEAM,name:'Clube Demo',role:'admin',athletes:12,sessions:11,evaluations:0,categorias:null}])
   if(rpc==='can_create_club')return answer(true)
   if(rpc==='server_now')return answer(new Date().toISOString())
   return answer(null)
  }
  const tbl=path.split('/').pop()
  if(method!=='GET')return answer([])
  if(tbl==='app_config')return answer({valor:1})
  if(tbl==='categoria')return answer([{nome:'Sub-17'},{nome:'Profissional'}])
  if(tbl==='athletes')return answer(athletes)
  if(tbl==='calendar_events')return answer(calendar)
  if(tbl==='scout_sessions')return answer(sessions)
  if(tbl==='teams')return answer({name:'Clube Demo'})
  if(tbl==='aceite_usuario')return answer([{versao:999}])
  return answer([])
 })
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://localhost:32291/app')
 assert.equal(await page.title(),'Round1 | Scout e desempenho')
 await page.getByRole('button',{name:/Clube Demo/}).click({timeout:15000})
 await page.getByRole('button',{name:/Sub-17/}).waitFor()
 const picker=page.locator('.category-picker-2027')
 assert.equal(await picker.locator('.picker-metrics dd').nth(1).textContent(),'12')
 assert.ok(await picker.getByRole('button',{name:/Profissional/}).isVisible())
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'picker-mobile.png')})
 await page.getByRole('button',{name:/Sub-17/}).click()
 const overview=page.getByRole('region',{name:'Centro de operações da categoria'})
 await overview.getByRole('heading',{name:'Hoje na categoria'}).waitFor()
 assert.ok(await overview.getByRole('heading',{name:'Amistoso de demonstração'}).isVisible())
 assert.ok(await overview.locator('.focus-facts').getByText('14:00',{exact:true}).isVisible())
 assert.ok(await overview.getByRole('heading',{name:'Jogo anterior'}).isVisible())
 assert.equal(await overview.locator('.last-value b').textContent(),'11')
 assert.equal(await overview.locator('.week-day').count(),7)
 const fixtures=overview.getByRole('region',{name:'Outras partidas do calendário'})
 assert.ok(await fixtures.getByRole('button',{name:/Próximo amistoso/}).isVisible())
 assert.ok(await fixtures.getByRole('button',{name:/Partida anterior sem scout/}).isVisible())
 await fixtures.getByRole('button',{name:'Próximas',exact:true}).click()
 assert.equal(await fixtures.getByRole('button',{name:/Partida anterior sem scout/}).count(),0)
 await fixtures.getByRole('button',{name:'Todas',exact:true}).click()
 const matchup=overview.getByLabel('Confronto programado')
 assert.ok(await matchup.getByText('Clube Demo',{exact:true}).isVisible())
 assert.ok(await matchup.getByText('Visitante',{exact:true}).isVisible())
 
 assert.equal(await overview.getByRole('button',{name:/1 sem posição definida/}).count(),1)
 const nav=page.getByRole('navigation',{name:'Navegação do hub'})
 assert.equal(await nav.getByRole('button').count(),5)
 assert.equal(await nav.getByRole('button',{name:'Visão geral'}).getAttribute('aria-current'),'page')
 const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:900})
  assert.ok(await noOverflow(),'overflow em '+width)
  const syncBox=await page.locator('.workspace-utilities .sync-pill').boundingBox(),themeBox=await page.locator('.workspace-utilities .theme-toggle').boundingBox();assert.ok(syncBox&&themeBox&&syncBox.x+syncBox.width<=themeBox.x+1,'sincronização e tema não se sobrepõem em '+width)
  for(const button of await overview.locator('.week-day').all()){const box=await button.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,'alvo do microciclo em '+width)}
  for(const button of await nav.getByRole('button').all()){const box=await button.boundingBox();assert.ok(box&&box.height>=44&&box.width>=44,'alvo de toque em '+width)}
  if(process.env.SCOUT_SCREENSHOT_DIR&&[390,1280].includes(width))await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'overview-'+width+'.png'),fullPage:width===1280})
 }
 await page.getByRole('button',{name:'Mudar para o tema claro'}).click()
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
 await page.waitForTimeout(300)
 // The current date is accented; test an ordinary day regardless of weekday.
 const themeStyle=await page.locator('.week-day:not([aria-current=date])').first().evaluate(e=>({bg:getComputedStyle(e).backgroundColor,fg:getComputedStyle(e).color}));assert.equal(themeStyle.bg,'rgb(250, 250, 250)');assert.equal(themeStyle.fg,'rgb(23, 23, 23)')
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'overview-light.png'),fullPage:true})
 await page.getByRole('button',{name:'Mudar para o tema escuro'}).click()
 await page.waitForTimeout(300)
 await page.setViewportSize({width:390,height:844})
 await overview.getByRole('button',{name:'Abrir jogo ao vivo',exact:true}).click()
 await page.getByLabel('Nome do operador').waitFor()
 // Merely opening the shortcut must still request the existing operator, not create a match.
 await page.getByRole('button',{name:'Cancelar',exact:true}).click()
 await overview.locator('.week-day[aria-current=date]').click()
 await page.getByRole('heading',{name:'Agenda da categoria'}).waitFor()
 assert.ok(await page.getByRole('button',{name:'Semana',exact:true}).getAttribute('aria-pressed')==='true')
 assert.ok(await page.getByRole('button',{name:'Abrir Jogo ao vivo'}).isVisible())
 await nav.getByRole('button',{name:'Visão geral'}).click()
 await overview.getByRole('button',{name:'Ver desempenho'}).click()
 await page.locator('.event-bar').getByText('Jogo anterior',{exact:true}).waitFor()
 await page.getByText('Jogo ao vivo · protegido',{exact:true}).first().waitFor()
 assert.equal(await page.getByRole('button',{name:/Editar sessão/}).count(),0)
 assert.equal(await page.getByRole('button',{name:/Excluir sessão/}).count(),0)
 assert.equal(await nav.getByRole('button',{name:'Calendário MD'}).getAttribute('aria-current'),'page')
 await nav.getByRole('button',{name:'Elenco'}).click()
 await page.getByRole('heading',{name:'Elenco da categoria'}).waitFor()
 await page.getByLabel('Buscar atleta').fill('Joao 8')
 assert.equal(await page.locator('.athlete-card').count(),1)
 assert.ok(await page.locator('.athlete-card').getByText('João Teste').isVisible())
 await page.getByLabel('Buscar atleta').fill('não existe')
 await page.getByText('Nenhum atleta encontrado',{exact:true}).waitFor()
 await page.getByRole('button',{name:'Limpar busca'}).click()
 assert.equal(await page.locator('.athlete-card').count(),12)
 if(process.env.SCOUT_SCREENSHOT_DIR){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'roster-mobile.png')})}
 await nav.getByRole('button',{name:'Visão geral'}).click()
 // Category switching resets all event context and exposes an honest empty state.
 await page.getByLabel('Trocar categoria').selectOption('Profissional')
 await page.getByRole('heading',{name:'Nenhum compromisso futuro'}).waitFor()
 assert.equal(await page.getByRole('button',{name:'Abrir jogo ao vivo',exact:true}).count(),0)
 assert.ok(await overview.getByRole('button',{name:'Organizar a agenda'}).isVisible())
 await page.getByLabel('Trocar categoria').selectOption('Sub-17')
 await overview.getByRole('heading',{name:'Amistoso de demonstração'}).waitFor()
 assert.deepEqual(errors,[])
 console.log('WORKSPACE 2027 OK: categorias permitidas, overview real, próxima atividade, histórico, semana mobile, 320/390/768/1280 sem overflow, 5 targets, tema, operador, agenda, desempenho, busca e categoria vazia.')
}finally{await browser.close();rmSync(dist,{recursive:true,force:true})}
