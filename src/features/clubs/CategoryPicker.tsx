import { type ReactNode, useState } from 'react'
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react'
import { type AppData, type CategoryId, CATEGORIES } from '../../types'
import { CATEGORY_INFO } from './categoryInfo'
import { ThemeToggle } from '../../shared/ui/ThemeToggle'
import '../../shared/ui/brand.css'

type Props = { data: AppData; categories: readonly CategoryId[]; onSelect: (category: CategoryId) => void; syncPill: ReactNode; clubName: string; onBack: () => void; /** Só o administrador adiciona categorias; sem isto o bloco não aparece. */ onAddCategory?: (category: CategoryId) => Promise<string> }

export function CategoryPicker({ data, categories, onSelect, syncPill, clubName, onBack, onAddCategory }: Props) {
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const addable = CATEGORIES.filter((c) => !categories.includes(c))
  async function add() {
    if (!onAddCategory || !choice) return
    setBusy(true); setError('')
    const err = await onAddCategory(choice as CategoryId)
    setBusy(false)
    if (err) setError(err); else setChoice('')
  }
  const totalAthletes = Object.values(data.categories).reduce((sum, category) => sum + category.athletes.length, 0)
  return <main className="app-shell picker-shell"><div className="topline"><button className="back-button" onClick={onBack} type="button"><ArrowLeft size={18} /> Meus clubes</button><span className="brand-mark">S</span><span className="wordmark">SCOUTHOUSE</span><span className="topline-sync">{syncPill}</span><ThemeToggle /></div><section className="picker-hero"><div className="eyebrow">{(clubName || 'Meu clube').toUpperCase()} · {totalAthletes} ATLETAS</div><h1>Escolha a categoria<br /><em>para começar.</em></h1><p>Um espaço de trabalho para acompanhar elenco, periodização e ações de cada faixa do seu time.</p></section><section className="category-grid" aria-label="Categorias do time">{categories.map((category) => { const info = CATEGORY_INFO[category]; const count = data.categories[category].athletes.length; return <button className={`category-card category-${info.accent}`} key={category} onClick={() => onSelect(category)}><span className="category-index">0{CATEGORIES.indexOf(category) + 1}</span><span className="category-copy"><strong>{category}</strong><small>{info.tone} · {info.detail}</small></span><span className="category-count">{count}<small>atletas</small></span><ChevronRight className="category-arrow" size={20} /></button> })}</section>{onAddCategory && addable.length > 0 && <section className="category-add" aria-label="Adicionar categoria"><label htmlFor="category-add">Adicionar categoria ao clube</label><div className="invite-row"><select id="category-add" value={choice} onChange={(e) => setChoice(e.target.value)}><option value="">Escolha a categoria</option>{addable.map((c) => <option key={c} value={c}>{c}</option>)}</select><button className="secondary-button" disabled={busy || !choice} onClick={() => void add()} type="button"><Plus size={15} /> {busy ? 'Adicionando…' : 'Adicionar'}</button></div>{error && <div className="notice error">{error}</div>}</section>}</main>
}
