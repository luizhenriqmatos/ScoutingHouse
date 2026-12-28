import { type ReactNode, useState } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarDays, Plus, Users } from 'lucide-react'
import { type AppData, type CategoryId, CATEGORIES } from '../../types'
import { CATEGORY_INFO } from './categoryInfo'
import { ThemeToggle } from '../../shared/ui/ThemeToggle'
import {formatDayMonth,todayIso} from '../../shared/lib/dates'
import {buildWorkspaceOverview} from '../workspace/workspaceOverview'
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
    try {const err=await onAddCategory(choice as CategoryId);if(err)setError(err);else setChoice('')}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível adicionar a categoria.')}
    finally{setBusy(false)}
  }
  const today=todayIso()
  const summaries=categories.map(category=>({category,info:CATEGORY_INFO[category],overview:buildWorkspaceOverview(data.categories[category],today)}))
  const totalAthletes=summaries.reduce((n,c)=>n+c.overview.rosterCount,0)
  const todayCount=summaries.reduce((n,c)=>n+c.overview.todayCount,0)
  return <main className="app-shell picker-shell category-picker-2027">
    <header className="topline picker-header"><div className="picker-brand"><button className="back-button" onClick={onBack} type="button" aria-label="Meus clubes"><ArrowLeft size={18}/> <span>Meus clubes</span></button><span className="brand-mark">S</span><span className="wordmark">SCOUTHOUSE</span></div><div className="picker-utilities">{syncPill}<ThemeToggle/></div></header>
    <section className="picker-hero"><div className="picker-intro"><span className="workspace-kicker">ESPAÇO DO CLUBE</span><h1>{clubName||'Meu clube'}<em>.</em></h1><p>Selecione uma categoria para abrir sua operação.</p></div><dl className="picker-metrics"><div><dt>Categorias disponíveis</dt><dd>{categories.length}</dd></div><div><dt>Atletas cadastrados</dt><dd>{totalAthletes}</dd></div><div><dt>Compromissos hoje</dt><dd>{todayCount}</dd></div></dl></section>
    <section className="picker-list" aria-label="Categorias do time"><div className="picker-list-header"><h2>Categorias</h2><span>{categories.length} disponíveis</span></div>
      {summaries.length?<div className="category-grid">{summaries.map(({category,info,overview})=><button className="category-card picker-category" key={category} onClick={()=>onSelect(category)} type="button"><span className="picker-card-top"><span className="category-index">{String(CATEGORIES.indexOf(category)+1).padStart(2,'0')} / {info.tone}</span><ArrowUpRight size={19}/></span><span className="picker-card-main"><span className="category-copy"><strong>{category}</strong><small>{info.detail}</small></span><span className="category-count"><b>{overview.rosterCount}</b><small><Users size={13}/> atletas</small></span></span><span className="picker-card-footer"><CalendarDays size={15}/><span>{overview.nextEvent?formatDayMonth(overview.nextEvent.date)+' · '+overview.nextEvent.title:'Nenhum compromisso futuro'}</span></span></button>)}</div>:<div className="picker-empty">Nenhuma categoria está disponível para esta conta.</div>}
    </section>
    {onAddCategory&&addable.length>0&&<section className="category-add" aria-label="Adicionar categoria"><label htmlFor="category-add">Adicionar categoria ao clube</label><div className="invite-row"><select id="category-add" value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Escolha a categoria</option>{addable.map(c=><option key={c} value={c}>{c}</option>)}</select><button className="secondary-button" disabled={busy||!choice} onClick={()=>void add()} type="button"><Plus size={15}/> {busy?'Adicionando…':'Adicionar'}</button></div>{error&&<div className="notice error" role="alert">{error}</div>}</section>}
  </main>
}
