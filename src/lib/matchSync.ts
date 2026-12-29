/**
 * Jogo ao vivo — conversa com o Supabase.
 * Escrita: cada toque vai para uma fila no localStorage e é enviado na hora; sem rede, fica na fila
 * e é reenviado quando a rede volta (o id do evento é gerado no aparelho, então reenviar não duplica).
 * Leitura: a tela busca jogo + relação + eventos a cada 5 s.
 */
import { supabase,publicSupabaseConfig } from './supabase'
import { rowSession, sessionRow } from './sync'
import type { CalendarEvent, CategoryId, Foot, SessionRecord } from '../types'
import type { ClockState, EventKind, LineupPlayer, MatchEvent, Period, Phase, Sector, SectorOwner } from './match'
import type { OffsetSample } from './clock'
import {classifyFailure,type QueueItem,type SendFailure} from './matchQueue'
import { createDurableMatchQueue, OutboxError } from './durableMatchQueue'
import { fetchAll, PAGE_SIZE } from './paging'

export type MatchRow = ClockState & {
  id: string
  teamId: string
  category: CategoryId
  calendarEventId: string
  opponent: string
  matchDate: string
  status: 'preparing' | 'live' | 'finished'
  opponentGoals: number
  commanderUserId: string | null
  commanderName: string
  sessionsGeneratedAt: string | null
  atomicCloseVersion?: number | null
  updatedAt: string
}

export type MatchPlayer = LineupPlayer & { positions: string; dominantFoot: Foot }

export type MatchPatch = Partial<Pick<MatchRow, 'status' | 'phase' | 'period' | 'clockRunning' | 'clockStartedAt' | 'clockBaseSeconds' | 'opponentGoals' | 'commanderUserId' | 'commanderName' | 'sessionsGeneratedAt'>>


const toMatch = (r: Record<string, unknown>): MatchRow => ({
  id: String(r.id), teamId: String(r.team_id), category: r.category as CategoryId, calendarEventId: String(r.calendar_event_id),
  opponent: String(r.opponent ?? ''), matchDate: String(r.match_date), status: r.status as MatchRow['status'], phase: r.phase as Phase,
  period: ([1, 2, 3, 4].includes(Number(r.period)) ? Number(r.period) : 1) as Period, clockRunning: Boolean(r.clock_running), clockStartedAt: (r.clock_started_at as string | null) ?? null,
  clockBaseSeconds: Number(r.clock_base_seconds ?? 0), opponentGoals: Number(r.opponent_goals ?? 0),
  commanderUserId: (r.commander_user_id as string | null) ?? null, commanderName: String(r.commander_name ?? ''),
  sessionsGeneratedAt: (r.sessions_generated_at as string | null) ?? null, atomicCloseVersion: r.atomic_close_version == null ? null : Number(r.atomic_close_version), updatedAt: String(r.updated_at),
})

const toPlayer = (r: Record<string, unknown>): MatchPlayer => ({
  athleteId: String(r.athlete_id), athleteName: String(r.athlete_name ?? ''), number: String(r.number ?? ''), positions: String(r.positions ?? ''),
  dominantFoot: (r.dominant_foot as Foot) ?? 'Direita', sector: r.sector as Sector, starter: Boolean(r.starter), onField: Boolean(r.on_field),
  slot: (r.slot as string | null) ?? null,
})

const toEvent = (r: Record<string, unknown>): MatchEvent => ({
  id: String(r.id), kind: r.kind as EventKind, athleteId: (r.athlete_id as string | null) ?? null, period: ([1, 2, 3, 4].includes(Number(r.period)) ? Number(r.period) : 1) as Period,
  clockSeconds: Number(r.clock_seconds ?? 0), createdBy: String(r.created_by), createdByName: String(r.created_by_name ?? ''),
  createdAt: String(r.created_at), deletedAt: (r.deleted_at as string | null) ?? null, status: (r.status as MatchEvent['status']) ?? undefined,
})

const patchRow = (patch: MatchPatch) => {
  const map: Record<string, string> = {
    status: 'status', phase: 'phase', period: 'period', clockRunning: 'clock_running', clockStartedAt: 'clock_started_at',
    clockBaseSeconds: 'clock_base_seconds', opponentGoals: 'opponent_goals', commanderUserId: 'commander_user_id',
    commanderName: 'commander_name', sessionsGeneratedAt: 'sessions_generated_at',
  }
  const row: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) if (key in map) row[map[key]] = value
  return row
}

/* ---------- relógio do servidor ---------- */

