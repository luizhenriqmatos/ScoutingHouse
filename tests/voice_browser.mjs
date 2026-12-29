import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFileSync,existsSync,createReadStream,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const dist=resolve('dist'),mime={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml'}
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(process.env.VOICE_MODEL_DIR&&u.pathname.startsWith('/__voice-model/')){const name=u.pathname.slice('/__voice-model/'.length);if(!/^[a-zA-Z0-9_./-]+$/.test(name)||name.includes('..'))return res.writeHead(400).end();const model=join(process.env.VOICE_MODEL_DIR,name);if(!existsSync(model))return res.writeHead(404).end();res.writeHead(200,{'content-type':name.endsWith('.json')?'application/json':'application/octet-stream','access-control-allow-origin':'*','content-length':statSync(model).size});createReadStream(model).pipe(res);return}const p=u.pathname.includes('.')?join(dist,u.pathname):join(dist,'index.html');if(!existsSync(p)){res.writeHead(404).end();return}const ext=p.slice(p.lastIndexOf('.'));res.writeHead(200,{'content-type':mime[ext]??'text/html'});res.end(readFileSync(p))})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const url='http://127.0.0.1:'+server.address().port+'/app'
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,permissions:['microphone'],serviceWorkers:'block',acceptDownloads:true})
 const game={id:'voice-game',type:'Jogo',title:'Amistoso de teste',date:'2026-12-29',opponent:'Visitante',location:'',mdTag:'MD'}
 await context.addInitScript(({game})=>{if(!localStorage.getItem('scouthouse_hub_state_v1'))localStorage.setItem('scouthouse_hub_state_v1',JSON.stringify({teamName:'Clube fictício',tombstones:[],categories:{'Sub-17':{athletes:[{id:'a',name:'Atleta teste',number:'7',positions:'MC',age:'17',height:'',weight:'',dominantFoot:'Direita'},{id:'b',name:'Outro atleta',number:'1',positions:'GOL',age:'17',height:'',weight:'',dominantFoot:'Direita'}],events:[game],stats:{},sessions:[],evaluations:[]}}}))},{game})
 // Deterministic worker fixture isolates UI/storage from external model download. Real ASR is a separate test.
 if(!process.env.VOICE_REAL_AUDIO)await context.route('**/assets/voice.worker-*.js',route=>route.fulfill({status:200,contentType:'application/javascript',body:"self.onmessage=()=>{self.postMessage({kind:'status',stage:'model',fileProgress:25,text:'Baixando modelo'});setTimeout(()=>self.postMessage({kind:'status',stage:'inference',text:'Transcrevendo gravação neste dispositivo…'}),750);setTimeout(()=>self.postMessage({kind:'done',text:'passe certo do 7, passe errado do 1.',words:[{text:'passe',start:0,end:.2},{text:'certo',start:.2,end:.4},{text:'do',start:.4,end:.5},{text:'7,',start:.5,end:.6},{text:'passe',start:1,end:1.2},{text:'errado',start:1.2,end:1.4},{text:'do',start:1.4,end:1.6},{text:'1.',start:1.6,end:1.7}]}),2600)}"}))
 else {
  context.on('requestfailed',r=>console.log('request failed',r.url().split('?')[0],r.failure()?.errorText))
  if(process.env.VOICE_MODEL_DIR)await context.route('https://huggingface.co/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/**',async route=>{const prefix='/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/';const name=new URL(route.request().url()).pathname.slice(prefix.length);const file=join(process.env.VOICE_MODEL_DIR,name);if(!existsSync(file))return route.fulfill({status:404});return route.fulfill({status:302,headers:{location:new URL('/__voice-model/'+name,url).href,'access-control-allow-origin':'*'}})})
 }
 const page=await context.newPage();page.on('pageerror',e=>console.log('pageerror',e.message));page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,300))})
 async function openVoice(){await page.goto(url);await page.getByRole('button',{name:/Sub-17/}).click();await page.getByRole('button',{name:/Scout por voz/}).click();await page.getByLabel('Partida do calendário').selectOption('voice-game');await page.getByRole('checkbox').first().check()}
 await openVoice()
 await page.getByRole('note').getByText('Beta — use em paralelo ao scout oficial.').waitFor()
 await page.getByText(/Gravações longas e celulares ainda estão em homologação/).waitFor()
 if(!process.env.VOICE_REAL_AUDIO){
  await page.getByRole('button',{name:'Gravar dentro do Round1'}).click()
  await page.getByRole('button',{name:'Pausar',exact:true}).waitFor({timeout:20000})
  await page.waitForTimeout(3300);await page.getByRole('button',{name:'Pausar',exact:true}).click();await page.getByRole('button',{name:'Retomar',exact:true}).click();await page.waitForTimeout(1000)
  await page.getByRole('button',{name:'Encerrar',exact:true}).click();await page.getByRole('heading',{name:'Gravações desta partida'}).waitFor()
  await page.reload();await page.getByRole('button',{name:/Sub-17/}).click();await page.getByRole('button',{name:/Scout por voz/}).click();await page.getByLabel('Partida do calendário').selectOption('voice-game');await page.getByRole('checkbox').first().check();await page.getByRole('heading',{name:'Gravações desta partida'}).waitFor()
  assert.equal(await page.locator('.voice-file').count(),1)
 }
 const wav=Buffer.alloc(44+32000*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40)
 await page.getByLabel('Importar áudio existente').setInputFiles(process.env.VOICE_REAL_AUDIO||{name:'teste.wav',mimeType:'audio/wav',buffer:wav})
 if(!process.env.VOICE_REAL_AUDIO){await page.getByLabel('Importar áudio existente').setInputFiles({name:'teste-copia.wav',mimeType:'audio/wav',buffer:wav});await page.getByText(/Este áudio já está salvo/).waitFor();assert.equal(await page.locator('.voice-file').count(),2)}
 await page.getByRole('button',{name:'Transcrever e identificar lances'}).click()
 if(process.env.VOICE_REAL_AUDIO){
  await page.getByRole('heading',{name:'Revisão do scout'}).or(page.getByRole('alert')).waitFor({timeout:300000})
  console.log('real audio outcome',await page.locator('.voice-page').innerText())
  assert.equal(await page.getByRole('alert').count(),0,'ASR não terminou com sucesso')
  assert.ok(await page.locator('.voice-row').count()>0,'ASR sem lances candidatos')
 }else{
  await page.getByRole('progressbar',{name:'Percentual do arquivo atual do modelo'}).waitFor()
  await page.getByRole('progressbar',{name:'Processamento sem percentual disponível'}).waitFor()
  await page.getByText(/Tempo decorrido:/).waitFor()
  await page.getByRole('button',{name:'Cancelar sem apagar o áudio'}).click()
  assert.equal(await page.locator('.voice-file').count(),2)
  assert.equal(await page.getByRole('heading',{name:'Revisão do scout'}).count(),0)
  await page.getByRole('button',{name:'Transcrever e identificar lances'}).click()
  await page.getByRole('heading',{name:'Revisão do scout'}).waitFor({timeout:25000})
  const auditDl=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar revisão (todos os lances)'}).click();assert.match((await auditDl).suggestedFilename(),/revisao/)
  const generate=page.getByRole('button',{name:'Gerar relatório dos lances confirmados'})
  assert.equal(await generate.isEnabled(),false)
  await page.getByRole('button',{name:'Confirmar',exact:true}).first().click()
  await page.getByRole('button',{name:'Descartar',exact:true}).first().click()
  await generate.click();await page.locator('.voice-print').waitFor()
  assert.match(await page.locator('.voice-print').innerText(),/Base: 1 ações revisadas/)
  const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar CSV dos lances'}).click();assert.equal((await dl).suggestedFilename(),'round1-scout-voz.csv')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('scouthouse_hub_state_v1')).categories['Sub-17'].sessions.length),0)
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width)}
  await page.goto(url);await page.getByRole('button',{name:/Sub-17/}).click();await page.getByRole('button',{name:/Scout por voz/}).click();await page.getByLabel('Partida do calendário').selectOption('voice-game');await page.getByRole('checkbox').first().check();await page.getByRole('button',{name:/^teste.wav/}).click();await page.getByText('1 confirmados · 0 pendentes · 1 descartados').waitFor()
  await page.getByRole('button',{name:/^round1-.*MB/}).click();await page.getByRole('button',{name:'Transcrever e identificar lances'}).click();await page.getByRole('heading',{name:'Revisão do scout'}).waitFor();await page.getByRole('button',{name:'Confirmar',exact:true}).first().click();await page.getByRole('button',{name:'Descartar',exact:true}).first().click()
  const box=page.getByRole('heading',{name:'Consolidar a partida'}).locator('..')
  await box.getByRole('checkbox').nth(0).check();await box.getByRole('checkbox').nth(1).check();await box.getByRole('checkbox').nth(2).check();await page.getByRole('button',{name:'Gerar relatório consolidado'}).click()
  await page.locator('.voice-print').waitFor();assert.match(await page.locator('.voice-print').innerText(),/Base: 2 ações revisadas/)
  console.log('PASS: captura/pausa/retomada/fim, persistência, importação, revisão, relatório/CSV, reabertura, consolidação, sem alteração de sessões; ASR fixture')
 }
}finally{await browser?.close();server.close()}
