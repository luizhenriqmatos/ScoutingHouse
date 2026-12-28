import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {createServer as httpServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
const launch={executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]}
const dev=await createServer({configFile:false,server:{host:'127.0.0.1',port:0},appType:'spa'})
await dev.listen()
const origin='http://127.0.0.1:'+dev.httpServer.address().port
let browser
try{
 browser=await chromium.launch(launch)
 const ctx=await browser.newContext({serviceWorkers:'block'})
 const a=await ctx.newPage(),b=await ctx.newPage()
 for(const p of [a,b]){await p.goto(origin);await p.evaluate(async()=>{const mod=await import('/src/lib/durableMatchQueue.ts');window.createScoutOutbox=mod.createDurableMatchQueue;window.queue=mod.createDurableMatchQueue('fixture-same-user-match');await window.queue.refresh()})}
 await Promise.all([a.evaluate(async()=>{for(let i=0;i<25;i++)await window.queue.enqueue([{op:'event',row:{id:'a'+i}}])}),b.evaluate(async()=>{for(let i=0;i<25;i++)await window.queue.enqueue([{op:'event',row:{id:'b'+i}}])})])
 assert.equal(await a.evaluate(async()=>{await window.queue.refresh();return window.queue.current().pending.length}),50)
 console.log('✓ IndexedDB: concorrência de duas abas preserva os 50 lances')
 // Reproduces the reported loss with different op types so the second entry is a different batch.
 await a.evaluate(async()=>{window.queue=window.createScoutOutbox('race');await window.queue.enqueue([{op:'undo',id:'event-A',deletedAt:'2026-12-28T12:00:00Z'},{op:'event',row:{id:'event-B',kind:'pass_ok'}}]);window.attempts=[];window.flushing=window.queue.flush(async batch=>{const id=batch[0].row?.id??batch[0].id;window.attempts.push(id);if(id==='event-A'){await new Promise(r=>window.release=r);return null}return {status:0,message:'offline'}})})
 await a.waitForFunction(()=>!!window.release)
 const second=await b.evaluate(async()=>{window.queue=window.createScoutOutbox('race');return window.queue.flush(async()=>{throw Error('second tab must not send concurrently')})})
 assert.equal(second.sent,0)
 await a.evaluate(()=>window.release());await a.evaluate(()=>window.flushing)
 const remains=await b.evaluate(async()=>{await window.queue.refresh();return window.queue.current().pending.map(e=>e.item.row?.id??e.item.id)})
 assert.deepEqual(remains,['event-B'])
 console.log('✓ perda reproduzida originalmente: o passe sem confirmação AGORA permanece')
 // A page closes while offline; new instance reads the exact persisted event and snapshot.
 await b.evaluate(async()=>window.queue.saveSnapshot({match:'fixture',minutes:13}))
 await b.close()
 const c=await ctx.newPage();await c.goto(origin)
 await c.evaluate(async()=>{const m=await import('/src/lib/durableMatchQueue.ts');window.queue=m.createDurableMatchQueue('race');await window.queue.refresh()})
 assert.equal(await c.evaluate(()=>window.queue.current().snapshot.minutes),13)
 assert.equal(await c.evaluate(()=>window.queue.current().pending[0].item.row.id),'event-B')
 const result=await c.evaluate(async()=>window.queue.flush(async()=>null));assert.equal(result.sent,1)
 assert.equal(await c.evaluate(()=>window.queue.current().pending.length),0)
 await c.evaluate(async()=>{await window.queue.seal();let err='';try{await window.queue.enqueue([{op:'event',row:{id:'new'}}])}catch(e){err=e.message}if(!err)throw Error('sealed write admitted');await window.queue.unseal();await window.queue.enqueue([{op:'event',row:{id:'rejected'}}]);await window.queue.flush(async()=>({status:403,message:'sem acesso'}))})
 assert.equal(await c.evaluate(()=>window.queue.current().rejected.length),1)
 assert.equal(await c.evaluate(()=>window.queue.current().pending.length),0)
 console.log('✓ retomada após fechar aba, confirmação, bloqueio e recusa persistida')
 const corruption=await c.evaluate(async()=>{localStorage.setItem('actionlog_match_queue_v1','[{"op":"event",');let failed=false;try{await window.queue.enqueue([{op:'event',row:{id:'should-fail'}}])}catch{failed=true}return {failed,raw:localStorage.getItem('actionlog_match_queue_v1')}})
 assert.equal(corruption.failed,true);assert.equal(corruption.raw,'[{"op":"event",')
 await c.evaluate(()=>localStorage.removeItem('actionlog_match_queue_v1'))
 console.log('✓ legado corrompido bloqueia novas gravações e preserva bytes originais')
 const corruptNew=await c.evaluate(async()=>{
   const mod=await import('/src/lib/durableMatchQueue.ts')
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('scouthouse-match-outbox-v2',1);r.onsuccess=()=>resolve(r.result);r.onerror=reject})
   await new Promise((resolve,reject)=>{const tx=db.transaction('outboxes','readwrite');tx.objectStore('outboxes').put({version:1,pending:'invalid',preserve:'fixture'},'corrupt-new');tx.oncomplete=resolve;tx.onerror=reject})
   const broken=mod.createDurableMatchQueue('corrupt-new'),separate=mod.createDurableMatchQueue('different-account')
   await separate.refresh()
   let failed=false
   try{await broken.enqueue([{op:'event',row:{id:'should-not-overwrite'}}])}catch{failed=true}
   const stored=await new Promise((resolve,reject)=>{const request=db.transaction('outboxes').objectStore('outboxes').get('corrupt-new');request.onsuccess=()=>resolve(request.result);request.onerror=reject})
   db.close()
   return {failed,preserved:stored.preserve,separate:separate.current().pending.length}
 })
 assert.deepEqual(corruptNew,{failed:true,preserved:'fixture',separate:0})
 console.log('✓ IndexedDB inválido bloqueia escrita, preserva conteúdo e isola outro escopo')
 await ctx.close();await browser.close();browser=await chromium.launch(launch)
 // Use a real local HTTP server, not intercepted browser requests, to validate the service worker.
 const dist=resolve('dist')
 const server=httpServer((req,res)=>{
   const path=new URL(req.url,'http://localhost').pathname
   const file=path==='/app'||path==='/'?resolve(dist,'index.html'):resolve(dist,'.'+path)
   if(!file.startsWith(dist+'/')||!existsSync(file)){res.writeHead(404);res.end();return}
   const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.woff2')?'font/woff2':file.endsWith('.html')?'text/html':'application/octet-stream'
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(readFileSync(file))
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
   const shell=await browser.newContext()
   const p=await shell.newPage();await p.goto('http://127.0.0.1:'+server.address().port+'/app')
   await p.waitForFunction(()=>!!navigator.serviceWorker?.controller,{},{timeout:20000})
   await shell.setOffline(true);await p.reload({waitUntil:'domcontentloaded'})
   await p.getByText('SCOUTHOUSE',{exact:true}).first().waitFor({timeout:15000})
   assert.ok(await p.evaluate(()=>navigator.onLine===false))
   console.log('✓ shell PWA reabre sem rede real no navegador, recursos locais')
   await shell.close()
 }finally{await new Promise(r=>server.close(r))}
}finally{await browser?.close();await dev.close()}
