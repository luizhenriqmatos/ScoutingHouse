import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { PublicReport } from './features/reports/PublicReport'
import { LegalPage, isLegalKind } from './features/legal'
import './styles.css'
import { applyTheme, readTheme } from './lib/theme'

applyTheme(readTheme())

const params = new URLSearchParams(window.location.search)
const reportToken = params.get('r')
const legalPage = params.get('pagina')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isLegalKind(legalPage) ? <LegalPage kind={legalPage} /> : reportToken ? <PublicReport token={reportToken} /> : <App />}
  </StrictMode>,
)