/**
 * Mede a diferença (ms) entre o relógio do servidor e o deste aparelho, com correção de ida-e-volta.
 * Devolve null se a medição falhar: quem chama mantém o desvio anterior em vez de zerar.
 */
export async function measureOffset(): Promise<OffsetSample | null> {
  if (!supabase) return null
  try {
    const t0 = Date.now()
    const { data, error } = await supabase.rpc('server_now').abortSignal(AbortSignal.timeout(6000))
    const t1 = Date.now()
    if (error || !data) return null
    const server = Date.parse(String(data))
    return Number.isNaN(server) ? null : { offset: server - (t0 + t1) / 2, rtt: t1 - t0, at: t1 }
  } catch {
    return null
  }
}

/* ---------- abrir / ler ---------- */
export class MatchReadError extends Error {
  constructor(message:string,public temporary:boolean){super(message);this.name='MatchReadError'}
}
const readError=(status:number|undefined,message:string)=>new MatchReadError(message,classifyFailure({status:status??0,message})==='transient'&&status!==401)


export async function openMatch(teamId: string, category: CategoryId, event: CalendarEvent): Promise<MatchRow> {
  if (!supabase || navigator.onLine===false) throw new MatchReadError('Sem conexão com o servidor.',true)
  const { error,status } = await supabase.from('matches').upsert(
    { team_id: teamId, category, calendar_event_id: event.id, opponent: event.opponent || event.title, match_date: event.date },
    { onConflict: 'team_id,calendar_event_id', ignoreDuplicates: true },
  ).abortSignal(AbortSignal.timeout(8000))
  if (error && !/duplicate/i.test(error.message)) throw readError(status,error.message)
  const { data, error: err,status:readStatus } = await supabase.from('matches').select('*').eq('team_id', teamId).eq('calendar_event_id',event.id).abortSignal(AbortSignal.timeout(8000)).single()
  if(err||!data)throw readError(readStatus,err?.message??'Jogo não encontrado.')
  return toMatch(data)
}

export async function fetchMatchBundle(matchId: string) {
  if (!supabase) throw new Error('offline')
  const client = supabase
  // relação e eventos vêm paginados e conferidos contra a contagem: o servidor corta respostas longas sem avisar
  const page = (table: string, order: string[], identity: string, columns = '*') => fetchAll<Record<string, unknown>>(table, async (from, to) => {
    let query = client.from(table).select(columns, { count: 'exact' }).eq('match_id', matchId)
    for (const column of order) query = query.order(column, { ascending: true })
    const { data, count, error,status } = await query.range(from,to).abortSignal(AbortSignal.timeout(8000))
    if(error)throw readError(status,error.message)
    const rows:unknown=data??[]
    if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw new MatchReadError('Formato de leitura inválido em '+table,false)
    return { rows: rows as Array<Record<string, unknown>>, total: count }
  }, PAGE_SIZE, row => { const id=row[identity]; return typeof id === 'string' ? id : '' })
  const [m, p, e, o] = await Promise.all([
    client.from('matches').select('*').eq('id', matchId).abortSignal(AbortSignal.timeout(8000)).single(),
    page('match_players', ['athlete_id'], 'athlete_id'),
    page('match_events', ['created_at', 'id'], 'id'),
    page('sessao_registro', ['id'], 'id', 'id,user_id,user_name,escopo,sync_confirmed_at,fim'),
  ])
  if(m.error||!m.data)throw readError(m.status,m.error?.message??'Jogo indisponível.')
  // A schema, authorization or incomplete-page error aborts the entire bundle.
  const toOwner=(r:Record<string,unknown>):SectorOwner=>({sessionId:String(r.id),userId:String(r.user_id),userName:String(r.user_name??''),scope:r.escopo as Sector|'ALL',confirmedAt:typeof r.sync_confirmed_at==='string'?r.sync_confirmed_at:null})
  const rows=o
  const owners=rows.filter(r=>!r.fim).map(toOwner)
  const participantMap=new Map<string,SectorOwner>()
  for(const r of rows){const owner=toOwner(r),prior=participantMap.get(owner.userId);participantMap.set(owner.userId,{...owner,confirmedAt:prior&&!prior.confirmedAt?null:owner.confirmedAt})}
  return {match:toMatch(m.data),players:p.map(toPlayer),events:e.map(toEvent),owners,participants:[...participantMap.values()]}
}

