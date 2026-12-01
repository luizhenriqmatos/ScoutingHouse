import { FormEvent, useState } from 'react'
import { ChevronRight, Plus, Ruler, Scale, Trash2, Users, X } from 'lucide-react'
import { POSITIONS, positionCodes, positionsText, primaryPosition, type PositionCode } from '../../lib/match'
import { ageFromBirthDate, athleteAge } from '../../lib/athlete'
import { todayIso } from '../../shared/lib/dates'
import { uid } from '../../shared/lib/ids'
import { EmptyState } from '../../shared/ui/EmptyState'
import { type Athlete, type Foot, FEET } from '../../types'

const EMPTY_ATHLETE_FORM = { name: '', number: '', primary: '' as PositionCode | '', secondary: '' as PositionCode | '', age: '', birthDate: '', height: '', weight: '', dominantFoot: 'Direita' as Foot }

export function RosterTab({ athletes, activeId, onActive, onAdd, onUpdate, onRemove, onOpenFile }: { athletes: Athlete[]; activeId: string; onActive: (id: string) => void; onAdd: (athlete: Athlete) => void; onUpdate: (athlete: Athlete) => void; onRemove: (id: string) => void; onOpenFile: (id: string) => void }) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_ATHLETE_FORM)
  const noPosition = athletes.filter((athlete) => !primaryPosition(athlete.positions))
  function openNew() { setEditingId(null); setForm(EMPTY_ATHLETE_FORM); setAdding((value) => !value || editingId !== null) }
  function openEdit(athlete: Athlete) {
    const codes = positionCodes(athlete.positions)
    setEditingId(athlete.id)
    setForm({ name: athlete.name, number: athlete.number, primary: codes[0] ?? '', secondary: codes[1] ?? '', age: athlete.age, birthDate: athlete.birthDate ?? '', height: athlete.height, weight: athlete.weight, dominantFoot: athlete.dominantFoot })
    setAdding(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!form.name.trim() || !form.primary) return
    const { primary, secondary, birthDate, ...rest } = form
    // com data de nascimento, a idade é calculada e gravada também no campo antigo (aparelhos antigos continuam mostrando)
    const computed = birthDate ? ageFromBirthDate(birthDate) : null
    const data = { ...rest, ...(birthDate ? { birthDate } : { birthDate: undefined }), age: computed !== null ? String(computed) : rest.age, name: form.name.trim(), positions: positionsText(primary, secondary) }
    const existing = editingId ? athletes.find((athlete) => athlete.id === editingId) : null
    if (existing) onUpdate({ ...existing, ...data })
    else onAdd({ id: uid('athlete'), ...data })
    setForm(EMPTY_ATHLETE_FORM)
    setEditingId(null)
    setAdding(false)
  }
  return <section className="content-section"><div className="section-heading"><div><div className="eyebrow">GESTÃO DE ELENCO · PERFIL ESTENDIDO</div><h2>Quem está em campo?</h2><p>Dados físicos e táticos para contextualizar cada observação.</p></div><button className="primary-button" onClick={openNew} type="button"><Plus size={17} /> Novo atleta</button></div>{noPosition.length > 0 && <div className="position-warning" role="status"><strong>{noPosition.length === 1 ? '1 atleta sem posição definida' : `${noPosition.length} atletas sem posição definida`}</strong><span>Escolha a posição para o Jogo ao vivo mostrar cada um no lugar certo: {noPosition.map((athlete) => <button key={athlete.id} className="link-button" onClick={() => openEdit(athlete)} type="button">{athlete.name}</button>)}</span></div>}{adding && <form className="form-card athlete-form" onSubmit={submit}><div className="form-heading"><div><strong>{editingId ? 'Editar atleta' : 'Novo perfil de atleta'}</strong><small>Nome, posição e medidas entram no cadastro da categoria.</small></div><button className="icon-button" onClick={() => { setAdding(false); setEditingId(null) }} type="button" aria-label="Fechar"><X size={17} /></button></div><div className="form-grid extended-form-grid"><label>Nome completo<input autoFocus required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ex.: Gabriel Silva" /></label><label>Nº camisa <small className="optional">(opcional)</small><input value={form.number} onChange={(event) => setForm({ ...form, number: event.target.value })} placeholder="10" /></label><label>Posição principal<select required value={form.primary} onChange={(event) => setForm({ ...form, primary: event.target.value as PositionCode })}><option value="">Escolher</option>{POSITIONS.map((position) => <option key={position.code} value={position.code}>{position.label} ({position.code})</option>)}</select></label><label>Posição secundária <small className="optional">(opcional)</small><select value={form.secondary} onChange={(event) => setForm({ ...form, secondary: event.target.value as PositionCode | '' })}><option value="">Nenhuma</option>{POSITIONS.filter((position) => position.code !== form.primary).map((position) => <option key={position.code} value={position.code}>{position.label} ({position.code})</option>)}</select></label><label>Data de nascimento<input type="date" min="1950-01-01" max={todayIso()} value={form.birthDate} onChange={(event) => setForm({ ...form, birthDate: event.target.value })} /></label>{!form.birthDate && <label>Idade<input type="number" min="10" max="40" value={form.age} onChange={(event) => setForm({ ...form, age: event.target.value })} placeholder="16" /></label>}<label>Altura (cm)<span className="input-with-icon"><Ruler size={14} /><input type="number" min="100" max="230" value={form.height} onChange={(event) => setForm({ ...form, height: event.target.value })} placeholder="178" /></span></label><label>Peso (kg)<span className="input-with-icon"><Scale size={14} /><input type="number" min="30" max="150" value={form.weight} onChange={(event) => setForm({ ...form, weight: event.target.value })} placeholder="72" /></span></label><label>Pé dominante<select value={form.dominantFoot} onChange={(event) => setForm({ ...form, dominantFoot: event.target.value as Foot })}>{FEET.map((foot) => <option key={foot}>{foot}</option>)}</select></label></div><button className="primary-button" type="submit">{editingId ? 'Salvar alterações' : 'Adicionar ao elenco'} <ChevronRight size={17} /></button></form>}{athletes.length === 0 ? <EmptyState icon={Users} title="Seu elenco começa aqui" text="Cadastre o primeiro perfil para liberar o contexto físico e a seleção no Scout." action={<button className="secondary-button" onClick={() => setAdding(true)} type="button"><Plus size={16} /> Cadastrar atleta</button>} /> : <div className="athlete-list">{athletes.map((athlete) => <article className={`athlete-card ${activeId === athlete.id ? 'selected' : ''}`} key={athlete.id}><button className="athlete-main" onClick={() => onActive(athlete.id)} type="button"><span className="avatar">{athlete.name.slice(0, 1).toUpperCase()}</span><span className="athlete-copy"><strong>{athlete.name}</strong><small>{primaryPosition(athlete.positions) ? positionCodes(athlete.positions).join(' / ') : <span className="no-position">sem posição</span>} · {athleteAge(athlete) || '—'} anos · {athlete.height || '—'} cm · {athlete.weight || '—'} kg</small></span><span className="foot-chip" title={`Pé dominante: ${athlete.dominantFoot}`}>{athlete.dominantFoot === 'Direita' ? 'D' : athlete.dominantFoot === 'Esquerda' ? 'E' : 'A'}</span><span className="jersey">{athlete.number || '—'}</span></button><div className="athlete-actions">{activeId === athlete.id && <span className="active-label"><i /> ativo</span>}<button className="secondary-button compact" onClick={() => openEdit(athlete)} type="button">Editar</button><button className="secondary-button compact" onClick={() => onOpenFile(athlete.id)} type="button">Histórico</button><button className="icon-button danger" onClick={() => onRemove(athlete.id)} type="button" aria-label={`Remover ${athlete.name}`}><Trash2 size={16} /></button></div></article>)}</div>}</section>
}
