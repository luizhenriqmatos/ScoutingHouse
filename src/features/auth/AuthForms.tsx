import { FormEvent, useState } from 'react'
import type { useSync } from '../sync/useSync'
import { LEGAL_VERSION, type LegalKind } from '../legal'
import { MIN_PASSWORD, validateSignup, type SignupErrors } from './authRules'
import './auth.css'

type SyncApi = ReturnType<typeof useSync>
type Mode = 'in' | 'up' | 'forgot'

/** Aceite dos Termos e da Política: checkbox com os dois documentos abrindo por cima da tela. */
export function LegalCheck({ checked, onChange, onOpenLegal, error }: { checked: boolean; onChange: (value: boolean) => void; onOpenLegal: (kind: LegalKind) => void; error?: string }) {
  return (
    <div className={`legal-check ${error ? 'has-error' : ''}`}>
      <label>
        <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-describedby={error ? 'legal-check-error' : undefined} />
        <span>
          Li e aceito os <button className="link-button" type="button" onClick={() => onOpenLegal('termos')}>Termos de Uso</button> e
          a <button className="link-button" type="button" onClick={() => onOpenLegal('privacidade')}>Política de Privacidade</button>.
        </span>
      </label>
      {error && <small id="legal-check-error" className="field-error" role="alert">{error}</small>}
    </div>
  )
}

/** Entrar, criar conta e recuperar senha. O cadastro exige aceitar os Termos. */
export function AuthForms({ sync, onOpenLegal, initialMode = 'in' }: { sync: SyncApi; onOpenLegal: (kind: LegalKind) => void; initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<SignupErrors>({})
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  function go(next: Mode) { setMode(next); setMessage(null); setErrors({}) }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const address = email.trim()
    setMessage(null)
    if (mode === 'up') {
      const found = validateSignup({ name, email, password, confirm, accepted })
      setErrors(found)
      if (Object.keys(found).length > 0) return
    }
    setBusy(true)
    if (mode === 'in') {
      const err = await sync.signIn(address, password)
      if (err) setMessage({ tone: 'error', text: err })
    } else if (mode === 'up') {
      const result = await sync.signUp(address, password, { fullName: name.trim(), legalVersion: LEGAL_VERSION })
      if (result.error) setMessage({ tone: 'error', text: result.error })
      else if (result.needsConfirmation) { setMode('in'); setPassword(''); setConfirm(''); setMessage({ tone: 'info', text: `Conta criada. Abra o e-mail enviado para ${address}, clique no link de confirmação e depois entre aqui.` }) }
    } else {
      const err = await sync.requestPasswordReset(address)
      setMessage(err ? { tone: 'error', text: err } : { tone: 'info', text: `Se existir uma conta com ${address}, chegou um e-mail com o link para criar uma nova senha. O link abre o ScoutHouse já pedindo a senha nova.` })
    }
    setBusy(false)
  }

  const title = mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Esqueci minha senha'
  return (
    <form onSubmit={submit} className="sync-form auth-form" noValidate={mode === 'up'}>
      <h2 id="sync-title" className="editor-title">{title}</h2>
      {sync.pendingInvite && <div className="notice info">Você recebeu um convite (código {sync.pendingInvite}). Entre ou crie sua conta e você entra direto no time.</div>}
      {mode === 'forgot'
        ? <p className="report-meta">Informe o e-mail da conta. Vamos mandar um link para você criar uma senha nova.</p>
        : mode === 'in' && !sync.pendingInvite && <p className="report-meta">Entre para guardar os dados na nuvem e usar o ScoutHouse em mais de um aparelho. O que já está neste aparelho sobe automaticamente na primeira vez.</p>}
      {mode === 'up' && <p className="report-meta">Crie sua conta de treinador. Depois você cria o clube ou entra em um com código de convite.</p>}

      {mode === 'up' && <label htmlFor="auth-name">Nome completo<input id="auth-name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} placeholder="Ex.: Marcos Teixeira" />{errors.name && <small className="field-error" role="alert">{errors.name}</small>}</label>}
      <label htmlFor="auth-email">E-mail<input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(errors.email)} />{errors.email && <small className="field-error" role="alert">{errors.email}</small>}</label>
      {mode !== 'forgot' && <label htmlFor="auth-password">Senha<input id="auth-password" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={mode === 'up' ? MIN_PASSWORD : 6} required value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(errors.password)} />{errors.password && <small className="field-error" role="alert">{errors.password}</small>}</label>}
      {mode === 'up' && <label htmlFor="auth-confirm">Repita a senha<input id="auth-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={Boolean(errors.confirm)} />{errors.confirm && <small className="field-error" role="alert">{errors.confirm}</small>}</label>}
      {mode === 'up' && <LegalCheck checked={accepted} onChange={setAccepted} onOpenLegal={onOpenLegal} error={errors.accepted} />}

      {message && <div className={`notice ${message.tone === 'error' ? 'error' : 'info'}`}>{message.text}</div>}
      <button className="primary-button full-button" disabled={busy} type="submit">{busy ? 'Aguarde…' : mode === 'forgot' ? 'Enviar link' : title}</button>
      <div className="sync-links">
        {mode === 'in' && <button className="link-button" onClick={() => go('forgot')} type="button">Esqueci minha senha</button>}
        <button className="link-button" onClick={() => go(mode === 'in' ? 'up' : 'in')} type="button">{mode === 'in' ? 'Criar conta' : 'Voltar para entrar'}</button>
      </div>
      {mode !== 'up' && <p className="auth-legal-foot">Ao entrar você concorda com os <button className="link-button" type="button" onClick={() => onOpenLegal('termos')}>Termos de Uso</button> e a <button className="link-button" type="button" onClick={() => onOpenLegal('privacidade')}>Política de Privacidade</button>.</p>}
    </form>
  )
}
