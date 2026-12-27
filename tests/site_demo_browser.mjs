import { chromium } from 'playwright-core'
import {readFileSync,existsSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
const dist=resolve('dist')
for(const [width,height] of [[1440,900],[390,844]]){
 const browser=await launch()
 try{
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<500})
  const errors=[]
  const page=await ctx.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.hostname!=='scout.test')return route.abort()
    let p=join(dist,u.pathname);if(!existsSync(p)||statSync(p).isDirectory())p=join(dist,'index.html')
    const ct=p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.woff2')?'font/woff2':p.endsWith('.png')?'image/png':p.endsWith('.svg')?'image/svg+xml':'text/html'
    return route.fulfill({status:200,contentType:ct,body:readFileSync(p)})
  })
  await page.goto('http://scout.test/')
  await page.getByRole('heading',{name:/Saiba como/}).waitFor()
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  if(process.env.SCOUT_SCREENSHOT_DIR)await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'landing-'+width+'.png'),fullPage:true})
  await page.getByRole('link',{name:'Testar demonstração'}).click()
  await page.getByRole('heading',{name:'Do celular à comissão.'}).waitFor()
  const demo=page.locator('#demo')
  assert.ok(await demo.getByRole('button',{name:'Simular envio'}).isDisabled())
  await demo.getByRole('button',{name:'4',exact:true}).click()
  await demo.getByLabel('Minutos realizados').fill('50')
  await demo.getByRole('button',{name:'Simular envio'}).click()
  assert.ok(await demo.getByText('325 UA',{exact:true}).isVisible())
  assert.ok(await demo.getByText('2/3',{exact:true}).isVisible())
  assert.ok(await demo.getByText('1 resposta pendente.',{exact:false}).isVisible())
  assert.ok(await demo.getByRole('row',{name:/Atleta B 4 50 200 Recebido/}).isVisible())
  if(process.env.SCOUT_SCREENSHOT_DIR)await demo.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'demo-'+width+'.png')})
  await demo.getByRole('button',{name:'Reiniciar exemplo'}).click()
  assert.ok(await demo.getByText('450 UA',{exact:true}).isVisible())
  await page.reload()
  await demo.getByRole('heading',{name:'Do celular à comissão.'}).waitFor()
  assert.deepEqual(errors,[])
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await ctx.close()
  console.log('Landing '+width+'px: demo 325 UA, 2/3, reset e rota #demo OK')
 }finally{await browser.close()}
}
