import { FormEvent, useState } from 'react'
import { Check, ChevronRight, KeyRound, LogOut } from 'lucide-react'
import type { useSync } from '../sync/useSync'
import { NewPasswordPanel, ROLE_LABEL } from '../sync/SyncPanel'
import { Brand } from '../../shared/ui/Brand'
import { CATEGORIES, DEFAULT_CATEGORIES, type CategoryId } from '../../types'

type SyncApi = ReturnType<typeof useSync>

/** Depois do login: o clube (nome e categorias) e o acesso a ele. O nome de quem observa é pedido ao iniciar o scout. */
export function ProfileScreen({ sync }: { sync: SyncApi }) {
  const [clubName, setClubName] = useState('')
  const [picked, setPicked] = useState<CategoryId[]>(DEFAULT_CATEGORIES)
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(sync.inviteError ? { tone: 'error', text: `Convite: ${sync.inviteError}` } : null)
  const [busy, setBusy] = useState(false)

  if (sync.recovery) {
    return <main className="app-shell access-shell"><Brand /><div className="access-card narrow"><NewPasswordPanel sync={sync} onDone={() => sync.dismissRecovery()} /></div></main>
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setMessage(null)
    const err = await sync.newClub(clubName, picked)
    setBusy(false)
    if (err) setMessage({ tone: 'error', text: err })
  }

  async function join(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setMessage(null)
    const err = await sync.joinWithCode(code)
    setBusy(false)
    if (err) setMessage({ tone: 'error', text: err })
  }

  const toggle = (category: CategoryId) => setPicked((now) => (now.includes(category) ? now.filter((c) => c !== category) : CATEGORIES.filter((c) => now.includes(c) || c === category)))
  const firstName = (sync.profileName || sync.session?.user.email || '').split(/[\s@]/).filter((part) => part && !part.endsWith('.'))[0] ?? ''
  const hasClub = sync.clubs.length > 0
  const needsClub = sync.clubsLoaded && !hasClub && sync.canCreate

  return (
    <main className="app-shell profile-shell">
      <Brand><button className="secondary-button" onClick={() => void sync.signOut()} type="button"><LogOut size={15} /> Sair</button></Brand>
      <section className="picker-hero">
        <div className="eyebrow">PERFIL · {sync.session?.user.email}</div>
        {needsClub
          ? <h1>Olá{firstName ? `, ${firstName}` : ''}.<br /><em>Qual é o nome do seu clube?</em></h1>
          : <h1>Olá{firstName ? `, ${firstName}` : ''}.<br /><em>Abra o seu clube.</em></h1>}
      </section>

      {message && <div className={`notice ${message.tone === 'error' ? 'error' : 'info'}`}>{message.text}</div>}

      {needsClub && (
        <form className="club-setup" onSubmit={create}>
          <label htmlFor="club-name">Nome do clube ou escolinha</label>
          <input id="club-name" autoFocus required value={clubName} onChange={(e) => setClubName(e.target.value)} placeholder="Ex.: Galícia E.C." maxLength={80} />
          <fieldset className="category-chips">
            <legend>Categorias do clube <small>você pode adicionar outras depois</small></legend>
            <div className="chip-row">
              {CATEGORIES.map((category) => {
                const on = picked.includes(category)
                return <button key={category} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(category)}>{on && <Check size={13} />} {category}</button>
              })}
            </div>
          </fieldset>
          <button className="primary-button" disabled={busy || !clubName.trim() || picked.length === 0} type="submit">{busy ? 'Criando…' : 'Criar clube'}</button>
        </form>
      )}

      <section className="club-grid" aria-label="Meus clubes">
        {!sync.clubsLoaded && sync.clubs.length === 0 && <div className="club-card skeleton">Carregando clubes…</div>}
        {sync.clubs.map((club) => (
          <button className="club-card" key={club.id} onClick={() => sync.enterClub(club.id)} type="button">
            <span className="club-badge">{(club.name || 'C').slice(0, 1).toUpperCase()}</span>
            <span className="club-copy"><strong>{club.name || 'Clube sem nome'}</strong><small>{ROLE_LABEL[club.role]} · {club.athletes} atleta{club.athletes === 1 ? '' : 's'} · {club.evaluations} avaliaç{club.evaluations === 1 ? 'ão' : 'ões'}</small></span>
            <ChevronRight size={20} className="club-arrow" />
          </button>
        ))}
      </section>

      {!hasClub && (
        <section className="profile-join">
          {joining ? (
            <form className="invite-row" onSubmit={join}>
              <input autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Código do convite" aria-label="Código do convite" maxLength={12} />
              <button className="secondary-button" disabled={busy || !code.trim()} type="submit"><KeyRound size={15} /> Entrar no clube</button>
            </form>
          ) : <button className="link-button" onClick={() => setJoining(true)} type="button">Já tenho um código de convite</button>}
        </section>
      )}
    </main>
  )
}
