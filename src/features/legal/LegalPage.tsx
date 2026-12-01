import { Brand } from '../../shared/ui/Brand'
import { LEGAL_DOCS, type LegalKind } from './legalText'
import { LegalDocument } from './LegalDocument'

/** Página pública (sem login): /?pagina=termos e /?pagina=privacidade. */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const other: LegalKind = kind === 'termos' ? 'privacidade' : 'termos'
  return (
    <main className="app-shell legal-shell">
      <Brand />
      <LegalDocument kind={kind} />
      <nav className="legal-links" aria-label="Outros documentos">
        <a href={`/?pagina=${other}`}>{LEGAL_DOCS[other].title}</a>
        <a href="/">Voltar ao ScoutHouse</a>
      </nav>
    </main>
  )
}