/** A single transactional snapshot; unlike the polling bundle, this is authoritative for closing. */
export async function fetchCloseSnapshot(matchId: string) {
  if (!supabase) throw new Error('Sem conexão com o servidor.')
  const {data, error} = await supabase.rpc('scout_close_snapshot', {p_match: matchId}).abortSignal(AbortSignal.timeout(12000))
  if (error || !data?.match) throw new Error(error?.code === 'PGRST202' ? 'Fechamento seguro ainda não habilitado no banco de homologação. Nenhum jogo foi encerrado.' : error?.message ?? 'Snapshot indisponível.')
  return {raw: data, match: toMatch(data.match), players: (data.players as Record<string,unknown>[]).map(toPlayer), events: (data.events as Record<string,unknown>[]).map(toEvent)}
}

export async function closeMatchAtomically(snapshot: Awaited<ReturnType<typeof fetchCloseSnapshot>>, sessions: SessionRecord[], endId: string|null, seconds: number) {
  if (!supabase) throw new Error('Sem conexão com o servidor.')
  const {data,error} = await supabase.rpc('scout_close_match', {p_match: snapshot.match.id, p_snapshot: snapshot.raw, p_sessions: sessions.map(s=>sessionRow(snapshot.match.teamId,s)), p_end_id: endId, p_seconds: seconds})
  if (error || !Array.isArray(data?.sessions)) throw new Error(error?.code === 'PGRST202' ? 'Fechamento seguro ainda não habilitado. Nenhum jogo foi encerrado.' : error?.message ?? 'Resposta de encerramento não confirmada; atualize antes de tentar novamente.')
  return (data.sessions as Record<string,unknown>[]).map(rowSession)
}

