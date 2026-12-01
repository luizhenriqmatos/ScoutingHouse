import { useState } from 'react'
import { LogOut } from 'lucide-react'
import type { useSync } from '../sync/useSync'
import { LegalDialog, LEGAL_VERSION, type LegalKind } from '../legal'
import { Brand } from '../../shared/ui/Brand'
import { LegalCheck } from './AuthForms'
import './auth.css'

type SyncApi = ReturnType<typeof useSync>

/** Aparece depois do login quando a pessoa ainda não aceitou a versão atual dos Termos e da Política. */
export function AcceptGate({ sync, onAccept }: { sync: SyncApi; onAccept: () => Promise<string> }) {
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [legal, setLegal] = useState<LegalKind | null>(null)

  async function submit() {
    if (!checked) { setError('Para continuar, aceite os Termos de Uso e a Política de Privacidade.'); return }
    setBusy(true); setError('')
    const err = await onAccept()
    if (err) setError(err)
    setBusy(false)
  }

  return (
    <main className="app-shell access-shell">
      <Brand><button className="secondary-button" onClick={() => void sync.signOut()} type="button"><LogOut size={15} /> Sair</button></Brand>
      <div className="access-card narrow accept-card">
        <div className="eyebrow">ANTES DE CONTINUAR · VERSÃO {LEGAL_VERSION}</div>
        <h1 className="accept-title">Termos de Uso e Privacidade</h1>
        <p className="report-meta">O ScoutHouse guarda dados de atletas, muitos deles menores de idade. Leia como tratamos esses dados e aceite para usar o app.</p>
        <LegalCheck checked={checked} onChange={(value) => { setChecked(value); if (value) setError('') }} onOpenLegal={setLegal} error={error && !checked ? error : undefined} />
        {error && checked && <div className="notice error" role="alert">{error}</div>}
        <button className="primary-button full-button" onClick={() => void submit()} disabled={busy} type="button">{busy ? 'Registrando…' : 'Aceitar e continuar'}</button>
      </div>
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  )
}
