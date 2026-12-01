import type { ReactNode } from 'react'
import { ThemeToggle } from './ThemeToggle'
import './brand.css'

/** Faixa de topo das telas de acesso: marca à esquerda; ações e botão de tema à direita. */
export function Brand({ children }: { children?: ReactNode }) {
  return (
    <div className="topline">
      <span className="brand-mark">S</span>
      <span className="wordmark">SCOUTHOUSE</span>
      <span className="topline-actions">{children}<ThemeToggle /></span>
    </div>
  )
}
