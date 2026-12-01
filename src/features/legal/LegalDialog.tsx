import { useEffect } from 'react'
import { X } from 'lucide-react'
import type { LegalKind } from './legalText'
import { LegalDocument } from './LegalDocument'

/** Abre o documento por cima da tela atual, sem perder o que a pessoa já digitou. */
export function LegalDialog({ kind, onClose }: { kind: LegalKind; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="report-modal legal-modal" role="dialog" aria-modal="true" aria-label={kind === 'termos' ? 'Termos de Uso' : 'Política de Privacidade'}>
        <div className="modal-top">
          <span className="status-pill"><i /> documento</span>
          <button className="icon-button" onClick={onClose} type="button" aria-label="Fechar"><X size={18} /></button>
        </div>
        <LegalDocument kind={kind} />
        <button className="primary-button full-button" onClick={onClose} type="button">Fechar e voltar</button>
      </div>
    </div>
  )
}
