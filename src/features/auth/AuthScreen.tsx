import { useState } from 'react'
import { ShieldCheck, Users } from 'lucide-react'
import type { useSync } from '../sync/useSync'
import { LegalDialog, type LegalKind } from '../legal'
import { Brand } from '../../shared/ui/Brand'
import { AuthForms } from './AuthForms'
import './auth.css'

type SyncApi = ReturnType<typeof useSync>

/** Primeira tela: entrar, criar conta (com aceite dos Termos) ou recuperar a senha. */
export function AuthScreen({ sync }: { sync: SyncApi }) {
  const [legal, setLegal] = useState<LegalKind | null>(null)
  return (
    <main className="app-shell access-shell">
      <Brand />
      <section className="access-grid">
        <div className="access-copy">
          <div className="eyebrow">SCOUT E ANÁLISE DE DESEMPENHO</div>
          <h1>Seu próximo<br /><em>scout começa aqui.</em></h1>
          <p>Acesse o elenco, o calendário, o scout ao vivo e as análises da sua comissão.</p>
          <ul className="access-points">
            <li><ShieldCheck size={16} /> Dados do clube com acesso por permissão</li>
            <li><Users size={16} /> Trabalhe com os observadores e analistas da comissão</li>
          </ul>
        </div>
        <div className="access-card"><AuthForms sync={sync} onOpenLegal={setLegal} initialMode={new URLSearchParams(window.location.search).has('cadastro') ? 'up' : 'in'} /></div>
      </section>
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  )
}
