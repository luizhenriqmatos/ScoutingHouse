import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Activity, ArrowLeft, BarChart3, CalendarDays, Check, ClipboardCheck, LayoutDashboard, Mic, TrendingUp, Users } from 'lucide-react'
import { positionsText, type PositionCode } from '../lib/match'
import {
  type Athlete, type CalendarEvent, type CategoryData, type CategoryId, type Evaluation, type FinishingMetric,
  type GameMetric, type ScoutMode, type SessionRecord, type Stats, type TabId, type Tombstone,
  CATEGORIES, DEFAULT_CATEGORIES, freshStats,
} from '../types'
import { validateFinishing, validateGame } from '../lib/metrics'
import { applyMdTags, upsertEvent } from '../lib/calendar'
import { canSeeCategory } from '../lib/sync'
import { previousOf } from '../lib/evaluations'
import { downloadBlob } from '../lib/download'
import { formatDate, formatDayMonth, todayIso } from '../shared/lib/dates'
import { uid } from '../shared/lib/ids'
import { ThemeToggle } from '../shared/ui/ThemeToggle'
import { STORAGE_KEY, cloneStats, loadData } from './appData'
import { useOutdated } from './useOutdated'
import { UpdateGate } from './UpdateGate'
import { RosterTab } from '../features/athletes/RosterTab'
import { AthleteFile } from '../features/athletes/AthleteFile'
import { LoadTab } from '../features/load/LoadTab'
import { CalendarTab } from '../features/calendar/CalendarTab'
import { CategoryPicker } from '../features/clubs/CategoryPicker'
import { CATEGORY_INFO } from '../features/clubs/categoryInfo'
import { AuthScreen } from '../features/auth/AuthScreen'
import { AcceptGate } from '../features/auth/AcceptGate'
import { useLegalAcceptance } from '../features/auth/useLegalAcceptance'
import { ProfileScreen } from '../features/clubs/ProfileScreen'
import { EvaluationsTab } from '../features/evaluations/EvaluationsTab'
import { EvaluationForm } from '../features/evaluations/EvaluationForm'
import { LiveMatch } from '../features/live-match/LiveMatch'
import { PerformanceTab } from '../features/performance/PerformanceTab'
import { SessionEditor } from '../features/performance/SessionEditor'
import { ParentReport } from '../features/reports/ParentReport'
import { SessionReportModal } from '../features/reports/SessionReportModal'
import { makePdf, reportText } from '../features/reports/sessionReport'
import { ScoutTab } from '../features/scout/ScoutTab'
import { OperatorPrompt, readOperator, rememberOperator } from '../features/scout/OperatorPrompt'
import { SyncPanel, SyncPill } from '../features/sync/SyncPanel'
import { useSync } from '../features/sync/useSync'
import { WorkspaceOverview } from '../features/workspace/WorkspaceOverview'
import '../features/workspace/workspace2027.css'
import '../features/voice/voice.css'
import type { AppData } from '../types'

/** Limite interno de atletas por categoria em cada clube. */
const MAX_ATHLETES_PER_CATEGORY = 100
const VoiceScout = lazy(() => import('../features/voice/VoiceScout').then(m => ({default:m.VoiceScout})))

