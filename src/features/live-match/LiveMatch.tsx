import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ThemeToggle } from '../../shared/ui/ThemeToggle'
import '../../shared/ui/brand.css'
import { readMigrated } from '../../lib/storageKeys'
import { AlertTriangle, ArrowLeftRight, Check, ChevronLeft, CloudOff, Copy, Crown, Flag, Minus, Pause, Play, Plus, RotateCcw, Square, Undo2, Users } from 'lucide-react'
import type { Athlete, CalendarEvent, CategoryId, SessionRecord } from '../../types'
import { FINISHING_KEYS, GAME_KEYS, GAME_LABELS } from '../../types'
import {
  GROUP_ORDER, PHASE_LABEL, PLAYER_ACTIONS, byTacticalOrder, groupOf, primaryPosition, SECTORS, TEAM_ACTIONS, activeEvents, withDerivedReds, actionLabel, clockSeconds, collective, formatClock, isPlayerAction,
  minuteLabel, minutesPlayed, playerTotals, reportCollective, reportPlayerTotals, roundMinutes, sessionTotals, suggestSector,
  type EventKind, type MatchEvent, type Period, type PlayerAction, type Sector, type TeamAction,
} from '../../lib/match'
import {
  OutboxError, MatchReadError, SectorTakenError, closeMatchAtomically, fetchCloseSnapshot, newEventId, claimSector, confirmObserver, sectorOwnerFor, fetchMatchBundle, matchOutbox, measureOffset, openMatch,
  fetchLastLineup, makeEvent, removeFromLineup, saveLineup, undoEvent, updateMatch, type MatchPatch, type MatchPlayer, type MatchRow, type RejectedView, type SectorOwner,
} from '../../lib/matchSync'
import type {QueueItem} from '../../lib/matchQueue'
import { downloadBlob } from '../../lib/download'
import { slotPosition } from '../../lib/formation'
import { LineupBoard, type LineupPick } from './LineupBoard'
import { QuickScout } from './QuickScout'
import { LiveVoice } from '../voice/LiveVoice'
import { sameVoiceScope,type VoiceCapture,type VoiceStamp } from '../voice/liveVoiceModel'
import { PostMatchReport } from './PostMatchReport'
import { REMEASURE_MS, applySample, type OffsetSample } from '../../lib/clock'

type Props = {
  teamId: string
  clubName: string
  category: CategoryId
  event: CalendarEvent
  athletes: Athlete[]
  user: { id: string; name: string }
  readOnly: boolean
  onClose: () => void
  onSessions: (sessions: SessionRecord[]) => void
  /** Grava a posição na ficha de atletas que não tinham (escolhida na escalação). */
  onPositions?: (codes: Record<string, string>) => void
}

type SectorFilter = Sector | 'ALL'
const sectorLabel = (s: SectorFilter) => (s === 'ALL' ? 'Todos' : SECTORS.find((x) => x.id === s)?.label ?? s)

const POLL_MS = 5000

