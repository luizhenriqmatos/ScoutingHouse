import { LEGAL_DOCS, LEGAL_IS_DRAFT, LEGAL_VERSION, type LegalKind } from './legalText'
import './legal.css'

/** Texto de um dos documentos, com aviso de rascunho enquanto não houver revisão jurídica. */
export function LegalDocument({ kind }: { kind: LegalKind }) {
  const doc = LEGAL_DOCS[kind]
  return (
    <article className="legal-doc">
      <div className="eyebrow">VERSÃO {LEGAL_VERSION}</div>
      <h1 className="legal-title">{doc.title}</h1>
      <p className="legal-summary">{doc.summary}</p>
      {LEGAL_IS_DRAFT && <div className="notice warn" role="note">Rascunho: texto provisório, ainda sem revisão jurídica. Trechos entre colchetes serão preenchidos antes da versão final.</div>}
      {doc.sections.map((section) => (
        <section key={section.title} className="legal-section">
          <h2>{section.title}</h2>
          {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </section>
      ))}
    </article>
  )
}