export function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [category, setCategory] = useState<CategoryId | null>(null)
  const [tab, setTab] = useState<TabId>('overview')
  const [mode, setMode] = useState<ScoutMode>('game')
  const [activeAthleteId, setActiveAthleteId] = useState('')
  const [scoutDay, setScoutDay] = useState<CalendarEvent | null>(null)
  const [calendarDate,setCalendarDate]=useState<string|undefined>()
  const [loadEvent, setLoadEvent] = useState<CalendarEvent | null>(null)
  const [liveEvent, setLiveEvent] = useState<CalendarEvent | null>(null)
  const [report, setReport] = useState<SessionRecord | null>(null)
  const [toast, setToast] = useState('')
  const [editing, setEditing] = useState<SessionRecord | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)
  const sync = useSync(data, setData)
  // Nome de quem opera o scout: pedido ao iniciar (treino ou jogo) e lembrado neste aparelho.
  const [operator, setOperator] = useState(() => readOperator())
  const [operatorReady, setOperatorReady] = useState(false)
  const [operatorAsk, setOperatorAsk] = useState<(() => void) | null>(null)
  useEffect(() => { if (tab !== 'scout' && !liveEvent) setOperatorReady(false) }, [tab, liveEvent])
  // Scout e desempenho só abrem a partir de um evento do calendário
  useEffect(() => { if ((tab === 'scout' || tab === 'performance') && !scoutDay) setTab('calendar') }, [tab, scoutDay])
  function withOperator(go: () => void) {
    if (operatorReady) go()
    else setOperatorAsk(() => go)
  }
  function confirmOperator(name: string) {
    setOperator(name)
    rememberOperator(name)
    if (sync.enabled && sync.session && name !== sync.profileName) void sync.setProfileName(name)
    setOperatorReady(true)
    operatorAsk?.()
    setOperatorAsk(null)
  }
  const legal = useLegalAcceptance(sync.enabled ? sync.session : null)
  const outdated = useOutdated()
  const syncPill = <SyncPill sync={sync} onOpen={() => setSyncOpen(true)} />
  const [evalTarget, setEvalTarget] = useState<{ athlete: Athlete; existing: Evaluation | null } | null>(null)
  const [fileAthleteId, setFileAthleteId] = useState('')
  const [reportAthleteId, setReportAthleteId] = useState('')

  // ---------- botão "voltar" do celular e do navegador ----------
  // Cada nível aberto (clube, categoria, janela) vira uma entrada no histórico.
  // Voltar fecha a janela de cima ou sobe um nível, em vez de sair do app.
  const modalCount = [syncOpen, editing, report, evalTarget, fileAthleteId, reportAthleteId, liveEvent].filter(Boolean).length
  const depth = (sync.team ? 1 : 0) + (category ? 1 : 0) + modalCount
  const prevDepth = useRef(depth)
  const skipPops = useRef(0)
  const browserPop = useRef(false)
  const goUp = useRef<() => void>(() => {})
  goUp.current = () => {
    if (liveEvent) { setLiveEvent(null); return }
    if (reportAthleteId) setReportAthleteId('')
    else if (evalTarget) setEvalTarget(null)
    else if (fileAthleteId) setFileAthleteId('')
    else if (editing) setEditing(null)
    else if (report) setReport(null)
    else if (syncOpen) setSyncOpen(false)
    else if (category) setCategory(null)
    else if (sync.team) void sync.leaveClub()
  }
  useEffect(() => {
    const previous = prevDepth.current
    if (depth > previous) for (let level = previous; level < depth; level += 1) window.history.pushState({ actionlog: level + 1 }, '')
    else if (depth < previous) {
      if (browserPop.current) browserPop.current = false
      else { skipPops.current += 1; window.history.go(depth - previous) }
    }
    prevDepth.current = depth
  }, [depth])
  useEffect(() => {
    const onPop = () => {
      if (skipPops.current > 0) { skipPops.current -= 1; return }
      browserPop.current = true
      goUp.current()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const syncPanel = syncOpen ? <SyncPanel sync={sync} onClose={() => setSyncOpen(false)} /> : null

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  // D-K: só as categorias liberadas para este membro (admin e membros sem restrição veem todas)
  // Só as categorias que o clube usa (e que têm atletas, para nunca esconder dado existente)
  const clubUses = sync.team ? sync.clubCategories : DEFAULT_CATEGORIES
  const visibleCategories = CATEGORIES.filter((item) => canSeeCategory(sync.team?.categories, item) && (clubUses.includes(item) || data.categories[item].athletes.length > 0))
  useEffect(() => { if (category && !visibleCategories.includes(category)) setCategory(null) }, [category, visibleCategories.join()])
  const current = category ? data.categories[category] : null
  const activeAthlete = current?.athletes.find((athlete) => athlete.id === activeAthleteId) ?? current?.athletes[0]
  const activeStats = activeAthlete && current ? current.stats[activeAthlete.id] ?? freshStats() : freshStats()

  function selectCategory(next: CategoryId) {
    setCategory(next)
    setTab('overview')
    setCalendarDate(undefined)
    setActiveAthleteId(data.categories[next].athletes[0]?.id ?? '')
    setScoutDay(null)
    setLoadEvent(null)
    window.scrollTo({top:0})
  }

  function updateCategory(updater: (value: CategoryData) => CategoryData) {
    if (!category) return
    setData((previous) => ({ ...previous, categories: { ...previous.categories, [category]: updater(previous.categories[category]) } }))
  }

  function tombstone(kind: Tombstone['kind'], id: string) {
    if (!category) return
    setData((previous) => ({ ...previous, tombstones: [...previous.tombstones, { kind, id, category, deletedAt: new Date().toISOString() }] }))
  }

  function addAthlete(input: Athlete) {
    if (current && current.athletes.length >= MAX_ATHLETES_PER_CATEGORY) { setToast('Esta categoria atingiu o limite de atletas.'); return }
    const athlete = { ...input, updatedAt: new Date().toISOString() }
    updateCategory((value) => ({ ...value, athletes: [...value.athletes, athlete], stats: { ...value.stats, [athlete.id]: freshStats() } }))
    setActiveAthleteId(athlete.id)
    setToast('Perfil físico adicionado ao elenco')
  }

  function updateAthlete(input: Athlete) {
    const athlete = { ...input, updatedAt: new Date().toISOString() }
    updateCategory((value) => ({ ...value, athletes: value.athletes.map((item) => (item.id === athlete.id ? athlete : item)) }))
    setToast('Cadastro atualizado')
  }

  function setAthletePositions(codes: Record<string, string>) {
    const stamp = new Date().toISOString()
    updateCategory((value) => ({ ...value, athletes: value.athletes.map((item) => (codes[item.id] && !item.positions.trim() ? { ...item, positions: positionsText(codes[item.id] as PositionCode), updatedAt: stamp } : item)) }))
    setToast('Posição gravada na ficha dos atletas')
  }

  function removeAthlete(id: string) {
    const athlete = current?.athletes.find((item) => item.id === id)
    if (!athlete || !window.confirm(`Remover ${athlete.name} do elenco? As sessões já finalizadas continuam no histórico e nos indicadores.`)) return
    updateCategory((value) => {
      const nextStats = { ...value.stats }
      delete nextStats[id]
      return { ...value, athletes: value.athletes.filter((item) => item.id !== id), stats: nextStats }
    })
    tombstone('athlete', id)
    if (activeAthleteId === id) setActiveAthleteId('')
  }

  function saveCalendarDay(input: CalendarEvent) {
    const stamp = new Date().toISOString()
    const event = { ...input, updatedAt: stamp }
    // casa pelo id, nunca pela data: outro compromisso do mesmo dia não pode ser substituído.
    // Depois recalcula as etiquetas MD: jogo novo ou movido muda o MD-n dos treinos ao redor.
    updateCategory((value) => ({ ...value, events: applyMdTags(upsertEvent(value.events, event), stamp) }))
    setToast(`${event.mdTag || 'Data'} salvo no calendário`)
  }

  function removeCalendarDay(id: string) {
    updateCategory((value) => ({ ...value, events: applyMdTags(value.events.filter((event) => event.id !== id), new Date().toISOString()) }))
    tombstone('event', id)
    if (scoutDay?.id === id) setScoutDay(null)
    setToast('Data removida do calendário')
  }

  function openPerformance(event: CalendarEvent) {
    setScoutDay(event)
    setTab('performance')
    window.scrollTo({ top: 0 })
  }

  function backToCalendar() {
    setCalendarDate(scoutDay?.date)
    setScoutDay(null)
    setTab('calendar')
    window.scrollTo({ top: 0 })
  }

  function startScout(event: CalendarEvent, nextMode: ScoutMode) {
    withOperator(() => {
      if (nextMode === 'game' && event.type === 'Jogo' && sync.team && sync.session) {
        setLiveEvent(event)
        return
      }
      setScoutDay(event)
      setMode(nextMode)
      setTab('scout')
      setToast(`${nextMode === 'game' ? 'Scout de jogo' : 'Treino de finalização'} aberto${event.mdTag ? ` em ${event.mdTag}` : ''}`)
    })
  }

  function increment(metric: GameMetric | FinishingMetric, amount = 1) {
    if (!category || !activeAthlete) return
    updateCategory((value) => {
      const stats = cloneStats(value.stats[activeAthlete.id] ?? freshStats())
      if (mode === 'game') stats.game[metric as GameMetric] = Math.max(0, stats.game[metric as GameMetric] + amount)
      else stats.finishing[metric as FinishingMetric] = Math.max(0, stats.finishing[metric as FinishingMetric] + amount)
      return { ...value, stats: { ...value.stats, [activeAthlete.id]: stats } }
    })
  }

  function resetStats() {
    if (!category || !activeAthlete) return
    if (!window.confirm(`Zerar os contadores de ${activeAthlete.name}?`)) return
    updateCategory((value) => ({ ...value, stats: { ...value.stats, [activeAthlete.id]: freshStats() } }))
    setToast('Contadores zerados')
  }

  function saveMatchSessions(sessions: SessionRecord[]) {
    if (!category || sessions.length === 0) return
    const ids = new Set(sessions.map((s) => s.id))
    updateCategory((value) => ({ ...value, sessions: [...sessions, ...value.sessions.filter((s) => !ids.has(s.id))] }))
  }

  function finishSession() {
    if (!category || !activeAthlete) {
      setToast('Cadastre e selecione um atleta antes de finalizar')
      return
    }
    const validation = mode === 'game' ? validateGame(activeStats.game) : validateFinishing(activeStats.finishing, activeAthlete.dominantFoot)
    if (validation.errors.length) {
      setToast(`Corrija antes de finalizar: ${validation.errors[0]}`)
      return
    }
    const total = mode === 'game' ? Object.values(activeStats.game).reduce((a, b) => a + b, 0) : Object.values(activeStats.finishing).reduce((a, b) => a + b, 0)
    if (total === 0 && !window.confirm(`Nenhuma ação registrada para ${activeAthlete.name}. Finalizar mesmo assim?`)) return
    const session: SessionRecord = {
      id: uid('session'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      category,
      mode,
      athleteId: activeAthlete.id,
      athleteName: activeAthlete.name,
      dominantFootSnapshot: activeAthlete.dominantFoot,
      calendarDate: scoutDay?.date ?? todayIso(),
      periodizationTag: scoutDay?.mdTag ?? '',
      eventTitle: scoutDay?.title ?? '',
      eventId: scoutDay?.id ?? '',
      eventType: scoutDay?.type ?? '',
      stats: cloneStats(activeStats),
      schemaVersion: 2,
    }
    updateCategory((value) => ({ ...value, sessions: [session, ...value.sessions], stats: { ...value.stats, [activeAthlete.id]: freshStats() } }))
    setReport(session)
  }

  function updateSession(id: string, stats: Stats) {
    const session = current?.sessions.find(s => s.id === id)
    if (sync.readOnly || !session || session.matchId || session.id.startsWith('match-')) {
      setEditing(null); setToast('Sessão protegida. Solicite revisão da comissão.'); return
    }
    updateCategory((value) => ({ ...value, sessions: value.sessions.map((item) => item.id === id ? { ...item, stats: cloneStats(stats), updatedAt: new Date().toISOString() } : item) }))
    setEditing(null)
    setToast('Sessão atualizada. Indicadores recalculados.')
  }

  function deleteSession(session: SessionRecord) {
    if (sync.readOnly || session.matchId || session.id.startsWith('match-')) {
      setToast('Sessão protegida. Solicite revisão da comissão.'); return
    }
    if (!window.confirm(`Excluir a sessão de ${session.athleteName} em ${formatDayMonth(session.calendarDate)}? Os indicadores serão recalculados.`)) return
    updateCategory((value) => ({ ...value, sessions: value.sessions.filter((item) => item.id !== session.id) }))
    tombstone('session', session.id)
    setToast('Sessão excluída')
  }

  function saveEvaluation(evaluation: Evaluation) {
    updateCategory((value) => {
      const list = value.evaluations ?? []
      const exists = list.some((item) => item.id === evaluation.id)
      return { ...value, evaluations: (exists ? list.map((item) => (item.id === evaluation.id ? evaluation : item)) : [...list, evaluation]).sort((a, b) => a.date.localeCompare(b.date)) }
    })
    setEvalTarget(null)
    setToast('Avaliação salva')
  }

  function deleteEvaluation(evaluation: Evaluation) {
    if (!window.confirm(`Excluir a avaliação de ${evaluation.athleteName} de ${formatDayMonth(evaluation.date)}?`)) return
    updateCategory((value) => ({ ...value, evaluations: (value.evaluations ?? []).filter((item) => item.id !== evaluation.id) }))
    tombstone('evaluation', evaluation.id)
    setToast('Avaliação excluída')
  }


  async function copyReport(session: SessionRecord) {
    try {
      if (!navigator.clipboard) throw new Error('clipboard-unavailable')
      await navigator.clipboard.writeText(reportText(session))
      setToast('Relatório copiado para compartilhar')
    } catch {
      setToast('Não foi possível copiar automaticamente')
    }
  }

  function downloadReport(session: SessionRecord) {
    downloadBlob(`scouthouse-${session.category.toLowerCase()}-${session.periodizationTag || 'sessao'}-${session.athleteName.toLowerCase().replace(/\s+/g, '-')}.pdf`, makePdf(reportText(session)))
    setToast('PDF gerado')
  }

  if (outdated) return <UpdateGate />
  if (sync.enabled && !sync.session) return <AuthScreen sync={sync} />
  if (sync.enabled && !sync.recovery && legal.status === 'checking') return <main className="app-shell"><p className="report-meta" role="status">Carregando…</p></main>
  if (sync.enabled && !sync.recovery && legal.status === 'needed') return <AcceptGate sync={sync} onAccept={legal.accept} />
  if (sync.enabled && (!sync.team || sync.recovery)) return <ProfileScreen sync={sync} />

  if (!category || !current) return <><CategoryPicker data={data} categories={visibleCategories} onSelect={selectCategory} syncPill={syncPill} clubName={sync.team?.name || data.teamName} onBack={() => { setCategory(null); void sync.leaveClub() }} onAddCategory={sync.team?.role === 'admin' ? sync.addCategory : undefined} />{syncPanel}</>

  const evaluations = current.evaluations ?? []
  // Desempenho e scout só existem dentro de um evento do calendário: aqui, só as sessões desse evento
  const eventSessions = scoutDay ? current.sessions.filter((s) => s.eventId === scoutDay.id || (!s.eventId && s.calendarDate === scoutDay.date)) : []
  const evaluator = operator || sync.profileName || sync.session?.user.email || ''
  const fileAthlete = current.athletes.find((a) => a.id === fileAthleteId)
  const reportAthlete = current.athletes.find((a) => a.id === reportAthleteId)
  const inEvent = (tab === 'scout' || tab === 'performance') && Boolean(scoutDay)
  const eventBar = inEvent && scoutDay ? (
    <div className="event-bar">
      <button className="back-button" onClick={backToCalendar} type="button"><span className="back-icon"><ArrowLeft size={16} /></span><span className="back-text">Calendário MD</span></button>
      <div className="event-bar-info">
        <span className={`md-badge ${scoutDay.mdTag === 'MD' ? 'match' : 'prep'}`}>{scoutDay.mdTag || '—'}</span>
        <div><strong>{scoutDay.title}</strong><small>{formatDate(scoutDay.date)} · {scoutDay.type} · {tab === 'scout' ? 'Scout' : 'Desempenho'}</small></div>
      </div>
      {tab === 'scout'
        ? <button className="secondary-button" onClick={() => openPerformance(scoutDay)} type="button"><TrendingUp size={15} /> Desempenho do evento</button>
        : <button className="secondary-button" onClick={() => startScout(scoutDay, mode)} type="button"><BarChart3 size={15} /> Iniciar scout</button>}
    </div>
  ) : null
  function navigateHub(id:TabId) {
    setScoutDay(null);setLoadEvent(null);setCalendarDate(undefined);setTab(id);window.scrollTo({top:0})
  }
  function jumpToAgenda(date?:string) {
    navigateHub('calendar');setCalendarDate(date)
  }
  const clubLabel=sync.team?.name||data.teamName||'Meu time'
  const voiceEnabled = !sync.readOnly && (!sync.enabled || import.meta.env.DEV || import.meta.env.VITE_VOICE_PREVIEW === 'true' || import.meta.env.VITE_VOICE_BETA === 'true')
  if (tab === 'voice' && voiceEnabled) return <main className="app-shell workspace-2027"><Suspense fallback={<p role="status">Carregando Scout por voz…</p>}><VoiceScout key={category} events={current.events} athletes={current.athletes} scopeBase={JSON.stringify([sync.session?.user.id ?? 'local', sync.team?.id ?? 'local', category])} clubName={clubLabel} category={category} onBack={()=>navigateHub('overview')}/></Suspense></main>
  const pageTitles:Record<TabId,string>={voice:'Scout por voz',overview:'Visão geral',roster:'Elenco',calendar:'Calendário MD',load:'Controle de carga',evaluations:'Avaliações',scout:'Scout',performance:'Desempenho'}
  const lastEvalOf = (athleteId: string) => evaluations.filter((e) => e.athleteId === athleteId).sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null

  return <main className={`app-shell workspace-2027 hub-${tab}`}>
  <header className="app-header workspace-header"><div className="workspace-brandline"><button className="back-button" onClick={() => setCategory(null)} type="button" aria-label="Voltar para as categorias"><span className="back-icon"><ArrowLeft size={18}/></span><span className="back-text">Categorias</span></button><div className="header-brand"><span className="brand-mark">R1</span><span className="wordmark">ROUND1</span></div></div>
  <div className="workspace-context"><span className="workspace-club" title={clubLabel}>{clubLabel}</span><label className="sr-only" htmlFor="category-switch">Trocar categoria</label><select id="category-switch" className="chip-select category-switch" value={category} onChange={event=>selectCategory(event.target.value as CategoryId)}>{visibleCategories.map(item=><option key={item} value={item}>{item}</option>)}</select></div>
  <div className="workspace-utilities">{syncPill}<ThemeToggle/></div></header>
  <section className="hub-intro workspace-intro"><div><div className="eyebrow">{CATEGORY_INFO[category].tone.toUpperCase()} · {pageTitles[tab].toUpperCase()}</div><h1>{category}<span>.</span></h1></div>{!sync.readOnly&&<details className="workspace-team-settings"><summary>Nome do time</summary><div className="team-field"><label htmlFor="team-name">Nome do time</label><input id="team-name" value={data.teamName} onChange={event=>setData(previous=>({...previous,teamName:event.target.value}))} placeholder="Nome do time"/></div></details>}</section>
  <nav className="tabs workspace-tabs" aria-label="Navegação do hub">{([
    ['overview',LayoutDashboard,'Visão geral','Hoje',null],
    ['roster',Users,'Elenco','Elenco',current.athletes.length],
    ['calendar',CalendarDays,'Calendário MD','Agenda',current.events.length],
    ['load',Activity,'Controle de carga','Carga',null],
    ['evaluations',ClipboardCheck,'Avaliações','Avaliar',evaluations.length],
  ] as Array<[TabId,typeof Users,string,string,number|null]>).map(([id,Icon,label,short,count])=>{
   const selected=id==='calendar'?inEvent||tab===id:tab===id
   return <button key={id} className={selected?'active':''} aria-current={selected?'page':undefined} aria-label={label} onClick={()=>navigateHub(id)} type="button"><Icon size={18}/><span className="tab-label">{label}</span><span className="tab-short">{short}</span>{count!==null&&<b>{count}</b>}</button>
  })}</nav>
  {tab==='overview'&&voiceEnabled&&<button type="button" className="voice-entry" onClick={()=>navigateHub('voice')}><Mic size={23}/><span><b>Scout por voz</b><small>Grave ou importe áudio e revise o relatório pós-jogo.</small></span><span>Beta ›</span></button>}
  {tab==='overview'&&<WorkspaceOverview clubName={clubLabel} data={current} today={todayIso()} readOnly={sync.readOnly} connected={Boolean(sync.team&&sync.session)} onAgenda={jumpToAgenda} onRoster={()=>navigateHub('roster')} onEvaluations={()=>navigateHub('evaluations')} onLoad={event=>{navigateHub('load');setLoadEvent(event??null)}} onScout={startScout} onPerformance={openPerformance}/>}
  {eventBar}{tab === 'roster' && <RosterTab category={category} athletes={current.athletes} activeId={activeAthlete?.id ?? ''} onActive={setActiveAthleteId} onAdd={addAthlete} onUpdate={updateAthlete} onRemove={removeAthlete} onOpenFile={setFileAthleteId} />}{tab === 'evaluations' && <EvaluationsTab athletes={current.athletes} evaluations={evaluations} today={todayIso()} readOnly={sync.readOnly} onNew={(athlete) => setEvalTarget({ athlete, existing: null })} onOpenFile={(athlete) => setFileAthleteId(athlete.id)} onReport={(athlete) => setReportAthleteId(athlete.id)} />}{fileAthlete && <AthleteFile athlete={fileAthlete} category={category} sessions={current.sessions} evaluations={evaluations} readOnly={sync.readOnly} onNewEvaluation={() => setEvalTarget({ athlete: fileAthlete, existing: null })} onEditEvaluation={(evaluation) => setEvalTarget({ athlete: fileAthlete, existing: evaluation })} onDeleteEvaluation={deleteEvaluation} onReport={() => setReportAthleteId(fileAthlete.id)} onClose={() => setFileAthleteId('')} />}{evalTarget && <EvaluationForm athlete={evalTarget.athlete} existing={evalTarget.existing} previous={evalTarget.existing ? previousOf(evaluations, evalTarget.existing) : lastEvalOf(evalTarget.athlete.id)} evaluator={evaluator} today={todayIso()} onSave={saveEvaluation} onClose={() => setEvalTarget(null)} />}{reportAthlete && <ParentReport athlete={reportAthlete} roster={current.athletes} teamId={sync.team?.id ?? null} readOnly={sync.readOnly} category={category} clubName={sync.team?.name || data.teamName} coachName={sync.profileName} sessions={current.sessions} evaluations={evaluations} today={todayIso()} onClose={() => setReportAthleteId('')} />}{tab === 'calendar' && <CalendarTab key={category} initialDate={calendarDate} events={current.events} onSaveDay={saveCalendarDay} onRemoveDay={removeCalendarDay} onStartScout={startScout} onOpenPerformance={openPerformance} onOpenLoad={(event) => { setLoadEvent(event); setTab('load'); window.scrollTo({top:0}) }} />}{tab === 'load' && <LoadTab key={`${sync.team?.id ?? 'local'}:${category}`} teamId={sync.team?.id??null} clubName={sync.team?.name||data.teamName} category={category} athletes={current.athletes} events={current.events} initialEvent={loadEvent} readOnly={sync.readOnly} syncForLoad={sync.syncForLoad} />}{tab === 'scout' && <ScoutTab mode={mode} setMode={setMode} scoutDay={scoutDay} onClearContext={() => setScoutDay(null)} onOpenCalendar={() => setTab('calendar')} athletes={current.athletes} activeAthlete={activeAthlete} stats={activeStats} onActive={setActiveAthleteId} onIncrement={increment} onReset={resetStats} onFinish={finishSession} />}{tab === 'performance' && <PerformanceTab key={scoutDay?.id ?? 'categoria'} category={category} athletes={current.athletes} sessions={eventSessions} event={scoutDay} readOnly={sync.readOnly} onEdit={setEditing} onDelete={deleteSession} />}{editing && <SessionEditor session={editing} onSave={(stats) => updateSession(editing.id, stats)} onClose={() => setEditing(null)} />}{report && <SessionReportModal session={report} onClose={() => setReport(null)} onCopy={copyReport} onDownload={downloadReport} />}{liveEvent && category && sync.team && sync.session && <LiveMatch onPositions={setAthletePositions} teamId={sync.team.id} clubName={sync.team.name || data.teamName} category={category} event={liveEvent} athletes={current.athletes} user={{ id: sync.session.user.id, name: operator || sync.profileName || sync.session.user.email || 'Observador' }} readOnly={sync.readOnly} onClose={() => setLiveEvent(null)} onSessions={saveMatchSessions} />}{operatorAsk && <OperatorPrompt initial={operator || sync.profileName} onConfirm={confirmOperator} onCancel={() => setOperatorAsk(null)} />}{syncPanel}{toast && <div className="toast"><Check size={16} /> {toast}</div>}</main>
}

export default App
