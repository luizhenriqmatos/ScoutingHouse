import { FormEvent, useEffect, useMemo, useState } from 'react'
import { Activity, CalendarDays, Check, ChevronLeft, ChevronRight, LayoutGrid, Plus, Swords, Tag, Target, Trash2, TrendingUp } from 'lucide-react'
import { eventsByDate, expectedMdTag, isValidTime, mdTagExplanation, overlappingEvents } from '../../lib/calendar'
import { MONTHS, addDays, formatDate, formatDayMonth, fromIsoDate, monthTitle, todayIso, toIsoDate, weekStart } from '../../shared/lib/dates'
import { uid } from '../../shared/lib/ids'
import type { CalendarEvent, CalendarView, EventType, ScoutMode } from '../../types'

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

export function CalendarTab({ initialDate, events, onSaveDay, onRemoveDay, onStartScout, onOpenPerformance, onOpenLoad }: { initialDate?: string; events: CalendarEvent[]; onSaveDay: (event: CalendarEvent) => void; onRemoveDay: (id: string) => void; onStartScout: (event: CalendarEvent, mode: ScoutMode) => void; onOpenPerformance: (event: CalendarEvent) => void; onOpenLoad: (event: CalendarEvent) => void }) {
  const [view, setView] = useState<CalendarView>(()=>window.matchMedia('(max-width: 760px)').matches?'week':'month')
  const [cursor, setCursor] = useState(()=>initialDate?fromIsoDate(initialDate):new Date())
  const [selectedDate, setSelectedDate] = useState<string | null>(initialDate??todayIso())
  const byDate = useMemo(() => eventsByDate(events), [events])
  const selectedEvents = selectedDate ? byDate.get(selectedDate) ?? [] : []
  const monthDays = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const leading = (first.getDay() + 6) % 7
    const total = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
    return [...Array(leading).fill(null), ...Array.from({ length: total }, (_, index) => toIsoDate(new Date(cursor.getFullYear(), cursor.getMonth(), index + 1)))]
  }, [cursor])
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => toIsoDate(addDays(weekStart(cursor), index))), [cursor])
  const visibleDates = view === 'month' ? monthDays : weekDays
  const calendarTitle = view === 'month' ? monthTitle(cursor) : `${formatDate(weekDays[0])} — ${formatDate(weekDays[6])}`
  // Ano: sempre abre no ano atual; o seletor oferece 5 anos para trás e para frente, mais qualquer ano com compromisso.
  const thisYear = new Date().getFullYear()
  const years = useMemo(() => {
    const set = new Set<number>()
    for (let year = thisYear - 5; year <= thisYear + 5; year += 1) set.add(year)
    events.forEach((event) => { const year = Number(event.date.slice(0, 4)); if (year) set.add(year) })
    set.add(cursor.getFullYear())
    return [...set].sort((a, b) => a - b)
  }, [events, cursor, thisYear])
  const jumpTo = (year: number, month: number) => setCursor(new Date(year, month, 1))

  function moveCursor(amount: number) {
    setCursor((current) => view === 'month' ? new Date(current.getFullYear(), current.getMonth() + amount, 1) : addDays(current, amount * 7))
  }

  function selectDate(date: string) {
    setSelectedDate(date)
  }

  return <section className="content-section calendar-section"><div className="section-heading"><div><div className="eyebrow">PERIODIZAÇÃO · MATCH DAY</div><h2>Agenda da categoria</h2><p>Jogos e treinos organizados pelo microciclo. A etiqueta MD é calculada automaticamente.</p></div><div className="calendar-legend"><span><i className="legend-dot md" /> MD · jogo</span><span><i className="legend-dot prep" /> preparação</span></div></div><div className="calendar-toolbar"><div className="calendar-nav"><button className="icon-button" onClick={() => moveCursor(-1)} type="button" aria-label="Período anterior"><ChevronLeft size={17} /></button><div className="calendar-pickers"><label className="sr-only" htmlFor="cal-month">Mês</label><select id="cal-month" className="chip-select" value={cursor.getMonth()} onChange={(event) => jumpTo(cursor.getFullYear(), Number(event.target.value))}>{MONTHS.map((name, index) => <option key={name} value={index}>{name}</option>)}</select><label className="sr-only" htmlFor="cal-year">Ano</label><select id="cal-year" className="chip-select" value={cursor.getFullYear()} onChange={(event) => jumpTo(Number(event.target.value), cursor.getMonth())}>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select>{view === 'week' && <small className="calendar-week-label">{calendarTitle}</small>}</div><button className="icon-button" onClick={() => moveCursor(1)} type="button" aria-label="Próximo período"><ChevronRight size={17} /></button><button className="today-button" onClick={() => { setCursor(new Date()); setSelectedDate(todayIso()) }} type="button">Hoje</button></div><div className="view-switch"><button aria-pressed={view==='month'} className={view === 'month' ? 'active' : ''} onClick={() => setView('month')} type="button"><LayoutGrid size={15} /> Mês</button><button aria-pressed={view==='week'} className={view === 'week' ? 'active' : ''} onClick={() => setView('week')} type="button"><CalendarDays size={15} /> Semana</button></div></div><div className={`calendar-workspace ${selectedDate ? 'has-selection' : ''}`}><div className="calendar-card"><div className="weekday-row">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div><div className={`calendar-grid ${view === 'week' ? 'week-grid' : ''}`}>{visibleDates.map((date, index) => date ? <CalendarCell key={date} date={date} events={byDate.get(date) ?? []} selected={selectedDate === date} onSelect={selectDate} /> : <div className="calendar-empty" key={`empty-${index}`} />)}</div></div>{selectedDate && <DayPanel date={selectedDate} events={selectedEvents} allEvents={events} onSave={onSaveDay} onRemove={onRemoveDay} onStartScout={onStartScout} onOpenPerformance={onOpenPerformance} onOpenLoad={onOpenLoad} />}</div>{events.length > 0 && <div className="calendar-footnote"><Tag size={15} /><span>{events.length} {events.length === 1 ? 'compromisso' : 'compromissos'} em {byDate.size} {byDate.size === 1 ? 'data' : 'datas'} · clique em qualquer data para ver, cadastrar ou editar jogos e treinos e abrir a sessão.</span></div>}</section>
}