export function LiveMatch({ teamId, clubName, category, event, athletes, user, readOnly, onClose, onSessions, onPositions }: Props) {
  const outbox=useMemo(()=>matchOutbox(user.id,teamId,event.id),[user.id,teamId,event.id])
  const writeRef=useRef(false)
  const refreshRef=useRef(false)
  const [writing,setWriting]=useState(false)
  const [sealed,setSealed]=useState(false)
  const [storageError,setStorageError]=useState('')
  const [persistentStorage,setPersistentStorage]=useState<boolean|null>(null)
  useEffect(()=>{void navigator.storage?.persisted().then(setPersistentStorage).catch(()=>setPersistentStorage(false))},[])
  const [offlineShell,setOfflineShell]=useState(Boolean(navigator.serviceWorker?.controller))
  useEffect(()=>{const ready=()=>setOfflineShell(Boolean(navigator.serviceWorker?.controller));navigator.serviceWorker?.addEventListener('controllerchange',ready);return()=>navigator.serviceWorker?.removeEventListener('controllerchange',ready)},[])
  const [match, setMatch] = useState<MatchRow | null>(null)
  const [loadedMatchId,setLoadedMatchId]=useState<string|null>(null)
  const [players, setPlayers] = useState<MatchPlayer[]>([])
  const [serverEvents, setServerEvents] = useState<MatchEvent[]>([])
  const [localEvents, setLocalEvents] = useState<MatchEvent[]>([])
  const [localUndos, setLocalUndos] = useState<Map<string, string>>(new Map())
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const [online, setOnline] = useState(true)
  const [pending, setPending] = useState(0)
  /** Donos de setor no servidor (D-L) e a sessão deste aparelho. */
  const [owners, setOwners] = useState<SectorOwner[]>([])
  const [participants,setParticipants]=useState<SectorOwner[]>([])
  const [mySessionId, setMySessionId] = useState<string | null>(null)
  const ownersRef = useRef<SectorOwner[]>([])
  const sectorRef = useRef<SectorFilter>('ALL')
  const [storageFull, setStorageFull] = useState(false)
  const [rejected, setRejected] = useState<RejectedView[]>([])
  const [clockJump, setClockJump] = useState(0)
  const offsetRef = useRef<number | null>(null)
  /** Últimas medições do desvio do relógio, para diagnóstico. */
  const offsetLog = useRef<OffsetSample[]>([])
  const pendingSince = useRef<number | null>(null)
  const closingRef = useRef(false)
  const [closing,setClosing] = useState(false)
  const [closeError,setCloseError] = useState('')
  const [view, setView] = useState<'live' | 'lineup' | 'summary'>('live')
  const [postMatchOpen,setPostMatchOpen]=useState(false)
  const [scoutMode,setScoutMode]=useState<'quick'|'full'>(()=>window.matchMedia('(max-width: 760px)').matches?'quick':'full')
  const [clockToolsOpen,setClockToolsOpen]=useState(false)
  const [sector, setSector] = useState<SectorFilter>(() => {
    try { return (readMigrated(localStorage, `scouthouse_sector_${event.id}`, [`actionlog_sector_${event.id}`]) as SectorFilter) || 'ALL' } catch { return 'ALL' }
  })
  const [rosterAll, setRosterAll] = useState(false)
  const [subOut, setSubOut] = useState('')
  const [cardAthlete, setCardAthlete] = useState('')
  const [subIn, setSubIn] = useState('')
  const [historyOpen, setHistoryOpen] = useState(true)
  const [flash, setFlash] = useState('')
  const [toast, setToast] = useState('')
  const matchRef = useRef<MatchRow | null>(null)
  const userIdRef = useRef(user.id)
  userIdRef.current = user.id
  const eventRef = useRef(event)
  eventRef.current = event
  matchRef.current = match

  const serverNow = useCallback(() => Date.now() + offset, [offset])
  const serverIso = useCallback(() => new Date(Date.now() + offset).toISOString(), [offset])

  /* ---------- carregar e acompanhar ---------- */
  const refresh = useCallback(async () => {
    const current=matchRef.current
    if(!current||refreshRef.current)return
    refreshRef.current=true
    try {
      await outbox.refresh()
      const receiptIds=outbox.current().receipts.map(e=>e.id)
      const bundle=await fetchMatchBundle(current.id)
      if(matchRef.current?.id!==current.id)return
      const me=bundle.owners.find(o=>o.userId===userIdRef.current)
      const snapshot={bundle,storedAt:Date.now(),offset:offsetRef.current??0,sessionId:me?.sessionId??null}
      await outbox.saveSnapshot(snapshot,receiptIds)
      const display=outbox.overlay(snapshot)
      setOnline(true)
      setMatch(display.match);setPlayers(display.players)
      const mine=sectorRef.current
      const before=ownersRef.current.find(o=>o.scope===mine)
      const currentOwner=bundle.owners.find(o=>o.scope===mine)
      if(mine!=='ALL'&&before?.userId===userIdRef.current&&currentOwner&&currentOwner.userId!==userIdRef.current){
        setSector('ALL');setToast('Outro observador assumiu seu setor. Confirme o setor antes de registrar.')
      }
      ownersRef.current=bundle.owners;setOwners(bundle.owners);setParticipants(bundle.participants);setMySessionId(me?.sessionId??null)
      if(bundle.match.status==='finished')setView('summary')
      setServerEvents(bundle.events);setLoadedMatchId(bundle.match.id)
      const ids=new Set(bundle.events.map(e=>e.id))
      setLocalEvents(outbox.queuedEvents().filter(e=>!ids.has(e.id)))
      setLocalUndos(outbox.queuedUndos())
    }catch(e){
      setOnline(false)
      if(e instanceof OutboxError)setStorageError(e.message)
      if(e instanceof MatchReadError&&!e.temporary){setMySessionId(null);setToast('Acesso ou banco não confirmado. Registro bloqueado até atualização.')}
    }finally{refreshRef.current=false;syncQueueState()}
  },[outbox])

  function syncQueueState() {
    setPending(outbox.pendingCount());setStorageFull(!!outbox.fault());setStorageError(outbox.fault())
    setRejected(outbox.rejectedItems());setSealed(outbox.current().sealed)
    setLocalEvents(outbox.queuedEvents());setLocalUndos(outbox.queuedUndos())
  }
  useEffect(()=>outbox.subscribe(syncQueueState),[outbox])

  /** Remede o desvio do relógio contra o servidor. Falha de medição mantém o desvio anterior. */
  const remeasure = useCallback(async () => {
    const sample = await measureOffset()
    if (!sample) return
    const result = applySample(offsetRef.current, sample)
    offsetLog.current = [...offsetLog.current.slice(-19), sample]
    if (!result.accepted) return
    if (result.jumped && offsetRef.current !== null) setClockJump(result.offset - offsetRef.current)
    offsetRef.current = result.offset
    setOffset(result.offset)
  }, [])

  /** UI only confirms a tap after the transaction commits. Compound writes persist together. */
  async function persist(ops:QueueItem[]):Promise<boolean>{
    if(writeRef.current||closingRef.current){setToast('Aguarde a confirmação do registro anterior.');return false}
    writeRef.current=true;setWriting(true)
    try{await outbox.enqueue(ops);syncQueueState();return true}
    catch(e){setStorageError(e instanceof Error?e.message:String(e));setStorageFull(true);setToast('Registro NÃO salvo. Confira a mensagem e use a contingência.');return false}
    finally{writeRef.current=false;setWriting(false)}
  }

  useEffect(()=>{
    let alive=true
    ;(async()=>{
      try{
        await outbox.refresh()
        let row:MatchRow
        try{
          const [sample,opened]=await Promise.all([measureOffset(),openMatch(teamId,category,eventRef.current)])
          if(!alive)return
          if(sample){offsetRef.current=sample.offset;offsetLog.current=[sample];setOffset(sample.offset)}
          row=opened
        }catch(e){
          // A previously verified account/match/lineup can resume from local storage.
          const cached=outbox.current().snapshot
          if(!(e instanceof MatchReadError&&e.temporary)&&navigator.onLine)throw e
          if(!cached||Date.now()-cached.storedAt>12*60*60*1000||cached.bundle.match.teamId!==teamId||cached.bundle.match.calendarEventId!==event.id||cached.bundle.match.category!==category)
            throw e
          if(!alive)return
          const display=outbox.overlay(cached)
          setMatch(display.match);matchRef.current=display.match;setPlayers(display.players)
          setServerEvents(cached.bundle.events);setOwners(cached.bundle.owners);setParticipants(cached.bundle.participants);ownersRef.current=cached.bundle.owners
          setMySessionId(cached.sessionId);setOffset(cached.offset);offsetRef.current=cached.offset
          setLocalEvents(outbox.queuedEvents());setLocalUndos(outbox.queuedUndos())
          setLoadedMatchId(display.match.id);setOnline(false);syncQueueState()
          if(display.match.status==='finished')setView('summary')
          return
        }
        if(!row.commanderUserId&&!readOnly){
          const patch={commanderUserId:user.id,commanderName:user.name}
          if(await persist([updateMatch(row.id,patch,new Date(Date.now()+(offsetRef.current??0)).toISOString())]))row={...row,...patch}
        }
        setMatch(row);matchRef.current=row
        if(row.status==='finished')setView('summary')
        await refresh()
        if(alive&&!readOnly&&row.status!=='finished'){
          try{const claimed=await claimSector(row.id,sectorRef.current,user.name);if(alive)setMySessionId(claimed.sessionId)}
          catch(e){if(alive&&e instanceof SectorTakenError){setSector('ALL');setToast(e.message);try{const c=await claimSector(row.id,'ALL',user.name);if(alive)setMySessionId(c.sessionId)}catch{/* fail closed */}}}
          await refresh()
        }
        if(alive)syncQueueState()
      }catch(e){if(alive)setError(e instanceof Error?e.message:'Não foi possível abrir o jogo.')}
    })()
    return()=>{alive=false}
  },[teamId,category,event.id,user.id,user.name,readOnly,refresh,outbox])

  useEffect(() => {
    const poll = window.setInterval(() => void refresh(), POLL_MS)
    const flush = window.setInterval(() => { void outbox.refresh().then(()=>outbox.flushQueue()).then(syncQueueState).catch(syncQueueState) }, 3000)
    const tick = window.setInterval(() => setNow(Date.now()), 250)
    // o relógio do celular deriva durante o jogo: remede o desvio a cada minuto e a cada reconexão
    const clock = window.setInterval(() => void remeasure(), REMEASURE_MS)
    const back = () => { setOnline(true); void remeasure(); void outbox.flushQueue().then(() => refresh()) }
    const off = () => setOnline(false)
    window.addEventListener('online', back)
    window.addEventListener('offline', off)
    return () => { window.clearInterval(poll); window.clearInterval(flush); window.clearInterval(tick); window.clearInterval(clock); window.removeEventListener('online', back); window.removeEventListener('offline', off) }
  }, [refresh, remeasure, outbox])

  useEffect(() => { sectorRef.current = sector; try { localStorage.setItem(`scouthouse_sector_${event.id}`, sector) } catch { /* ignora */ } }, [sector, event.id])

  /**
   * Trocar de setor = assumir o setor no servidor (D-L). Quem só lê usa o filtro livremente.
   * Setor de outro observador: pergunta antes de tomar; os lances dele nesse setor passam a ser recusados.
   */
  async function chooseSector(next: SectorFilter) {
    if (next === sector || sealed || writing) return
    if (readOnly || !match || match.status === 'finished') { setSector(next); return }
    if (!online) { setToast('Sem conexão: não dá para trocar de setor agora.'); return }
    try {
      const claimed = await claimSector(match.id, next, user.name)
      setMySessionId(claimed.sessionId)
      setSector(next)
    } catch (e) {
      if (e instanceof SectorTakenError) {
        if (!window.confirm(`O setor ${sectorLabel(next)} está com ${e.holder}. Assumir mesmo assim? Os lances de ${e.holder} nesse setor deixam de ser aceitos.`)) return
        try {
          const claimed = await claimSector(match.id, next, user.name, true)
          setMySessionId(claimed.sessionId)
          setSector(next)
        } catch (err) { setToast(err instanceof Error ? err.message : 'Não foi possível trocar de setor.') }
      } else setToast('Não foi possível trocar de setor agora. Tente de novo.')
    }
    void refresh()
  }
  /** Dono do setor deste atleta, se for outra pessoa. */
  const lockedBy = (p: MatchPlayer) => (readOnly ? null : sectorOwnerFor(owners, p.sector, user.id))
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(t) }, [toast])

  /* ---------- derivados ---------- */
  const events = useMemo(() => {
    const ids = new Set(serverEvents.map((e) => e.id))
    return [...new Map([...serverEvents, ...localEvents.filter((e) => !ids.has(e.id))].map(e=>[e.id,e])).values()]
      .map((e) => (localUndos.has(e.id) && !e.deletedAt ? { ...e, deletedAt: localUndos.get(e.id) as string } : e))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }, [serverEvents, localEvents, localUndos])

  const isCommander = Boolean(match && match.commanderUserId === user.id)
  const seconds = match ? clockSeconds(match, now + offset) : 0
  const totals = useMemo(() => playerTotals(events), [events])
  const team = useMemo(() => collective(events), [events])
  const myEvents = useMemo(() => activeEvents(events).filter((e) => e.createdBy === user.id && (isPlayerAction(e.kind) || TEAM_ACTIONS.some((t) => t.kind === e.kind))), [events, user.id])
  const onField = players.filter((p) => p.onField)
  const visible = onField.filter((p) => sector === 'ALL' || p.sector === sector).sort(byNumber)
  if (pending > 0 && pendingSince.current === null) pendingSince.current = now
  if (pending === 0) pendingSince.current = null
  const showPending = !online || (pending > 0 && pendingSince.current !== null && now - pendingSince.current > 4000)
  const canRecord = Boolean(match && loadedMatchId===match.id && mySessionId && outbox.ready()) && !readOnly && match?.status !== 'finished' && !storageFull && !closing && !writing && !sealed
  const history = useMemo(() => activeEvents(events).filter((e) => e.kind !== 'period_start').sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [events])
  const wholeSecond = Math.floor(seconds)
  const liveMinutes = useMemo(() => {
    if (!match) return new Map<string, number>()
    const live = match.phase === 'first' || match.phase === 'second' ? { period: match.period, seconds: wholeSecond } : undefined
    return minutesPlayed(players, events, live)
    // recalcula a cada segundo do relógio, não a cada quadro
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, events, match?.phase, match?.period, Math.floor(wholeSecond / 15)])

  /** O "−" desfaz o último evento ainda válido daquela ação para aquele atleta, registrado por este celular. */
  const lastMine = (athleteId: string, kind: PlayerAction) => {
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const e = events[i]
      if (!e.deletedAt && (!e.status || e.status==='confirmado') && e.athleteId === athleteId && e.kind === kind && e.createdBy === user.id) return e
    }
    return null
  }
  const canUndo = (athleteId: string, kind: PlayerAction) => canRecord && lastMine(athleteId, kind) !== null

  /* ---------- ações ---------- */
  function stamp(): { period: Period; clockSeconds: number } {
    if (!match) return { period: 1, clockSeconds: 0 }
    if (match.phase === 'break') return { period: 2, clockSeconds: 0 }
    if (match.phase === 'done') return { period: 2, clockSeconds: seconds }
    return { period: match.period, clockSeconds: seconds }
  }

  function eventOp(kind:EventKind,athleteId:string|null,at=stamp(),identity?:{eventId:string;createdAt:string}){
    if(!match)return null
    return makeEvent({matchId:match.id,teamId,userId:user.id,userName:user.name,kind,athleteId,period:at.period,clockSeconds:at.clockSeconds,createdAt:identity?.createdAt??serverIso(),sessionId:mySessionId,eventId:identity?.eventId})
  }
  async function tap(kind:PlayerAction|TeamAction,athleteId:string|null,voiceCapture?:VoiceCapture):Promise<boolean>{
    if(!canRecord)return false
    if(voiceCapture&&(!sameVoiceScope(voiceCapture.stamp,currentVoiceStamp())||!athleteId||!voiceCapture.eligibleIds.includes(athleteId)))return false
    if(isPlayerAction(kind)){const player=onField.find(p=>p.athleteId===athleteId);if(!player||(sector!=='ALL'&&player.sector!==sector)||lockedBy(player)){setToast('Atleta indisponível para registro neste setor.');return false}}
    else if(!isCommander||athleteId!==null)return false
    const event=eventOp(kind,athleteId,voiceCapture?.stamp??stamp(),voiceCapture)
    if(!event||!await persist([event.op]))return false
    setLocalEvents(list=>[...list,event.event])
    const key=`${athleteId??'team'}:${kind}`;setFlash(key)
    window.setTimeout(()=>setFlash(f=>f===key?'':f),260)
    try{navigator.vibrate?.(12)}catch{/* sem vibração */}
    return true
  }


  // Voice commands are drafts scoped to the exact game, observer session, period and sector.
  // The manual and voice paths share the same durable queue; no new API or audio transfer.
  const voiceAllowed = !readOnly && (import.meta.env.DEV || import.meta.env.VITE_VOICE_PREVIEW === 'true' || import.meta.env.VITE_VOICE_BETA === 'true')
  const voiceEligible=visible.filter(p=>!lockedBy(p)).map(p=>p.athleteId)
  function currentVoiceStamp():VoiceStamp|null{
    if(!match||!mySessionId||!['first','second'].includes(match.phase)||match.status==='finished')return null
    return {matchId:match.id,sessionId:mySessionId,sector,period:match.period,clockSeconds:Math.floor(clockSeconds(match,Date.now()+offset))}
  }
  function captureVoice():VoiceCapture|null{
    const at=currentVoiceStamp()
    return at&&canRecord?{stamp:at,eventId:newEventId(),createdAt:serverIso(),roster:players.map(p=>({athleteId:p.athleteId,athleteName:p.athleteName,number:p.number})),eligibleIds:[...voiceEligible]}:null
  }

  /** Only undo the event actually displayed; never silently undo another observer's action. */
  async function undoSpecific(id:string) {
    if(!canRecord)return
    const target=myEvents.find(e=>e.id===id)
    if(!target||localUndos.has(id))return
    const at=serverIso()
    if(!await persist([undoEvent(target.id,at)]))return
    setLocalUndos(m=>new Map(m).set(target.id,at))
    setPending(outbox.pendingCount())
    setToast(`Desfeito: ${actionLabel(target.kind)}${target.athleteId?' · '+nameOf(target.athleteId):''}`)
    try{navigator.vibrate?.(8)}catch{/* sem vibração */}
  }
  function undoMine(){const last=myEvents[myEvents.length-1];if(last)undoSpecific(last.id)}
  function undoAction(athleteId:string,kind:PlayerAction){const last=lastMine(athleteId,kind);if(last)undoSpecific(last.id)}

  async function copyReport() {
    if (!match) return
    const text = "RESUMO DA TELA — PARA CONFERÊNCIA (não é o relatório pós-jogo verificado)\n" + reportText(match, players, events, clubName, event.date)
    try {
      await navigator.clipboard.writeText(text)
      setToast('Relatório copiado')
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      document.body.appendChild(area)
      area.select()
      try { document.execCommand('copy'); setToast('Relatório copiado') } catch { setToast('Não foi possível copiar') }
      area.remove()
    }
  }

  async function patchMatch(patch:MatchPatch,extra:QueueItem[]=[],newEvents:MatchEvent[]=[]):Promise<boolean>{
    if(!match||!canRecord||closingRef.current||match.status==='finished')return false
    const at=serverIso()
    if(!await persist([...extra,updateMatch(match.id,patch,at)]))return false
    setMatch(m=>m?{...m,...patch,updatedAt:at}:m)
    if(newEvents.length)setLocalEvents(list=>[...list,...newEvents])
    return true
  }

  const nameOf = (athleteId: string) => players.find((p) => p.athleteId === athleteId)?.athleteName ?? athletes.find((a) => a.id === athleteId)?.name ?? '—'
  function startPeriod(period:Period){
    if(!match||!isCommander)return
    if(period===1&&!players.some(p=>p.starter)){setToast('Monte a relação com pelo menos 1 titular');setView('lineup');return}
    const e=eventOp('period_start',null,{period,clockSeconds:0})
    if(e)void patchMatch({status:'live',phase:period===1?'first':'second',period,clockRunning:true,clockStartedAt:serverIso(),clockBaseSeconds:0},[e.op],[e.event])
  }
  function pause(){if(isCommander)void patchMatch({clockRunning:false,clockStartedAt:null,clockBaseSeconds:seconds})}
  function resume(){if(isCommander)void patchMatch({clockRunning:true,clockStartedAt:serverIso(),clockBaseSeconds:seconds})}
  function endPeriod(){
    if(!match||!isCommander)return
    const period=match.period
    if(!window.confirm(`Encerrar o ${period===1?'1º':'2º'} tempo em ${formatClock(seconds)}?`))return
    const e=eventOp('period_end',null,{period,clockSeconds:seconds})
    if(e)void patchMatch({phase:period===1?'break':'done',clockRunning:false,clockStartedAt:null,clockBaseSeconds:seconds},[e.op],[e.event])
  }
  function adjustClock(total:number){if(match&&isCommander)void patchMatch({clockBaseSeconds:Math.max(0,total),clockStartedAt:match.clockRunning?serverIso():null})}
  function resetClock(){if(match&&isCommander&&window.confirm('Zerar o cronômetro? As ações já registradas não mudam.'))void patchMatch({clockBaseSeconds:0,clockStartedAt:match.clockRunning?serverIso():null})}
  async function takeCommand(){if(readOnly||!online)return;if(!window.confirm('Assumir o comando do jogo?'))return;if(await patchMatch({commanderUserId:user.id,commanderName:user.name}))setToast('Você comanda o jogo')}

  /* ---------- disciplina ---------- */
  const cards = useMemo(() => {
    const map = new Map<string, { yellow: number; red: boolean }>()
    for (const e of activeEvents(withDerivedReds(events))) {
      if (!e.athleteId) continue
      const c = map.get(e.athleteId) ?? { yellow: 0, red: false }
      if (e.kind === 'cartao_amarelo') c.yellow += 1
      if (e.kind === 'cartao_vermelho' || e.kind === 'cartao_vermelho_2o_amarelo') c.red = true
      map.set(e.athleteId, c)
    }
    return map
  }, [events])

  async function giveCard(kind: 'cartao_amarelo' | 'cartao_vermelho' | 'impedimento', athleteId: string | null) {
    if (!match || !canRecord || !isCommander) return
    if (athleteId && cards.get(athleteId)?.red) { setToast('Atleta já expulso.'); return }
    const at = stamp()
    const e=eventOp(kind,athleteId,at);if(!e)return
    const secondYellow = kind === 'cartao_amarelo' && athleteId !== null && (cards.get(athleteId)?.yellow ?? 0) === 1
    const expelled = athleteId !== null && (kind === 'cartao_vermelho' || secondYellow)
    const next=expelled&&athleteId?players.map(p=>p.athleteId===athleteId?{...p,onField:false}:p):players
    if(!await persist(expelled?[e.op,saveLineup(match.id,teamId,next.filter(p=>p.athleteId===athleteId),serverIso())]:[e.op]))return
    setLocalEvents(list=>[...list,e.event]);setPlayers(next)
    const who = athleteId ? nameOf(athleteId) : 'sem atleta'
    setToast(`${minuteLabel(at.period, at.clockSeconds)} · ${secondYellow ? '2º amarelo, expulso: ' : kind === 'cartao_vermelho' ? 'vermelho: ' : kind === 'cartao_amarelo' ? 'amarelo: ' : 'impedimento: '}${who}`)
    setCardAthlete('')
  }

  /* ---------- substituição ---------- */
  async function substitute(outId: string, inId: string) {
    if (!match||!canRecord||!isCommander) return
    if (cards.get(outId)?.red || cards.get(inId)?.red) { setToast('Atleta expulso não participa de substituição.'); return }
    const at = stamp()
    const a=eventOp('sub_out',outId,at),b=eventOp('sub_in',inId,at);if(!a||!b)return
    const next = players.map((p) => (p.athleteId === outId ? { ...p, onField: false } : p.athleteId === inId ? { ...p, onField: true } : p))
    if(!await persist([a.op,b.op,saveLineup(match.id,teamId,next.filter(p=>p.athleteId===outId||p.athleteId===inId),serverIso())]))return
    setLocalEvents(list=>[...list,a.event,b.event]);setPlayers(next)
    setToast(`${minuteLabel(at.period, at.clockSeconds)} · sai ${nameOf(outId)}, entra ${nameOf(inId)}`)
  }

  /* ---------- relação ---------- */
  async function saveRelation(choices: Map<string, LineupPick>, savePositions: boolean) {
    if (!match || !canRecord || !isCommander || closingRef.current || match.status==='finished') return
    const started = match.phase !== 'pre'
    const kept: MatchPlayer[] = []
    for (const athlete of athletes) {
      const pick = choices.get(athlete.id)
      if (!pick || pick.choice === 'out') continue
      const existing = players.find((p) => p.athleteId === athlete.id)
      const starter = started ? Boolean(existing?.starter) : pick.choice === 'starter'
      kept.push({
        athleteId: athlete.id, athleteName: athlete.name, number: athlete.number, positions: athlete.positions, dominantFoot: athlete.dominantFoot,
        sector: pick.sector, starter, onField: started ? Boolean(existing?.onField) : starter, slot: pick.slot,
      })
    }
    if (!kept.some((p) => p.starter)) { setToast('Marque pelo menos 1 titular'); return }
    const removed = players.filter((p) => !kept.some((k) => k.athleteId === p.athleteId) && !(started && p.onField)).map((p) => p.athleteId)
    if (!await persist([saveLineup(match.id,teamId,kept,serverIso()),...(removed.length?[removeFromLineup(match.id,removed)]:[])]))return
    if (savePositions && onPositions) {
      const codes: Record<string, string> = {}
      for (const a of athletes) { const pick = choices.get(a.id); const code = pick?.slot ? slotPosition(pick.slot) : null; if (code && !a.positions.trim()) codes[a.id] = code }
      if (Object.keys(codes).length) onPositions(codes)
    }
    setPlayers(kept)
    setView('live')
    setToast(`Relação salva: ${kept.filter((p) => p.starter).length} titulares, ${kept.filter((p) => !p.starter).length} reservas`)
  }

  /* ---------- finalizar ---------- */
  async function finishMatch() {
    if (!match || !isCommander || readOnly || match.status==='finished' || closingRef.current || writeRef.current) return
    if(!online||storageFull||outbox.pendingCount()>0||outbox.rejectedItems().length>0){setToast('Antes de finalizar, sincronize os registros e resolva as recusas deste aparelho.');return}
    if (!window.confirm('Encerrar partida? O banco exige a confirmação dos demais observadores.'))return
    closingRef.current=true;setClosing(true);setCloseError('')
    try {
      await outbox.refresh();const flush=await outbox.flushQueue();await outbox.refresh()
      if(flush.failed || outbox.pendingCount()>0 || outbox.rejectedItems().length>0) throw new Error('Ainda há registros não sincronizados neste aparelho.')
      await outbox.seal()
      const fresh=await fetchCloseSnapshot(match.id)
      if(fresh.match.commanderUserId!==user.id) throw new Error('O comando mudou de aparelho. Atualize antes de encerrar.')
      if(fresh.match.status==='finished') {await refresh();setView('summary');return}
      const closeSeconds=clockSeconds(fresh.match, Date.now()+offset)
      const endId=fresh.match.phase==='first'||fresh.match.phase==='second'?newEventId():null
      const all=endId?[...fresh.events,{id:endId,kind:'period_end' as const,athleteId:null,period:fresh.match.period,clockSeconds:closeSeconds,createdBy:user.id,createdAt:serverIso(),deletedAt:null}]:fresh.events
      const sessions=buildSessions(fresh.match,fresh.players,all)
      const confirmed=await closeMatchAtomically(fresh,sessions,endId,closeSeconds)
      onSessions(confirmed)
      const closed:MatchRow={...fresh.match,status:'finished',phase:'done',clockRunning:false,clockStartedAt:null,clockBaseSeconds:closeSeconds,atomicCloseVersion:1};matchRef.current=closed;setMatch(closed)
      setPlayers(fresh.players);setServerEvents(all);setLoadedMatchId(fresh.match.id);setLocalEvents([]);setLocalUndos(new Map())
      setView('summary');setToast('Jogo e sessões confirmados pelo servidor.')
      await refresh();setPostMatchOpen(true)
    } catch (err) {
      setCloseError(err instanceof Error?err.message:'Encerramento não confirmado. Atualize antes de tentar novamente.')
      await refresh()
    } finally {if(matchRef.current?.status!=='finished')try{const check=await fetchCloseSnapshot(match.id);if(check.match.status!=='finished')await outbox.unseal()}catch{/* stay sealed until verified */}closingRef.current=false;setClosing(false);syncQueueState()}
  }

  function buildSessions(finalMatch:MatchRow,finalPlayers:MatchPlayer[],all: MatchEvent[]): SessionRecord[] {
    const minutes = minutesPlayed(finalPlayers, all)
    const byPlayer = playerTotals(all)
    const substitutions=new Set(activeEvents(all).filter(e=>e.kind==='sub_in').map(e=>e.athleteId))
    const createdAt = serverIso()
    return finalPlayers
      .filter((p) => p.starter || (minutes.get(p.athleteId) ?? 0) > 0 || byPlayer.has(p.athleteId) || substitutions.has(p.athleteId))
      .map((p) => {
        const { totals: game } = sessionTotals(byPlayer.get(p.athleteId) ?? emptyGame())
        return {
          id: `match-${finalMatch.id}-${p.athleteId}`,
          createdAt, updatedAt: createdAt, category, mode: 'game' as const,
          athleteId: p.athleteId, athleteName: p.athleteName, dominantFootSnapshot: p.dominantFoot,
          calendarDate: event.date, periodizationTag: event.mdTag || 'MD', eventTitle: event.title, eventId: event.id, eventType: 'Jogo' as const,
          stats: { game, finishing: Object.fromEntries(FINISHING_KEYS.map((k) => [k, 0])) as SessionRecord['stats']['finishing'] },
          minutesPlayed: roundMinutes(minutes.get(p.athleteId) ?? 0), matchId: finalMatch.id, schemaVersion: 2 as const,
        }
      })
  }

  async function changeObserverReady(ready:boolean){
    if(!match||!online||writeRef.current||closingRef.current||readOnly)return
    writeRef.current=true;setWriting(true)
    try{
      if(ready){await outbox.flushQueue();await outbox.refresh();await outbox.seal();await confirmObserver(match.id,true);setToast('Sincronização confirmada. Registro pausado.')}
      else{await confirmObserver(match.id,false);await outbox.unseal();setToast('Registro retomado.')}
      await refresh()
    }catch(e){setToast(e instanceof Error?e.message:String(e))}
    finally{writeRef.current=false;setWriting(false);syncQueueState()}
  }

  async function exportPending(){
    try{
      await outbox.refresh()
      const state=outbox.current()
      downloadBlob(`scout-pendencias-${event.id}.json`,new Blob([JSON.stringify({version:1,matchId:match?.id,pending:state.pending,rejected:state.rejected,receipts:state.receipts},null,2)],{type:'application/json'}))
      setToast('Cópia local exportada. Guarde em lugar seguro na comissão.')
    }catch(e){setToast(e instanceof Error?e.message:String(e))}
  }
  /* ---------- telas ---------- */
  if (error) {
    return <div className="live-shell"><div className="live-error"><AlertTriangle size={20} /><strong>Não foi possível abrir o jogo</strong><p>{error}</p><button className="secondary-button" onClick={onClose} type="button">Voltar</button></div></div>
  }
  if (!match) {
    return <div className="live-shell"><div className="live-loading">Abrindo o jogo…</div></div>
  }
  // A row saying finished does not prove its paginated events have loaded yet.
  // Never render or copy a false 0×0 report while the first bundle is pending.
  if (match.status==='finished' && loadedMatchId!==match.id) {
    return <div className="live-shell"><div className="live-loading" role="status">{online?'Carregando registros oficiais…':'Não foi possível carregar os registros oficiais. Confira a conexão.'}</div><button className="secondary-button" type="button" onClick={()=>void refresh()}>Tentar novamente</button><button className="secondary-button" type="button" onClick={onClose}>Voltar</button></div>
  }

  const scoreFor = team.goalsFor
  const scoreAgainst = team.goalsAgainst
  const running = match.clockRunning

  const lastOwn=myEvents[myEvents.length-1]??null
  const finishBlocked=closing||writing||!online||pending>0||storageFull||rejected.length>0||match.phase==='pre'||participants.some(o=>o.userId!==user.id&&!o.confirmedAt)
  const inPlay = match.phase === 'first' || match.phase === 'second'
  const periodText = inPlay ? (match.period === 1 ? '1ºT' : '2ºT') : PHASE_LABEL[match.phase]
  const filtered = (list: MatchPlayer[]) => list.filter((p) => sector === 'ALL' || p.sector === sector).sort(byTacticalOrder)
  const fieldList = filtered(onField)
  const benchList = filtered(players.filter((p) => !p.onField))
  const groups = GROUP_ORDER.map((g) => ({ group: g, list: fieldList.filter((p) => groupOf(p.positions) === g) })).filter((g) => g.list.length)

  return (
    <div className={`live-shell ${scoutMode==='quick'&&view==='live'?'quick-live':''}`}>
      <header className="live-bar">
        <div className="live-bar-top">
          <button className="icon-button" onClick={onClose} type="button" aria-label="Sair do jogo"><ChevronLeft size={18} /></button>
          <div className="live-score" aria-label={`Placar: ${clubName} ${scoreFor} a ${scoreAgainst} ${match.opponent}`}>
            <span className="live-team">{clubName || 'Nós'}</span>
            <strong>{scoreFor}<i>×</i>{scoreAgainst}</strong>
            <span className="live-team">{match.opponent || 'Adversário'}</span>
          </div>
          <div className={`live-clock big ${running ? 'running' : inPlay ? 'paused' : ''}`} role="timer" aria-live="off" aria-label={`${periodText} ${formatClock(seconds)}${inPlay && !running ? ', pausado' : ''}`}>
            <small>{periodText}{inPlay && !running ? ' · pausado' : ''}</small>
            <strong>{formatClock(seconds)}</strong>
          </div>
        </div>
        {isCommander && match.status !== 'finished' && view === 'live' && (
          <div className="clock-controls" aria-label="Controles do cronômetro">
            {match.phase === 'pre' && <button className="primary-button" onClick={() => startPeriod(1)} type="button"><Play size={16} /> Iniciar 1ºT</button>}
            {match.phase === 'break' && <button className="primary-button" onClick={() => startPeriod(2)} type="button"><Play size={16} /> Iniciar 2ºT</button>}
            {inPlay && (running
              ? <button className="secondary-button" onClick={pause} type="button"><Pause size={16} /> Pausar</button>
              : <button className="primary-button" onClick={resume} type="button"><Play size={16} /> Retomar</button>)}
            {inPlay && scoutMode==='quick' && <button className="secondary-button live-clock-options" onClick={()=>setClockToolsOpen(v=>!v)} type="button" aria-expanded={clockToolsOpen}>{clockToolsOpen?'Ocultar opções':'Opções do relógio'}</button>}
            {inPlay && (scoutMode==='full'||clockToolsOpen) && <button className="secondary-button" onClick={endPeriod} type="button"><Square size={13} /> Encerrar {match.period === 1 ? '1ºT' : '2ºT'}</button>}
            {inPlay && (scoutMode==='full'||clockToolsOpen) && <ClockAdjust seconds={seconds} onSave={adjustClock} onReset={resetClock} />}
          </div>
        )}
        <div className="live-bar-meta">
          <span className="mobile-live-role">{isCommander?"Comandante":readOnly?"Somente leitura":"Observador"}</span>
          {isCommander ? <span className="live-command me"><Crown size={13} /> Você comanda</span> : <span className="live-command"><Crown size={13} /> Comando: {match.commanderName || '—'}</span>}
          {!isCommander && !readOnly && match.status !== 'finished' && <button className="link-button" onClick={takeCommand} type="button">Assumir comando</button>}
          {showPending && <span className="live-pending"><CloudOff size={13} /> {pending > 0 ? `${pending} aguardando envio` : 'sem conexão'}</span>}
          <ThemeToggle />
        </div>
        {!readOnly&&match.status!=='finished'&&<div className={'mobile-sync-strip '+(storageFull||rejected.length?'has-error':pending||!online?'has-pending':'')} role="status">{storageFull||rejected.length?<AlertTriangle size={15}/>:pending||!online?<CloudOff size={15}/>:<Check size={15}/>}<span>{storageFull?'Armazenamento local indisponível':rejected.length?rejected.length+' registro(s) recusado(s) · confira abaixo':pending?pending+' registro(s) na fila · ainda não confirmados':!online?'Sem conexão · registros locais':writing?'Gravando neste aparelho…':sealed?'Registro pausado para confirmação':'Sem pendências locais'}</span></div>}
      </header>

      {closeError && <div role="alert" className="live-alert error"><AlertTriangle size={18}/><div><strong>Encerramento não confirmado</strong><p>{closeError}</p><button className="link-button" onClick={()=>{setCloseError('');void refresh()}} type="button">Atualizar e conferir</button></div></div>}
      {closing && <div role="status" className="live-alert"><strong>Confirmando o fechamento no servidor… Não feche esta tela.</strong></div>}
      {events.some(e=>e.status==='revisao'||e.status==='duplicata_suspeita') && <div role="alert" className="live-alert warn"><AlertTriangle size={18}/><div><strong>Registros aguardando revisão</strong><p>Não entram nos números oficiais. Os dados permanecem no servidor para conferência.</p><ul>{events.filter(e=>e.status==='revisao'||e.status==='duplicata_suspeita').map(e=><li key={e.id}>{minuteLabel(e.period,e.clockSeconds)} · {actionLabel(e.kind)} · {e.athleteId?nameOf(e.athleteId):'Equipe'} · {e.createdByName||'Observador'}</li>)}</ul></div></div>}
      {storageFull && (
        <div className="live-alert error" role="alert">
          <AlertTriangle size={18} />
          <div>
            <strong>Armazenamento local indisponível</strong><p>{storageError}</p>
            <p>{pending} {pending === 1 ? 'registro aguarda' : 'registros aguardam'} envio. Novos registros estão bloqueados para não perder nenhum. Conecte à internet e espere a fila esvaziar.</p>
          </div>
        </div>
      )}
      {rejected.length > 0 && (
        <div className="live-alert warn" role="alert">
          <AlertTriangle size={18} />
          <div>
            <strong>{rejected.length} {rejected.length === 1 ? 'registro recusado' : 'registros recusados'} pelo servidor</strong>
            <p>Não entraram no jogo. Continuam guardados neste aparelho até você reenviar ou descartar.</p>
            <ul className="live-rejected">
              {rejected.map((r) => (
                <li key={`${r.id}-${r.at}`}>
                  <span><b>{r.event ? `${actionLabel(r.event.kind)}${r.event.athleteId ? ` · ${nameOf(r.event.athleteId)}` : ''} · ${minuteLabel(r.event.period, r.event.clockSeconds)}` : r.label}</b><small>Motivo: {r.reason}</small></span>
                  <button className="link-button" onClick={() => { void outbox.retryRejected(r.id).then(syncQueueState).catch(syncQueueState) }} type="button">Tentar de novo</button>
                  <button className="link-button danger" onClick={() => { if (window.confirm('Descartar este registro de vez? Ele não entra no jogo.')) { void outbox.discardRejected(r.id).then(syncQueueState).catch(syncQueueState) } }} type="button">Descartar</button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {clockJump !== 0 && (
        <p className="live-note"><AlertTriangle size={15} /> O relógio deste aparelho mudou {Math.abs(Math.round(clockJump / 1000))} s em relação ao servidor. Os horários seguem corrigidos pelo servidor. <button className="link-button" onClick={() => setClockJump(0)} type="button">Entendi</button></p>
      )}

      {!readOnly && match.status!=='finished' && <section className="live-note live-safety" aria-label="Segurança do registro">
        <div className="live-safety-main" role="status">
          <span className="live-safety-state"><span className="live-safety-dot"/>{writing?'Gravando no aparelho…':sealed?'Registro pausado para confirmação.':'Gravação local antes do envio'}</span>
          {isCommander&&<span className="live-safety-observers">{participants.filter(o=>o.userId!==user.id&&o.confirmedAt).length}/{participants.filter(o=>o.userId!==user.id).length} observadores confirmados</span>}
        </div>
        {!offlineShell&&<div className="live-safety-warning" role="status"><AlertTriangle size={14}/><span>Retomada após recarga ainda não preparada neste navegador.</span></div>}
        <div className="live-safety-actions">
          {persistentStorage===false&&<button className="secondary-button compact" type="button" onClick={async()=>{try{const ok=await navigator.storage.persist();setPersistentStorage(ok);if(!ok)setToast('O navegador não garantiu retenção. Não limpe os dados e exporte as pendências.')}catch{setToast('Retenção persistente não disponível.')}}}>Proteger dados locais</button>}
          {(pending>0||rejected.length>0)&&<button className="secondary-button compact" onClick={()=>void exportPending()} type="button">Exportar pendências</button>}
          {!isCommander && <><button type="button" className="secondary-button compact" disabled={writing||!online||pending>0||rejected.length>0||storageFull} onClick={()=>void changeObserverReady(true)}>Confirmar sincronização</button>{sealed&&<button type="button" className="secondary-button compact" disabled={writing||!online} onClick={()=>void changeObserverReady(false)}>Retomar registro</button>}</>}
          {isCommander&&sealed&&<button className="secondary-button compact" disabled={!online||writing||closing} onClick={async()=>{try{const check=await fetchCloseSnapshot(match.id);if(check.match.status!=='finished')await outbox.unseal();await refresh()}catch{setToast('Não foi possível confirmar o estado do jogo.')}}}>Retomar após conferência</button>}
        </div>
      </section>}
      {readOnly && <p className="live-note">Seu acesso é só de leitura: você acompanha, mas não registra ações.</p>}

      {view === 'lineup' && isCommander && (
        <LineupBoard loadLast={() => (match ? fetchLastLineup(teamId, category, match.id) : Promise.resolve([]))} athletes={athletes} players={players} started={match.phase !== 'pre'} onSave={saveRelation} onCancel={() => setView('live')} />
      )}

      {view === 'summary' && (
        <>
          {match.status==='finished'&&match.atomicCloseVersion===1&&!readOnly&&<section className="summary"><button className="primary-button" type="button" onClick={()=>setPostMatchOpen(true)}>Abrir relatório pós-jogo</button><p className="live-note">Relatório da comissão: lances confirmados, destaques, tabela individual e PDF. Requer leitura atual do servidor.</p></section>}
          {postMatchOpen&&<PostMatchReport match={match} clubName={clubName} onClose={()=>setPostMatchOpen(false)}/>}
          <MatchSummary match={match} players={players} events={events} clubName={clubName} currentSeconds={seconds} onCopy={()=>void copyReport()} onBack={match.status === 'finished' ? onClose : () => setView('live')} finished={match.status === 'finished'} />
        </>
      )}

      {view === 'live' && <>
        <div className="live-modes"><div className="live-mode-choice" role="group" aria-label="Modo de operação"><button type="button" aria-pressed={scoutMode==='quick'} onClick={()=>setScoutMode('quick')}>Registro rápido</button><button type="button" aria-pressed={scoutMode==='full'} onClick={()=>setScoutMode('full')}>Painel completo</button></div>
        <span role="status" className={'live-sync-state '+(rejected.length?'rejected':!online||pending?'pending':'')}>{rejected.length?`${rejected.length} recusado(s)`:!online?`Sem conexão · ${pending} na fila`:pending?`${pending} aguardando envio`:'Sem pendências locais'}</span></div>
        <div className={`live-grid ${scoutMode==='quick'?'quick-mode':''}`}>
          <aside className="live-col live-col-left">
            <section className="panel roster-panel" aria-label="Elenco do jogo">
              <div className="panel-head"><strong>Elenco</strong><small>{onField.length} em campo · {players.length} na relação</small>{isCommander && <button className="secondary-button compact" onClick={() => setView('lineup')} type="button"><Users size={14} /> Relação</button>}</div>
              <div className="seg roster-seg" role="tablist">
                <button role="tab" aria-selected={!rosterAll} className={!rosterAll ? 'on' : ''} onClick={() => setRosterAll(false)} type="button">Em campo ({onField.length})</button>
                <button role="tab" aria-selected={rosterAll} className={rosterAll ? 'on' : ''} onClick={() => setRosterAll(true)} type="button">Todos ({players.length})</button>
              </div>
              <ul className="roster-list">
                {(rosterAll ? [...players] : onField).sort(byTacticalOrder).map((p) => (
                  <li key={p.athleteId} className={p.onField ? 'on' : ''}><span className="live-number">{p.number || '—'}</span><strong>{p.athleteName}</strong><small>{primaryPosition(p.positions) ?? '—'}</small>{p.onField && <Check size={14} aria-label="em campo" />}</li>
                ))}
              </ul>
            </section>
          </aside>

          <main className="live-col live-col-center">
            <div className="sector-chips" role="tablist" aria-label="Filtrar por setor">
              {[{ id: 'ALL' as const, label: 'Todos' }, ...SECTORS].map((s) => (
                <button key={s.id} role="tab" aria-selected={sector === s.id} className={sector === s.id ? 'active' : ''} onClick={() => void chooseSector(s.id)} type="button">
                  {s.label}<b>{s.id === 'ALL' ? onField.length : onField.filter((p) => p.sector === s.id).length}</b>
                  {s.id !== 'ALL' && (() => { const o = owners.find((x) => x.scope === s.id); return o ? <small className="sector-owner">{o.userId === user.id ? 'você' : o.userName || 'ocupado'}</small> : null })()}
                </button>
              ))}
            </div>

            {voiceAllowed&&match.status!=='finished'&&players.length>0&&<LiveVoice key={match.id} capture={captureVoice} current={currentVoiceStamp()} eligible={voiceEligible} canRecord={canRecord} onConfirm={(action,athleteId,at)=>tap(action,athleteId,at)}/>}

            {players.length === 0 ? (
              <div className="live-empty">{isCommander ? <><p>Relação ainda não montada. Você pode montar agora ou depois; ela só é exigida para iniciar o cronômetro.</p><button className="primary-button" onClick={() => setView('lineup')} type="button"><Users size={16} /> Montar relação</button></> : <p>Aguardando o comando montar a relação. A tela atualiza sozinha.</p>}</div>
            ) : fieldList.length === 0 ? (
              <div className="live-empty"><p>Nenhum atleta em campo neste setor.</p></div>
            ) : scoutMode==='quick' ? (
              <QuickScout key={sector} players={visible} totals={totals} lockedBy={p=>{const owner=lockedBy(p);return owner?owner.userName||'outro observador':null}} canRecord={canRecord} canUndo={canRecord} latestOwn={lastOwn} lastLabel={lastOwn?.athleteId?nameOf(lastOwn.athleteId):'Equipe'} flash={flash} commander={isCommander} team={team} onAction={tap} onUndo={undoSpecific} onLineup={()=>setView('lineup')}/>
            ) : (
              <div className="live-players">
                {groups.map(({ group, list }) => (
                  <section key={group} className="pos-group" aria-label={group}>
                    <h3 className="pos-title">{group}</h3>
                    {list.map((p) => <PlayerCard key={p.athleteId} player={p} totals={totals.get(p.athleteId)} minutes={liveMinutes.get(p.athleteId) ?? 0} canRecord={canRecord && !lockedBy(p)} lockedBy={lockedBy(p)?.userName} flash={flash} canUndo={(kind) => canUndo(p.athleteId, kind)} onPlus={(kind) => tap(kind, p.athleteId)} onMinus={(kind) => undoAction(p.athleteId, kind)} />)}
                  </section>
                ))}
              </div>
            )}

            {scoutMode==='full' && benchList.length > 0 && (
              <details className="bench">
                <summary>Reservas <b>{benchList.length}</b></summary>
                <div className="live-players">
                  {benchList.map((p) => <PlayerCard key={p.athleteId} player={p} totals={totals.get(p.athleteId)} minutes={liveMinutes.get(p.athleteId) ?? 0} canRecord={false} flash="" canUndo={() => false} onPlus={() => {}} onMinus={() => {}} />)}
                </div>
              </details>
            )}

            {scoutMode==='quick'&&<section className="panel mobile-quick-history" aria-label="Últimos lances"><div className="panel-head"><strong>Linha do tempo</strong><small>{history.length} eventos</small></div>{history.length?<ol>{history.slice(0,6).map(e=><li key={e.id}><time>{minuteLabel(e.period,e.clockSeconds)}</time><div><strong>{actionLabel(e.kind)}</strong><small>{e.athleteId?nameOf(e.athleteId):'Equipe'} · {e.createdBy===user.id?'Você':e.createdByName||'Observador'}</small></div><span className={serverEvents.some(s=>s.id===e.id)?'event-synced':'event-pending'}>{serverEvents.some(s=>s.id===e.id)?'Servidor':'Na fila'}</span></li>)}</ol>:<p className="live-muted">Nenhum lance registrado.</p>}</section>}
            <section className="panel stats-panel order-stats" aria-label="Estatísticas da partida">
              <div className="panel-head"><strong>Estatísticas da partida</strong></div>
              <StatsTable events={events} />
            </section>
          </main>

          <aside className="live-col live-col-right">
            <section className="panel order-team" aria-label="Ações coletivas">
              <div className="panel-head"><strong>Ações coletivas</strong><small>equipe</small></div>
              <div className="live-team-actions">
                {TEAM_ACTIONS.map((a) => {
                  const value = a.kind === 'corner_for' ? team.cornersFor : a.kind === 'corner_against' ? team.cornersAgainst : team.goalsAgainst
                  const label = a.kind === 'corner_for' ? 'Escanteio a favor' : a.kind === 'corner_against' ? 'Escanteio contra' : 'Gol sofrido'
                  return isCommander && canRecord
                    ? <button key={a.kind} className={`team-action ${a.kind} ${flash === `team:${a.kind}` ? 'flash' : ''}`} onClick={() => tap(a.kind, null)} type="button" aria-label={`${label}: registrar`}><span>{label}</span><b>{value}</b></button>
                    : <div key={a.kind} className={`team-action ${a.kind} readonly`}><span>{label}</span><b>{value}</b></div>
                })}
              </div>
              {!isCommander && <p className="live-muted">Escanteios e gol sofrido: só o comando registra.</p>}
            </section>

            {isCommander && match.status !== 'finished' && (
              <section className="panel order-discipline" aria-label="Disciplina">
                <div className="panel-head"><strong>Disciplina</strong><small>{match.phase === 'pre' ? 'depois do início' : minuteLabel(stamp().period, stamp().clockSeconds)}</small></div>
                <label><span>Atleta</span><select className="chip-select" value={cardAthlete} onChange={(e) => setCardAthlete(e.target.value)}><option value="">Selecione</option>{[...onField].sort(byTacticalOrder).map((p) => <option key={p.athleteId} value={p.athleteId}>{p.number ? `${p.number} · ` : ''}{p.athleteName}{(cards.get(p.athleteId)?.yellow ?? 0) > 0 ? ' 🟨' : ''}</option>)}</select></label>
                <div className="discipline-actions">
                  <button className="secondary-button" disabled={!cardAthlete || match.phase === 'pre' || !canRecord} onClick={() => giveCard('cartao_amarelo', cardAthlete)} type="button">Amarelo</button>
                  <button className="secondary-button" disabled={!cardAthlete || match.phase === 'pre' || !canRecord} onClick={() => giveCard('cartao_vermelho', cardAthlete)} type="button">Vermelho</button>
                  <button className="secondary-button" disabled={!cardAthlete || match.phase === 'pre' || !canRecord} onClick={() => giveCard('impedimento', cardAthlete)} type="button">Impedimento</button>
                  <button className="secondary-button" disabled={match.phase === 'pre' || !canRecord} onClick={() => giveCard('impedimento', null)} type="button">Impedimento (sem atleta)</button>
                </div>
                <p className="live-muted">2º amarelo do mesmo atleta vira vermelho sozinho. Atleta expulso sai de campo e não volta.</p>
              </section>
            )}

            {isCommander && match.status !== 'finished' && (
              <section className="panel order-subs" aria-label="Substituições">
                <div className="panel-head"><strong>Substituições</strong><small>{match.phase === 'pre' ? 'depois do início' : minuteLabel(stamp().period, stamp().clockSeconds)}</small><button className="secondary-button compact" onClick={() => setView('lineup')} type="button"><Users size={14} /> Relação</button></div>
                <div className="sub-inline">
                  <label><span>Sai do campo</span><select className="chip-select" value={subOut} onChange={(e) => setSubOut(e.target.value)}><option value="">Selecione</option>{[...onField].sort(byTacticalOrder).map((p) => <option key={p.athleteId} value={p.athleteId}>{p.number ? `${p.number} · ` : ''}{p.athleteName}</option>)}</select></label>
                  <label><span>Entra em campo</span><select className="chip-select" value={subIn} onChange={(e) => setSubIn(e.target.value)}><option value="">Selecione</option>{players.filter((p) => !p.onField && !cards.get(p.athleteId)?.red).sort(byTacticalOrder).map((p) => <option key={p.athleteId} value={p.athleteId}>{p.number ? `${p.number} · ` : ''}{p.athleteName}</option>)}</select></label>
                </div>
                <button className="primary-button full-button" disabled={!subOut || !subIn || match.phase === 'pre'} onClick={() => { substitute(subOut, subIn); setSubOut(''); setSubIn('') }} type="button"><ArrowLeftRight size={16} /> Registrar substituição</button>
              </section>
            )}

            <section className="panel order-history" aria-label="Histórico de eventos">
              <div className="panel-head"><strong>Histórico de eventos</strong><small>{history.length}</small><button className="secondary-button compact" onClick={() => setHistoryOpen((v) => !v)} type="button">{historyOpen ? 'Ocultar' : 'Mostrar'}</button></div>
              {historyOpen && (history.length === 0 ? <p className="live-muted">Nenhum evento ainda.</p> : (
                <ol className="timeline">{history.slice(0, 80).map((e) => <li key={e.id} className={e.createdBy === user.id ? 'mine' : ''}><span>{minuteLabel(e.period, e.clockSeconds)}</span><strong>{actionLabel(e.kind)}</strong><small>{e.athleteId ? nameOf(e.athleteId) : 'Equipe'}{e.createdByName ? ` · ${e.createdBy === user.id ? 'você' : e.createdByName}` : ''}</small></li>)}</ol>
              ))}
            </section>
          </aside>
        </div>
      </>}

      {view === 'live' && (
        <footer className="live-footer">
          <button onClick={undoMine} disabled={!myEvents.length || !canRecord} type="button" aria-label={lastOwn?`Desfazer meu último: ${actionLabel(lastOwn.kind)} · ${lastOwn.athleteId?nameOf(lastOwn.athleteId):'Equipe'}`:'Desfazer meu último'}><Undo2 size={16} /><span>Desfazer meu último</span></button>
          <button onClick={() => setView('summary')} type="button"><Flag size={16} /><span>Resumo</span></button>
          <button onClick={() => void copyReport()} type="button"><Copy size={16} /><span>Copiar relatório</span></button>
          {isCommander && match.status !== 'finished' && <button className="finish" disabled={finishBlocked} title={finishBlocked?'Sincronize os registros e resolva recusas antes de finalizar':undefined} onClick={() => void finishMatch()} type="button"><Check size={16} /><span>{closing?'Confirmando…':finishBlocked?'Aguarde sincronização':'Finalizar partida'}</span></button>}
          {match.status === 'finished' && <button onClick={() => setView('summary')} type="button"><Check size={16} /><span>Jogo finalizado</span></button>}
        </footer>
      )}

      {toast && <div className="toast live-toast"><Check size={16} /> {toast}</div>}
    </div>
  )
}

const byNumber = (a: MatchPlayer, b: MatchPlayer) => (Number(a.number) || 999) - (Number(b.number) || 999) || a.athleteName.localeCompare(b.athleteName)
const emptyGame = () => Object.fromEntries(GAME_KEYS.map((k) => [k, 0])) as SessionRecord['stats']['game']

/* ---------- relação ---------- */
/* ---------- resumo ---------- */
// Preserve exclusive event buttons, but display the same official inclusive metrics as scout_sessions.
const REPORT_ACTIONS = PLAYER_ACTIONS.map((a) => a.kind === 'shot' ? { ...a, label: 'Finalizações (total)', short: 'Fin.' } :
  a.kind === 'shot_on_target' ? { ...a, label: 'No gol (inclui gols)', short: 'No gol' } : a)
function MatchSummary({ match, players, events, clubName, finished, currentSeconds, onCopy, onBack }: { match: MatchRow; players: MatchPlayer[]; events: MatchEvent[]; clubName: string; finished: boolean; currentSeconds:number; onCopy:()=>void; onBack: () => void }) {
  const live = match.phase === 'first' || match.phase === 'second' ? { period: match.period, seconds: currentSeconds } : undefined
  const minutes = minutesPlayed(players, events, live)
  const first = reportCollective(events, 1)
  const second = reportCollective(events, 2)
  const total = reportCollective(events)
  const byPlayer = reportPlayerTotals(events)
  const rows = players.filter((p) => (minutes.get(p.athleteId) ?? 0) > 0 || byPlayer.has(p.athleteId)).sort(byTacticalOrder)
  const rawByPlayer = playerTotals(events)
  const warnings = rows.flatMap((p) => sessionTotals(rawByPlayer.get(p.athleteId) ?? emptyGame()).warnings.map((w) => `${p.athleteName}: ${w}`))
  const lines: Array<[string, (c: ReturnType<typeof collective>) => number]> = [
    ...GAME_KEYS.map((k) => [GAME_LABELS[k], (c: ReturnType<typeof collective>) => c[k]] as [string, (c: ReturnType<typeof collective>) => number]),
    ['Escanteios a favor', (c) => c.cornersFor], ['Escanteios contra', (c) => c.cornersAgainst], ['Gols sofridos', (c) => c.goalsAgainst],
  ]
  const timeline = activeEvents(events).filter((e) => e.kind !== 'period_start').sort((a, b) => a.period - b.period || a.clockSeconds - b.clockSeconds)
  return (
    <section className="summary">
      <div className="lineup-head"><div><strong>{finished ? 'Resumo do jogo' : 'Resumo parcial'}</strong><small>{clubName || 'Nós'} {total.goalsFor} × {total.goalsAgainst} {match.opponent}</small></div><button className="secondary-button compact" onClick={onBack} type="button">{finished ? 'Fechar' : 'Voltar ao jogo'}</button></div>
      <div className="quick-summary-overview"><div><small>Placar</small><strong>{total.goalsFor} × {total.goalsAgainst}</strong></div><div><small>Passes certos</small><strong>{total.accuratePasses}</strong></div><div><small>No gol (inclui gols)</small><strong>{total.shotsOnTarget}</strong></div></div>
      <button className="secondary-button" type="button" onClick={onCopy}><Copy size={16}/> {finished?'Copiar resumo da tela':'Copiar relatório parcial'}</button>
      {finished && (match.atomicCloseVersion===1?<p className="live-note ok"><Check size={14}/> Fechamento e sessões confirmados no servidor. Registros em revisão não entram nos números oficiais.</p>:<p className="live-note warn">Fechamento anterior: confira se as sessões aparecem no desempenho do evento antes de usar o relatório.</p>)}
      {warnings.length > 0 && <div className="live-note warn"><AlertTriangle size={14} /><div><strong>Conferir o registro (não bloqueia):</strong>{warnings.map((w) => <span key={w}>{w}</span>)}<small>Os números foram salvos como registrados; o sistema não completa o que faltou. Se faltou marcar a finalização, corrija a sessão do atleta em Números. Enquanto isso, o aproveitamento dele neste jogo fica sem valor.</small></div></div>}
      <p className="live-note">Finalizações no alvo incluem os gols. O total reúne finalizações para fora e no alvo, contando cada gol uma única vez.</p>
      <h4>Coletivo</h4>
      <div className="table-wrap"><table className="perf-table summary-table"><thead><tr><th>Ação</th><th>1ºT</th><th>2ºT</th><th>Total</th></tr></thead><tbody>
        {lines.map(([label, get]) => <tr key={label}><td>{label}</td><td>{get(first)}</td><td>{get(second)}</td><td><strong>{get(total)}</strong></td></tr>)}
      </tbody></table></div>
      <h4>Por atleta</h4>
      <div className="table-wrap"><table className="perf-table summary-table"><thead><tr><th>Atleta</th><th>Min</th>{REPORT_ACTIONS.map((a) => <th key={a.kind} title={a.label}>{a.short}</th>)}</tr></thead><tbody>
        {rows.map((p) => { const t = byPlayer.get(p.athleteId); return <tr key={p.athleteId}><td><strong>{p.number ? `${p.number} · ` : ''}{p.athleteName}</strong></td><td>{roundMinutes(minutes.get(p.athleteId) ?? 0)}'</td>{REPORT_ACTIONS.map((a) => <td key={a.kind}>{t ? t[a.metric] : 0}</td>)}</tr> })}
      </tbody></table></div>
      <h4>Lance a lance</h4>
      <ol className="timeline">{timeline.map((e) => <li key={e.id}><span>{minuteLabel(e.period, e.clockSeconds)}</span><strong>{actionLabel(e.kind)}</strong><small>{e.athleteId ? players.find((p) => p.athleteId === e.athleteId)?.athleteName ?? '' : 'Time'}{e.createdByName ? ` · por ${e.createdByName}` : ''}</small></li>)}</ol>
    </section>
  )
}

/* ---------- cartão do atleta ---------- */
function PlayerCard({ player, totals, minutes, canRecord, lockedBy, flash, canUndo, onPlus, onMinus }: {
  player: MatchPlayer; totals: ReturnType<typeof playerTotals> extends Map<string, infer T> ? T | undefined : never; minutes: number; canRecord: boolean; lockedBy?: string; flash: string
  canUndo: (kind: PlayerAction) => boolean; onPlus: (kind: PlayerAction) => void; onMinus: (kind: PlayerAction) => void
}) {
  const code = primaryPosition(player.positions)
  return (
    <article className={`live-player ${player.onField ? '' : 'benched'} ${lockedBy !== undefined ? 'locked' : ''}`}>
      <header>
        <span className="live-number">{player.number || '—'}</span>
        <strong>{player.athleteName}</strong>
        <small className="pos-code">{code ?? 'sem posição'}</small>
        <b className="live-min" title="Minutos jogados">{roundMinutes(minutes)}'</b>
      </header>
      {lockedBy !== undefined && <p className="live-locked">Setor de {lockedBy || 'outro observador'}: só ele registra este atleta.</p>}
      <div className="act-grid">
        {PLAYER_ACTIONS.map((a) => {
          const value = totals ? totals[a.metric] : 0
          return (
            <div key={a.kind} className={`act tone-${a.tone} ${flash === `${player.athleteId}:${a.kind}` ? 'flash' : ''}`}>
              <button className="act-minus" onClick={() => onMinus(a.kind)} disabled={!canUndo(a.kind)} type="button" aria-label={`Desfazer ${a.label}: ${player.athleteName}`}><Minus size={15} /></button>
              <button className="act-plus" onClick={() => onPlus(a.kind)} disabled={!canRecord} type="button" aria-label={`${a.label}: ${player.athleteName}`}>
                <span className="act-label"><span className="full">{a.label}</span><span className="short">{a.short}</span></span>
                <b className="act-value">{value}</b>
                <i className="act-icon" aria-hidden="true"><Plus size={15} /></i>
              </button>
            </div>
          )
        })}
      </div>
    </article>
  )
}

/* ---------- ajuste do cronômetro, em linha ---------- */
function ClockAdjust({ seconds, onSave, onReset }: { seconds: number; onSave: (total: number) => void; onReset: () => void }) {
  const [min, setMin] = useState('')
  const [sec, setSec] = useState('')
  const dirty = min !== '' || sec !== ''
  const save = () => {
    const m = min === '' ? Math.floor(seconds / 60) : Number(min) || 0
    const s = sec === '' ? seconds % 60 : Math.min(59, Number(sec) || 0)
    onSave(m * 60 + s)
    setMin('')
    setSec('')
  }
  return (
    <div className="clock-adjust">
      <label><span>Min</span><input inputMode="numeric" value={min} placeholder={String(Math.floor(seconds / 60))} onChange={(e) => setMin(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-label="Minutos" /></label>
      <label><span>Seg</span><input inputMode="numeric" value={sec} placeholder={String(seconds % 60).padStart(2, '0')} onChange={(e) => setSec(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label="Segundos" /></label>
      <button className="icon-button" onClick={save} disabled={!dirty} type="button" aria-label="Confirmar ajuste do cronômetro"><Check size={16} /></button>
      <button className="icon-button" onClick={onReset} type="button" aria-label="Zerar cronômetro"><RotateCcw size={15} /></button>
    </div>
  )
}

/* ---------- tabela 1ºT | 2ºT | Total ---------- */
function StatsTable({ events }: { events: MatchEvent[] }) {
  const first = collective(events, 1)
  const second = collective(events, 2)
  const total = collective(events)
  type C = ReturnType<typeof collective>
  const lines: Array<[string, (c: C) => number]> = [
    ...PLAYER_ACTIONS.map((a) => [a.kind === 'shot_on_target' ? 'Finalização no gol (sem gol)' : a.label, (c: C) => c[a.metric]] as [string, (c: C) => number]),
    ['Escanteio a favor', (c) => c.cornersFor], ['Escanteio contra', (c) => c.cornersAgainst], ['Gol sofrido', (c) => c.goalsAgainst],
  ]
  return (
    <div className="table-wrap"><table className="perf-table summary-table"><thead><tr><th>Ação</th><th>1ºT</th><th>2ºT</th><th>Total</th></tr></thead><tbody>
      {lines.map(([label, get]) => <tr key={label}><td>{label}</td><td>{get(first)}</td><td>{get(second)}</td><td><strong>{get(total)}</strong></td></tr>)}
    </tbody></table></div>
  )
}

/* ---------- relatório em texto ---------- */
function reportText(match: MatchRow, players: MatchPlayer[], events: MatchEvent[], clubName: string, date: string) {
  const total = reportCollective(events)
  const first = reportCollective(events, 1)
  const second = reportCollective(events, 2)
  const minutes = minutesPlayed(players, events)
  const byPlayer = reportPlayerTotals(events)
  const [y, m, d] = date.split('-')
  const lines = [
    `${clubName || 'Nós'} ${total.goalsFor} × ${total.goalsAgainst} ${match.opponent || 'Adversário'} · ${d}/${m}/${y}`,
    '',
    'COLETIVO (1ºT / 2ºT / Total)',
    ...REPORT_ACTIONS.map((a) => `${a.label}: ${first[a.metric]} / ${second[a.metric]} / ${total[a.metric]}`),
    `Escanteio a favor: ${first.cornersFor} / ${second.cornersFor} / ${total.cornersFor}`,
    `Escanteio contra: ${first.cornersAgainst} / ${second.cornersAgainst} / ${total.cornersAgainst}`,
    '',
    'POR ATLETA',
    ...[...players].sort(byTacticalOrder).filter((p) => (minutes.get(p.athleteId) ?? 0) > 0 || byPlayer.has(p.athleteId)).map((p) => {
      const t = byPlayer.get(p.athleteId)
      const parts = REPORT_ACTIONS.filter((a) => (t?.[a.metric] ?? 0) > 0).map((a) => `${a.label} ${t?.[a.metric]}`)
      return `${p.number ? `${p.number} ` : ''}${p.athleteName} (${primaryPosition(p.positions) ?? '—'}, ${roundMinutes(minutes.get(p.athleteId) ?? 0)}'): ${parts.join(', ') || 'sem ações'}`
    }),
  ]
  return lines.join('\n')
}