/* ---------- fila durável, isolada por conta/clube/evento ---------- */
export type MatchBundle = Awaited<ReturnType<typeof fetchMatchBundle>>
export type LocalMatchSnapshot = {bundle:MatchBundle; storedAt:number; offset:number; sessionId:string|null}
export type RejectedView = { id:string; label:string; reason:string; at:string; eventId:string|null; event:MatchEvent|null }
const OP_LABEL: Record<QueueItem['op'],string> = {event:'Ação',undo:'Desfazer',match:'Cronômetro / comando',players:'Relação',players_delete:'Retirada da relação'}
export {OutboxError}
export function matchOutbox(userId:string,teamId:string,eventId:string){
  const queue=createDurableMatchQueue<LocalMatchSnapshot>(JSON.stringify([publicSupabaseConfig.url,userId,teamId,eventId]))
  const items=()=>queue.current().pending.map(e=>e.item)
  const overlayItems=()=>[...queue.current().receipts,...queue.current().pending].map(e=>e.item)
  function pendingMatchOps(){return items().filter(q=>q.op==='match'||q.op==='players'||q.op==='players_delete').length}
  function queuedEvents(){return overlayItems().filter((q):q is Extract<QueueItem,{op:'event'}>=>q.op==='event').map(q=>toEvent(q.row))}
  function queuedUndos(){return new Map(overlayItems().filter((q):q is Extract<QueueItem,{op:'undo'}>=>q.op==='undo').map(q=>[q.id,q.deletedAt]))}
  function rejectedItems():RejectedView[]{return queue.current().rejected.map(e=>({id:e.id,label:OP_LABEL[e.item.op],reason:e.reason,at:e.at,eventId:e.item.op==='event'?String(e.item.row.id):e.item.op==='undo'?e.item.id:null,event:e.item.op==='event'?toEvent(e.item.row):null}))}
  async function flushQueue(){
    if(!supabase||navigator.onLine===false)return {sent:0,rejected:0,failed:'offline'}
    return queue.flush(async batch=>{
      const {data,error}=await supabase!.auth.getSession()
      if(error||data.session?.user.id!==userId)return {status:401,message:'Entre novamente com a conta que registrou os lances.'}
      return sendBatch(batch)
    })
  }
  async function enqueue(ops:QueueItem[]){await queue.enqueue(ops);void flushQueue()}
  function overlay(snapshot:LocalMatchSnapshot){
    let m=snapshot.bundle.match,players=[...snapshot.bundle.players]
    for(const op of overlayItems()){
      if(op.op==='match'&&op.id===m.id){
        const update:Record<string,unknown>={}
        const keys:Record<string,string>={status:'status',phase:'phase',period:'period',clock_running:'clockRunning',clock_started_at:'clockStartedAt',clock_base_seconds:'clockBaseSeconds',opponent_goals:'opponentGoals',commander_user_id:'commanderUserId',commander_name:'commanderName',sessions_generated_at:'sessionsGeneratedAt',updated_at:'updatedAt'}
        for(const [key,val] of Object.entries(op.patch))if(keys[key])update[keys[key]]=val
        m={...m,...update}
      }else if(op.op==='players'){
        for(const r of op.rows){const player=toPlayer(r);players=[...players.filter(p=>p.athleteId!==player.athleteId),player]}
      }else if(op.op==='players_delete')players=players.filter(p=>!op.athleteIds.includes(p.athleteId))
    }
    return {...snapshot.bundle,match:m,players}
  }
  return {...queue,enqueue,flushQueue,pendingMatchOps,queuedEvents,queuedUndos,rejectedItems,overlay,
    pendingCount:()=>items().length,
    retryRejected:async(id:string)=>{await queue.retry(id);void flushQueue()},
    discardRejected:queue.discard}
}
const fail=(status:number,message:string):SendFailure=>({status,message})
const sameInstant=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'&&Date.parse(a)===Date.parse(b)
const equalField=(key:string,actual:unknown,expected:unknown)=>key.endsWith('_at')?actual===expected||sameInstant(actual,expected):actual===expected
async function sendBatch(batch: QueueItem[]): Promise<SendFailure | null> {
  if(!supabase)return fail(0,'offline')
  const client=supabase,item=batch[0],timeout=()=>AbortSignal.timeout(12000)
  if(item.op==='event'){
    const rows=batch.map(q=>(q as Extract<QueueItem,{op:'event'}>).row)
    const ids=rows.map(r=>String(r.id))
    const select=()=>client.from('match_events').select('id,match_id,team_id,kind,athlete_id,period,clock_seconds,created_by,created_at').in('id',ids).abortSignal(timeout())
    const identical=(a:Record<string,unknown>,r:Record<string,unknown>)=>['id','match_id','team_id','kind','athlete_id','period','clock_seconds','created_by','created_at'].every(k=>equalField(k,a[k],r[k]))
    const prior=await select()
    if(prior.error)return fail(prior.status??0,prior.error.message)
    for(const r of rows){const existing=prior.data?.find(a=>a.id===r.id);if(existing&&!identical(existing,r))return fail(409,'Identificador existente com conteúdo diferente. Registro guardado para revisão.')}
    const missing=rows.filter(r=>!prior.data?.some(a=>a.id===r.id))
    if(missing.length){
      const write=await client.from('match_events').upsert(missing,{onConflict:'id',ignoreDuplicates:true}).abortSignal(timeout())
      if(write.error)return fail(write.status??0,write.error.message)
    }
    // Retry after response loss can observe the existing row without re-running database triggers.
    const check=missing.length?await select():prior
    if(check.error)return fail(check.status??0,check.error.message)
    if(!rows.every(r=>check.data?.some(a=>identical(a,r))))return fail(409,'Evento não confirmado com os dados esperados. Confira o registro.')
    return null
  }
  const result=item.op==='undo'?await client.from('match_events').update({deleted_at:item.deletedAt}).eq('id',item.id).abortSignal(timeout())
    :item.op==='match'?await client.from('matches').update(item.patch).eq('id',item.id).abortSignal(timeout())
    :item.op==='players'?await client.from('match_players').upsert(item.rows,{onConflict:'match_id,athlete_id'}).abortSignal(timeout())
    :await client.from('match_players').delete().eq('match_id',item.matchId).in('athlete_id',item.athleteIds).abortSignal(timeout())
  if(result.error)return fail(result.status??0,result.error.message)
  // An HTTP success can mean zero affected rows (RLS); verify the intended change.
  if(item.op==='undo'){
    const check=await client.from('match_events').select('id,deleted_at').eq('id',item.id).abortSignal(timeout())
    if(check.error)return fail(check.status??0,check.error.message)
    if(!check.data?.some(a=>a.id===item.id&&sameInstant(a.deleted_at,item.deletedAt)))return fail(409,'Desfazer não confirmado pelo servidor.')
  }else if(item.op==='match'){
    const check=await client.from('matches').select('*').eq('id',item.id).abortSignal(timeout()).single()
    if(check.error)return fail(check.status??0,check.error.message)
    if(!Object.entries(item.patch).filter(([k])=>k!=='updated_at').every(([k,v])=>equalField(k,check.data?.[k],v)))return fail(409,'Alteração de relógio/comando não confirmada.')
  }else if(item.op==='players'){
    const check=await client.from('match_players').select('*').eq('match_id',String(item.rows[0]?.match_id)).in('athlete_id',item.rows.map(r=>String(r.athlete_id))).abortSignal(timeout())
    if(check.error)return fail(check.status??0,check.error.message)
    if(!item.rows.every(r=>check.data?.some(a=>Object.entries(r).filter(([k])=>k!=='updated_at').every(([k,v])=>equalField(k,a[k],v)))))return fail(409,'Relação não confirmada pelo servidor.')
  }else{
    const check=await client.from('match_players').select('athlete_id').eq('match_id',item.matchId).in('athlete_id',item.athleteIds).abortSignal(timeout())
    if(check.error)return fail(check.status??0,check.error.message)
    if(check.data?.some(a=>item.athleteIds.includes(a.athlete_id)))return fail(409,'Retirada da relação não confirmada.')
  }
  return null
}