function CalendarCell({ date, events, selected, onSelect }: { date: string; events: CalendarEvent[]; selected: boolean; onSelect: (date: string) => void }) {
  // com mais de um compromisso no dia, o jogo aparece primeiro e os demais viram "+N"
  const event = events.find((item) => item.mdTag === 'MD') ?? events[0]
  const more = events.length - 1
  const dayNumber = fromIsoDate(date).getDate()
  const isToday = date === todayIso()
  return <button className={`calendar-cell ${selected ? 'selected' : ''} ${isToday ? 'today' : ''} ${event ? `has-event ${event.mdTag === 'MD' ? 'is-match' : 'is-prep'}` : ''}`} onClick={() => onSelect(date)} type="button"><span className="calendar-day-number">{dayNumber}</span>{event ? <span className={`calendar-event-pill ${event.mdTag === 'MD' ? 'match' : 'prep'}`}><b>{event.mdTag || '—'}</b><small>{event.title}</small>{more > 0 && <i className="calendar-more" aria-label={`mais ${more} ${more === 1 ? 'compromisso' : 'compromissos'}`}>+{more}</i>}</span> : <span className="calendar-empty-hint">adicionar</span>}</button>
}

function DayPanel({ date, events, allEvents, onSave, onRemove, onStartScout, onOpenPerformance, onOpenLoad }: { date: string; events: CalendarEvent[]; allEvents: CalendarEvent[]; onSave: (event: CalendarEvent) => void; onRemove: (id: string) => void; onStartScout: (event: CalendarEvent, mode: ScoutMode) => void; onOpenPerformance: (event: CalendarEvent) => void; onOpenLoad: (event: CalendarEvent) => void }) {
  // qual compromisso do dia está aberto no formulário; 'new' = cadastrando outro
  const [selectedId, setSelectedId] = useState<string>(events[0]?.id ?? 'new')
  useEffect(() => { setSelectedId(events[0]?.id ?? 'new') }, [date])
  useEffect(() => { if (selectedId !== 'new' && !events.some((item) => item.id === selectedId)) setSelectedId(events[0]?.id ?? 'new') }, [events, selectedId])
  const event = events.find((item) => item.id === selectedId)
  const [form, setForm] = useState({ type: event?.type ?? 'Treino' as EventType, title: event?.title ?? '', opponent: event?.opponent ?? '', location: event?.location ?? '', time: event?.time ?? '' })
  useEffect(() => {
    setForm({ type: event?.type ?? 'Treino', title: event?.title ?? '', opponent: event?.opponent ?? '', location: event?.location ?? '', time: event?.time ?? '' })
  }, [date, event])
  const overlaps = overlappingEvents(events, { id: event?.id ?? 'new', date, time: form.time })
  const dayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(fromIsoDate(date)).replace(/^./, (letter) => letter.toUpperCase())
  // etiqueta calculada pela regra única (jogo = MD; treino = dias até o próximo jogo), nunca digitada
  const candidate = { id: event?.id ?? 'new', type: form.type, date }
  const mdTag = expectedMdTag(allEvents, candidate)
  function submit(eventSubmit: FormEvent) {
    eventSubmit.preventDefault()
    if (!isValidTime(form.time)) return
    const id = event?.id ?? uid('calendar')
    const { time, ...rest } = form
    const title = form.title.trim() || (form.type === 'Jogo' ? (form.opponent.trim() ? `Jogo × ${form.opponent.trim()}` : 'Jogo') : (form.opponent.trim() || 'Treino'))
    onSave({ ...rest, mdTag, time, id, date, title })
    setSelectedId(id)
  }
  return <aside className="day-panel"><div className="day-panel-top"><div><div className="eyebrow">DATA SELECIONADA</div><h3>{dayLabel}</h3></div>{event && <span className={`md-badge ${event.mdTag === 'MD' ? 'match' : 'prep'}`}>{event.mdTag || '—'}</span>}</div>{events.length > 0 && <div className="day-events" role="group" aria-label="Compromissos desta data">{events.map((item) => <button key={item.id} className={`day-event-row ${item.id === selectedId ? 'selected' : ''}`} aria-pressed={item.id === selectedId} onClick={() => setSelectedId(item.id)} type="button"><b className={`md-badge ${item.mdTag === 'MD' ? 'match' : 'prep'}`}>{item.mdTag || '—'}</b><span><strong>{item.title}</strong><small>{item.type}{item.opponent ? ` · ${item.opponent}` : ''}</small></span></button>)}<button className={`day-event-row new ${selectedId === 'new' ? 'selected' : ''}`} aria-pressed={selectedId === 'new'} onClick={() => setSelectedId('new')} type="button"><Plus size={15} /> Novo compromisso nesta data</button></div>}<form className="day-form" onSubmit={submit}><label>Tipo de sessão<select value={form.type} onChange={(input) => setForm({ ...form, type: input.target.value as EventType })}><option>Treino</option><option>Jogo</option></select></label><div className="md-auto" role="status"><span className={`md-badge ${mdTag === 'MD' ? 'match' : 'prep'}`}>{mdTag || '—'}</span><small>{mdTagExplanation(allEvents, candidate)}</small></div><label>Nome do compromisso (opcional)<input value={form.title} onChange={(input) => setForm({ ...form, title: input.target.value })} placeholder="Ex.: Organização ofensiva" /></label><label>{form.type === 'Jogo' ? 'Adversário' : 'Foco do treino'}<input value={form.opponent} onChange={(input) => setForm({ ...form, opponent: input.target.value })} placeholder={form.type === 'Jogo' ? 'Nome do adversário' : 'Ex.: Finalização sob pressão'} /></label><label>Horário<input type="time" required value={form.time} onChange={(input) => setForm({ ...form, time: input.target.value })} /></label>{overlaps.length > 0 && <div className="notice warn" role="status">Esse horário se sobrepõe a: {overlaps.map((item) => `${item.title} (${item.time})`).join(', ')}. Pode salvar mesmo assim.</div>}<label>Local<input value={form.location} onChange={(input) => setForm({ ...form, location: input.target.value })} placeholder="Campo / CT" /></label><button className="primary-button full-button" type="submit">{event ? 'Atualizar compromisso' : 'Adicionar compromisso'} <Check size={16} /></button></form>{event && <><div className="quick-scout"><div><div className="eyebrow">ABERTURA RÁPIDA</div><strong>Iniciar sessão{event.mdTag ? ` em ${event.mdTag}` : ''}</strong><small>O relatório carregará automaticamente {event.mdTag ? `a etiqueta ${event.mdTag} e ` : ''}a data {formatDayMonth(event.date)}.</small></div><button className="quick-button game" onClick={() => onStartScout(event, 'game')} type="button"><Swords size={16} /> {event.type === 'Jogo' ? 'Abrir Jogo ao vivo' : 'Iniciar Scout de Jogo'}</button><button className="quick-button finishing" onClick={() => onStartScout(event, 'finishing')} type="button"><Target size={16} /> Iniciar Scout de Treino de Finalização</button><button className="quick-button" onClick={() => onOpenPerformance(event)} type="button"><TrendingUp size={16} /> Ver desempenho deste evento</button><button className="quick-button" onClick={() => onOpenLoad(event)} type="button"><Activity size={16} /> Controle de carga (PSE)</button></div><button className="delete-day" onClick={() => onRemove(event.id)} type="button"><Trash2 size={14} /> Remover este compromisso</button></>}</aside>
}
