import { FormEvent, useEffect, useRef, useState } from 'react'
import { UserRound } from 'lucide-react'
import './operator.css'

/** Lembra o último nome só neste aparelho, para o operador não digitar de novo a cada scout. */
const OPERATOR_KEY = 'scouthouse_operador'
export const readOperator = () => { try { return localStorage.getItem(OPERATOR_KEY) ?? '' } catch { return '' } }
export const rememberOperator = (name: string) => { try { localStorage.setItem(OPERATOR_KEY, name) } catch { /* sem armazenamento: só não lembra */ } }

/** Pergunta quem está operando o scout (treino ou jogo) antes de começar. O nome vai junto dos lances e dos relatórios. */
export function OperatorPrompt({ initial, onConfirm, onCancel }: { initial: string; onConfirm: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  function submit(event: FormEvent) {
    event.preventDefault()
    const clean = name.trim()
    if (clean) onConfirm(clean)
  }

  return (
    <div className="operator-backdrop" role="presentation" onClick={onCancel}>
      <form className="operator-card" role="dialog" aria-modal="true" aria-labelledby="operator-title" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <span className="operator-icon"><UserRound size={20} /></span>
        <h2 id="operator-title">Quem está operando o scout?</h2>
        <p>O nome fica registrado nos lances e nos relatórios desta sessão.</p>
        <label htmlFor="operator-name">Nome do operador</label>
        <input id="operator-name" ref={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Prof. Marcos Teixeira" maxLength={60} autoComplete="name" />
        <div className="operator-actions">
          <button className="secondary-button" onClick={onCancel} type="button">Cancelar</button>
          <button className="primary-button" disabled={!name.trim()} type="submit">Iniciar scout</button>
        </div>
      </form>
    </div>
  )
}
