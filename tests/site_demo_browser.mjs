import { chromium } from 'playwright-core'
import {readFileSync,existsSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',...(process.env.SCOUT_SERVERLESS_CHROME==='1'?['--single-process','--no-zygote']:[])]})
const dist=resolve('dist')
for(const [width,height] of [[1440,900],[768,900],[390,844],[320,800]]){
 const browser=await launch()
 try{
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<500})
  const errors=[];const external=[];const apiTraffic=[]
  const page=await ctx.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());if(route.request().method()!=='GET'||/\/(rest|auth)\/v1\//.test(u.pathname))apiTraffic.push(u.pathname);if(u.hostname!=='scout.test'){external.push(u.hostname);return route.abort()}
    let p=join(dist,u.pathname);if(!existsSync(p)||statSync(p).isDirectory())p=join(dist,'index.html')
    const ct=p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.woff2')?'font/woff2':p.endsWith('.png')?'image/png':p.endsWith('.webp')?'image/webp':p.endsWith('.svg')?'image/svg+xml':'text/html'
    return route.fulfill({status:200,contentType:ct,body:readFileSync(p)})
  })
  await page.goto('http://scout.test/?utm_source=instagram&utm_medium=paid&utm_campaign=scout')
  await page.getByRole('heading',{name:/O jogo termina. O dado fica./i}).waitFor()
  assert.equal(await page.title(),'ScoutHouse | Scout e desempenho')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.ok(await page.locator('.hero h1').evaluate(e=>[...e.querySelectorAll(':scope>span')].every(x=>x.scrollWidth<=x.clientWidth+1)),'headline dentro da coluna '+width)
  const hero=page.locator('.hero')
  const scout=page.getByRole('region',{name:'Demonstração de scout ao vivo'})
  assert.equal(await scout.getByTestId('scout-score').textContent(),'0×0')
  assert.equal(await scout.getByTestId('scout-passes').textContent(),'6/8')
  assert.equal(await scout.getByTestId('scout-shots').textContent(),'1')
  assert.equal(await scout.getByTestId('scout-target').textContent(),'0')
  const requestsBefore=external.length
  await scout.getByRole('button',{name:'Registrar passe certo'}).click()
  assert.equal(await scout.getByTestId('scout-passes').textContent(),'7/9')
  await scout.getByRole('button',{name:'Registrar finalização no alvo'}).click()
  assert.equal(await scout.getByTestId('scout-target').textContent(),'1')
  await scout.getByRole('button',{name:'Registrar gol',exact:true}).click()
  assert.equal(await scout.getByTestId('scout-score').textContent(),'1×0')
  assert.equal(await scout.getByTestId('scout-shots').textContent(),'3')
  assert.equal(await scout.getByTestId('scout-target').textContent(),'2')
  assert.ok(await scout.getByText(/Sequência concluída/).isVisible())
  assert.equal(external.length,requestsBefore,'demo jamais chama endpoints externos')
  if(process.env.SCOUT_SCREENSHOT_DIR&&[1440,390].includes(width)){await page.waitForTimeout(450);await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'scout-final-'+width+'.png')})}
  await scout.getByRole('button',{name:'Reiniciar jogada'}).click()
  assert.equal(await scout.getByTestId('scout-score').textContent(),'0×0')
  for(const img of await page.locator('.product-figure img').all()){await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());assert.ok(await img.evaluate(el=>el.naturalWidth>0))}
  await page.evaluate(()=>window.scrollTo(0,0))
  if(process.env.SCOUT_SCREENSHOT_DIR){if([1440,390].includes(width))await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'new-landing-'+width+'.png'),fullPage:true});await page.screenshot({path:join(process.env.SCOUT_SCREENSHOT_DIR,'new-hero-'+width+'.png')})}
  await hero.getByRole('link',{name:'Testar scout ao vivo'}).click()
  assert.equal(new URL(page.url()).hash,'#scout-demo')
  await page.getByRole('navigation',{name:'Explore os recursos'}).getByRole('link',{name:/Controle de carga/}).click()

  await page.getByRole('heading',{name:'Do celular à comissão.'}).waitFor()
  const demo=page.locator('#demo')
  assert.ok(await demo.getByRole('button',{name:'Simular envio'}).isDisabled())
  for(const btn of await demo.locator('.demo-scale button').all()){const box=await btn.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,'PSE touch target '+width)}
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
  await page.goto('http://scout.test/?utm_source=instagram#scout-demo')
  await page.getByRole('region',{name:'Demonstração de scout ao vivo'}).waitFor()
  assert.equal(await page.locator('.site-header').getByRole('link',{name:/Criar conta/}).getAttribute('href'),'/app?cadastro=1')
  assert.equal(await page.locator('.site-header').getByRole('link',{name:'Entrar'}).getAttribute('href'),'/app')
  assert.equal(await page.getByRole('link',{name:'Termos de Uso'}).getAttribute('href'),'/?pagina=termos')
  assert.equal(await page.getByRole('link',{name:'Política de Privacidade'}).getAttribute('href'),'/?pagina=privacidade')
  await page.locator('.faq-list summary').filter({hasText:'E se a internet cair durante a partida?'}).click()
  assert.ok(await page.getByText(/O registro ao vivo usa uma fila local de ações/).isVisible())
  assert.deepEqual(errors,[])
  assert.deepEqual(apiTraffic,[],'landing e demos locais não enviam dados a APIs')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))

  await ctx.close()
  console.log('Landing '+width+'px: UTM, scout 3 lances/placar 1×0/2 no alvo, demo PSE 325 UA, reset, imagens reais, FAQ, CTA e rotas OK')
 }finally{await browser.close()}
}