export async function confirmObserver(matchId:string,ready:boolean){
  if(!supabase)throw new Error('Sem conexão.')
  const {data,error}=await supabase.rpc('scout_confirm_observer_sync',{p_match:matchId,p_ready:ready})
  if(error||data!==true)throw new Error(error?.message??'Confirmação não recebida.')
}
/* ---------- escrita ---------- */

export function newEventId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

/* ---------- setor do observador (D-L) ---------- */

export { sectorOwnerFor, type SectorOwner } from './match'

export class SectorTakenError extends Error {
  holder: string
  constructor(holder: string) {
    super(`Este setor já está com ${holder}.`)
    this.name = 'SectorTakenError'
    this.holder = holder
  }
}

/**
 * Assume um setor no servidor. Precisa de internet: é o servidor que garante um dono por setor.
 * `force` tira o setor de quem está com ele (os lances dele nesse setor passam a ser recusados).
 */
export async function claimSector(matchId: string, scope: Sector | 'ALL', userName: string, force = false): Promise<SectorOwner> {
  if (!supabase) throw new Error('offline')
  const { data, error } = await supabase.rpc('assumir_setor', { p_match: matchId, p_escopo: scope, p_nome: userName, p_forcar: force })
  if (error) {
    const taken = /SETOR_OCUPADO:(.*)$/.exec(error.message)
    if (taken) throw new SectorTakenError(taken[1].trim())
    throw new Error(error.message)
  }
  const r = data as Record<string, unknown>
  return { sessionId: String(r.id), userId: String(r.user_id), userName: String(r.user_name ?? ''), scope: r.escopo as Sector | 'ALL' }
}


export function makeEvent(input: { matchId: string; teamId: string; userId: string; userName: string; kind: EventKind; athleteId: string | null; period: Period; clockSeconds: number; createdAt: string; sessionId?: string | null }) {
  const row = {
    id: newEventId(), match_id: input.matchId, team_id: input.teamId, kind: input.kind, athlete_id: input.athleteId,
    period: input.period, clock_seconds: Math.max(0, Math.floor(input.clockSeconds)), created_by: input.userId,
    created_by_name: input.userName, created_at: input.createdAt,
    ...(input.sessionId ? { sessao_registro_id: input.sessionId } : {}),
  }
  return { op:{op:'event',row} as QueueItem,event:toEvent({ ...row, deleted_at: null }) }
}

export function undoEvent(id: string, deletedAt: string) {
  return { op: 'undo', id, deletedAt } as QueueItem
}

export function updateMatch(matchId: string, patch: MatchPatch, updatedAt: string) {
  return { op: 'match', id: matchId, patch: { ...patchRow(patch), updated_at: updatedAt } } as QueueItem
}

export function saveLineup(matchId: string, teamId: string, players: MatchPlayer[], updatedAt: string) {
  return {
    op: 'players',
    rows: players.map((p) => ({
      match_id: matchId, team_id: teamId, athlete_id: p.athleteId, athlete_name: p.athleteName, number: p.number, positions: p.positions,
      dominant_foot: p.dominantFoot, sector: p.sector, starter: p.starter, on_field: p.onField, slot: p.slot ?? null, updated_at: updatedAt,
    })),
  } as QueueItem
}

export function removeFromLineup(matchId: string, athleteIds: string[]) {
  return { op:'players_delete',matchId,athleteIds } as QueueItem
}

/** Relação do último jogo da categoria (para "usar a escalação do último jogo"). Vazio se não houver. */
export async function fetchLastLineup(teamId: string, category: string, excludeMatchId: string): Promise<MatchPlayer[]> {
  if (!supabase) return []
  const { data: games, error } = await supabase.from('matches').select('id').eq('team_id', teamId).eq('category', category)
    .neq('id', excludeMatchId).order('match_date', { ascending: false }).order('created_at', { ascending: false }).limit(5)
  if (error || !games) return []
  for (const game of games) {
    const { data: rows, error: e2 } = await supabase.from('match_players').select('*').eq('match_id', game.id).limit(60)
    if (!e2 && rows && rows.some((r) => r.starter)) return rows.map(toPlayer)
  }
  return []
}
