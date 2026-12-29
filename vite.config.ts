import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/** Cache only the immutable built shell, never Auth/API responses or external URLs. */
export default defineConfig({
  plugins: [react(), {
    name:'scout-offline-shell',
    apply:'build',
    generateBundle(_,bundle){
      const assets=Object.values(bundle).filter(x=>x.fileName.startsWith('assets/')&&!x.fileName.endsWith('.map')&&!x.fileName.endsWith('.wasm')&&!x.fileName.includes('voice.worker')&&!x.fileName.includes('ort-wasm')).map(x=>'/'+x.fileName)
      const signature=assets.sort().join('\n');let hash=2166136261;for(const char of signature)hash=Math.imul(hash^char.charCodeAt(0),16777619);const version=(hash>>>0).toString(16)+'-'+signature.length
      this.emitFile({type:'asset',fileName:'scout-offline-worker.js',source:`
const CACHE='scout-shell-${version}', ASSETS=${JSON.stringify(assets)}, SHELL='/app';
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const entry=await fetch(SHELL,{cache:'reload',credentials:'same-origin'});
  if(!entry.ok||!entry.headers.get('content-type')?.includes('text/html')||!(await entry.clone().text()).includes('id="root"'))throw Error('app shell unavailable');
  await cache.put(SHELL,entry);
  await cache.addAll(ASSETS);
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('scout-shell-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
  if(e.request.mode==='navigate'&&u.pathname==='/app'&&!u.search){
    e.respondWith((async()=>{
      try{return await fetch(e.request,{signal:AbortSignal.timeout(5000)});}
      catch(err){const cached=await caches.match(SHELL,{cacheName:CACHE});if(cached)return cached;throw err;}
    })());return;
  }
  if(ASSETS.includes(u.pathname)&&!u.search)e.respondWith((async()=>await caches.match(e.request,{cacheName:CACHE})||await fetch(e.request))());
});
`})
    }
  }],
  server: { host: '0.0.0.0', port: 3000 },
})
