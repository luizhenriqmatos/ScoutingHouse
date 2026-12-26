import { StrictMode,useEffect,useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { PublicLoadForm } from './features/load/PublicLoadForm'
import { PublicReport } from './features/reports/PublicReport'
import { LegalPage, isLegalKind } from './features/legal'
import { SalesPage } from './features/site/SalesPage'
import { currentRootView } from './features/site/route'
import './styles.css'
import { applyTheme, readTheme } from './lib/theme'

applyTheme(readTheme())

function RootRouter(){
  const [href,setHref]=useState(window.location.href)
  useEffect(()=>{
    const changed=()=>setHref(window.location.href)
    window.addEventListener('hashchange',changed);window.addEventListener('popstate',changed)
    return()=>{window.removeEventListener('hashchange',changed);window.removeEventListener('popstate',changed)}
  },[])
  const url=new URL(href)
  const reportToken=url.searchParams.get('r')
  const legalPage=url.searchParams.get('pagina')
  const pseToken=new URLSearchParams(url.hash.slice(1)).get('pse')
  // Link payload stays in the fragment. Handle navigation between individual links in the same tab.
  return pseToken!==null?<PublicLoadForm key={pseToken} token={pseToken}/>:isLegalKind(legalPage)?<LegalPage kind={legalPage}/>:reportToken?<PublicReport token={reportToken}/>:currentRootView()==='site'?<SalesPage/>:<App/>
}
createRoot(document.getElementById('root')!).render(<StrictMode><RootRouter/></StrictMode>)
