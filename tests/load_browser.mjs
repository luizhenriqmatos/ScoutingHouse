import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import { mkdtempSync,rmSync } from 'node:fs'
import { readFileSync,existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const dist=mkdtempSync(join(tmpdir(),'scout-load-ui-'))
execFileSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--outDir',dist,'--emptyOutDir'],{env:{...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:54321',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testlocal'},stdio:'ignore'})
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
const USER='11111111-1111-4111-8111-111111111111',TEAM='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', S='11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', A='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', B='bbbbbbbb-1111-4111-8111-aaaaaaaaaaaa',TOKEN='a'.repeat(64)
const date=new Date(), now=date.toISOString(),iso=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,event={team_id:TEAM,id:'evt',category:'Sub-17',type:'Treino',title:'Treino teste',date:iso,md_tag:'MD-3',opponent:'',location:'CT',time:'15:00',updated_at:now,deleted_at:null}
const athletes=['A','B'].map((v,i)=>({team_id:TEAM,id:'a'+i,category:'Sub-17',name:'Atleta '+v,number:String(i+1),positions:'',age:'16',height:'',weight:'',dominant_foot:'Direita',updated_at:now,deleted_at:null}))
let sessions=[],entries=[],used=false
const user={id:USER,aud:'authenticated',role:'authenticated',email:'teste@example.invalid',app_metadata:{},user_metadata:{},created_at:now}
const jwt= Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:USER,exp: Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url')+'.test'
const session={access_token:jwt,refresh_token:'test',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user}
async function setup(ctx,staff){
 if(staff)await ctx.addInitScript(({session,user})=>{localStorage.setItem('sb-127-auth-token',JSON.stringify(session));localStorage.setItem('scouthouse_legal_'+user.id,'999')},{session,user})
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url()),path=u.pathname,method=route.request().method()
  if(u.hostname==='scout.test'){
    const p=path.startsWith('/assets/')||path.startsWith('/fonts/')?dist+path:join(dist,'index.html')
    if(!existsSync(p))return route.fulfill({status:404,body:'missing'})
    const ct=p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.woff2')?'font/woff2':'text/html'
    return route.fulfill({status:200,contentType:ct,body:readFileSync(p)})
  }
  if(u.hostname!=='127.0.0.1'||u.port!=='54321')return route.abort()
  const hdr={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'content-range','content-type':'application/json'}
  if(method==='OPTIONS')return route.fulfill({status:204,headers:hdr})
  const answer=(body,status=200)=>route.fulfill({status,headers:{...hdr,...(Array.isArray(body)?{'content-range':body.length?'0-'+(body.length-1)+'/'+body.length:'*/0'}:{})},body:JSON.stringify(body)})
  if(path==='/auth/v1/user')return answer(user)
  if(path.startsWith('/rest/v1/rpc/')){
   const rpc=path.split('/').pop(),payload=route.request().postDataJSON()??{}
   switch(rpc){
    case 'my_clubs':return answer([{team_id:TEAM,name:'Clube Teste',role:'admin',athletes:2,sessions:0,evaluations:0,categorias:null}])
    case 'can_create_club':return answer(true)
    case 'open_training_load':assert.equal(payload.p_event,'evt');assert.deepEqual(payload.p_athletes,['a0','a1']);sessions=[{id:S,event_id:'evt',event_date:iso,event_title:'Treino teste',event_type:'Treino',md_tag:'MD-3',closed_at:null}];entries=athletes.map((x,i)=>({id:i===0?A:B,session_id:S,athlete_id:x.id,athlete_name:x.name,status:'pending',pse:null,minutes:null,load_ua:null,responded_at:null,updated_at:now}));return answer(S)
    case 'issue_training_load_link':assert.equal(payload.p_entry,A);used=false;return answer(TOKEN)
    case 'read_training_load_form':return answer(payload.p_token===TOKEN&&!used?{athlete_name:'Atleta A',category:'Sub-17',event_date:iso,event_title:'Treino teste',md_tag:'MD-3'}:null)
    case 'submit_training_load_form':assert.equal(payload.p_token,TOKEN);assert.equal(payload.p_pse,7);assert.equal(payload.p_minutes,90);used=true;Object.assign(entries[0],{status:'received',pse:7,minutes:90,load_ua:630,responded_at:now});return answer(true)
    case 'correct_training_load':assert.equal(payload.p_entry,B);assert.equal(payload.p_status,'absent');Object.assign(entries[1],{status:'absent'});return answer(null)
    case 'close_training_load':sessions[0].closed_at=now;return answer(null)
    default:return answer(null)
   }
  }
  const tbl=path.split('/').pop()
  if(method!=='GET')return answer([])
  if(tbl==='training_load_sessions')return answer(sessions)
  if(tbl==='training_load_entries')return answer(entries)
  if(tbl==='app_config')return answer({valor:1})
  if(tbl==='categoria')return answer([{nome:'Sub-17'}])
  if(tbl==='athletes')return answer(athletes)
  if(tbl==='calendar_events')return answer([event])
  if(tbl==='teams')return answer({name:'Clube Teste'})
  if(tbl==='aceite_usuario')return answer([{versao:999}])
  return answer([])
 })
}
try{
 const staff=await browser.newContext({viewport:{width:1280,height:900}});await setup(staff,true)
 const page=await staff.newPage();page.on('pageerror',e=>console.error('PAGEERROR',e.message))
 await page.goto('http://scout.test/app')
 await page.getByRole('button',{name:/Clube Teste/}).click({timeout:15000})
 await page.getByRole('button',{name:/Sub-17/}).click({timeout:15000})
 await page.getByRole('button',{name:/Calendário MD|Agenda/}).click({timeout:15000})
 await page.getByRole('button',{name:'Controle de carga (PSE)',exact:true}).click({timeout:15000})
 await page.getByRole('button',{name:/Abrir coleta \(2\)/}).click({timeout:15000})
 await page.getByRole('button',{name:'Gerar link'}).first().click({timeout:15000})
 const link=await page.getByLabel('Link individual do atleta').inputValue();assert.equal(link,'http://scout.test/app#pse='+TOKEN)
 await page.getByRole('button',{name:'Fechar',exact:true}).click()
 const guest=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});await setup(guest,false)
 const mobile=await guest.newPage();await mobile.goto(link)
 await mobile.getByRole('heading',{name:'Como foi sua sessão?'}).waitFor()
 assert.ok(await mobile.getByRole('button',{name:'Enviar resposta'}).isDisabled())
 await mobile.getByRole('button',{name:'7',exact:true}).click()
 await mobile.getByLabel('Minutos efetivamente realizados').fill('90')
 await mobile.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Enviar resposta')?.disabled)
 await mobile.waitForTimeout(180)
 if(process.env.SCOUT_SCREENSHOT_DIR)await mobile.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'scouthouse-mobile.png'),fullPage:true})
 await mobile.getByRole('button',{name:'Enviar resposta'}).click()
 await mobile.getByRole('heading',{name:'Resposta enviada!'}).waitFor()
 await mobile.goto(link);await mobile.reload();await mobile.getByRole('heading',{name:'Link indisponível'}).waitFor()
 await page.getByRole('button',{name:'Atualizar respostas'}).click()
 await page.getByText('630 UA',{exact:true}).first().waitFor()
 assert.ok(await page.getByText('50%',{exact:true}).isVisible())
 await page.getByRole('button',{name:'Pendentes 1'}).click()
 assert.ok(await page.getByRole('row',{name:/Atleta B/}).isVisible())
 assert.ok(!(await page.getByRole('row',{name:/Atleta A/}).isVisible()))
 await page.getByRole('button',{name:'Recebidos 1'}).click()
 assert.ok(await page.getByRole('row',{name:/Atleta A/}).isVisible())
 assert.ok(!(await page.getByRole('row',{name:/Atleta B/}).isVisible()))
 await page.getByRole('button',{name:'Todos 2'}).click()
 await page.evaluate(()=>scrollTo(0,0))
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'scouthouse-pending.png'),fullPage:true})
 await page.setViewportSize({width:390,height:844})
 await page.evaluate(()=>scrollTo(0,0))
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'scouthouse-staff-mobile.png'),fullPage:true})
 await page.setViewportSize({width:1280,height:900})
 await page.getByRole('button',{name:'Corrigir',exact:true}).nth(1).click()
 await page.getByLabel('Situação').selectOption('absent')
 await page.getByLabel('Motivo obrigatório').fill('Ausência informada')
 await page.getByRole('button',{name:'Registrar correção'}).click()
 await page.getByText('100%',{exact:true}).waitFor()
 if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'scouthouse-staff.png'),fullPage:true})
 const downloadPromise=page.waitForEvent('download')
 await page.getByRole('button',{name:'Exportar semana CSV'}).click()
 const d=await downloadPromise;assert.match(d.suggestedFilename(),/\.csv$/)
 page.on('dialog',d=>d.accept())
 await page.getByRole('button',{name:'Encerrar coleta'}).click()
 await page.getByText('Coleta encerrada.',{exact:true}).waitFor()
 console.log('UI OK: login simulado, categoria, carga, abertura, link, resposta mobile, reaproveitamento bloqueado, 630 UA/50%, ausência 100%, CSV, fechamento')
} finally {await browser.close();rmSync(dist,{recursive:true,force:true})}
