import { StrictMode,Suspense,lazy,useEffect,useState } from 'react'
import { createRoot } from 'react-dom/client'
import { isLegalKind } from './features/legal/legalText'
import { currentRootView } from './features/site/route'
import './styles.css'
import { applyTheme, readTheme } from './lib/theme'

const App=lazy(()=>import('./app/App'))
const PublicLoadForm=lazy(()=>import('./features/load/PublicLoadForm').then(m=>({default:m.PublicLoadForm})))
const PublicReport=lazy(()=>import('./features/reports/PublicReport').then(m=>({default:m.PublicReport})))
const LegalPage=lazy(()=>import('./features/legal/LegalPage').then(m=>({default:m.LegalPage})))
const SalesPage=lazy(()=>import('./features/site/SalesPage').then(m=>({default:m.SalesPage})))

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
createRoot(document.getElementById('root')!).render(<StrictMode><Suspense fallback={<main className="app-shell" role="status">Carregando ScoutHouse...</main>}><RootRouter/></Suspense></StrictMode>)

// No service worker in development. A previous successful, authenticated visit is required to resume.
if(import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext){
  void navigator.serviceWorker.register('/scout-offline-worker.js',{scope:'/'}).catch(()=>{/* UI still reports whether the shell is controlled */})
}
