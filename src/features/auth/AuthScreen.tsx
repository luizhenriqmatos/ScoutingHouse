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
          <div className="eyebrow">DESENVOLVIMENTO DE ATLETAS DE BASE</div>
          <h1>Evolução que<br /><em>os pais enxergam.</em></h1>
          <p>Avaliações periódicas, histórico de cada atleta e relatórios prontos para enviar aos responsáveis.</p>
          <ul className="access-points">
            <li><ShieldCheck size={16} /> Dados do clube salvos na nuvem, acessíveis só pela sua comissão</li>
            <li><Users size={16} /> Convide treinadores e analistas com o papel certo</li>
          </ul>
        </div>
        <div className="access-card"><AuthForms sync={sync} onOpenLegal={setLegal} /></div>
      </section>
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  )
}
