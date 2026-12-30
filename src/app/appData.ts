import { readMigrated } from '../lib/storageKeys.ts'
import { singleEventByDate } from '../lib/calendar.ts'
import { uid } from '../shared/lib/ids.ts'
import {
  type AppData, type Athlete, type CalendarEvent, type CategoryData, type CategoryId, type Evaluation,
  type FinishingMetric, type Foot, type GameMetric, type SessionRecord, type Stats,
  CATEGORIES, EMPTY_FINISHING, EMPTY_GAME, FEET,
} from '../types/index.ts'

export const STORAGE_KEY = 'scouthouse_hub_state_v1'
/** Chave anterior ao nome ScoutHouse: lida e copiada, nunca apagada (migração de leitura). */
export const OLD_STORAGE_KEY = 'actionlog_hub_state_v1'
export const LEGACY_KEYS = ['actionlog_state', 'actionlog_data', 'actionlog_roster']

export function freshCategory(): CategoryData {
  return { athletes: [], events: [], stats: {}, sessions: [], evaluations: [] }
}

export function normalizeEvaluation(raw: unknown): Evaluation | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Record<string, unknown>
  if (typeof e.id !== 'string' || typeof e.athleteId !== 'string' || typeof e.date !== 'string') return null
  const scores: Record<string, number> = {}
  if (e.scores && typeof e.scores === 'object') for (const [k, v] of Object.entries(e.scores as Record<string, unknown>)) { const n = Number(v); if (n >= 1 && n <= 5) scores[k] = n }
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  return { id: e.id, athleteId: e.athleteId, athleteName: text(e.athleteName), date: e.date, period: text(e.period), scores, strengths: text(e.strengths), improvements: text(e.improvements), goals: text(e.goals), coachNote: text(e.coachNote), evaluator: text(e.evaluator), createdAt: text(e.createdAt) || new Date().toISOString(), updatedAt: text(e.updatedAt) || text(e.createdAt) || new Date().toISOString() }
}

export function freshData(): AppData {
  const categories = {} as AppData['categories']
  for (const category of CATEGORIES) categories[category] = freshCategory()
  return { teamName: '', categories, tombstones: [] }
}

function isCategory(value: string): value is CategoryId {
  return CATEGORIES.includes(value as CategoryId)
}

export function cloneStats(stats: Stats): Stats {
  return { game: { ...stats.game }, finishing: { ...stats.finishing } }
}

export function normalizeAthlete(raw: unknown, index: number): Athlete | null {
  if (!raw || typeof raw !== 'object') return null
  const athlete = raw as Record<string, unknown>
  const name = String(athlete.name ?? athlete.playerName ?? '').trim()
  if (!name) return null
  return {
    id: String(athlete.id ?? uid(`legacy-${index}`)),
    name,
    number: String(athlete.number ?? athlete.jerseyNumber ?? ''),
    positions: String(athlete.positions ?? athlete.position ?? ''),
    age: String(athlete.age ?? ''),
    ...(typeof athlete.birthDate === 'string' && athlete.birthDate ? { birthDate: athlete.birthDate } : {}),
    height: String(athlete.height ?? athlete.heightCm ?? ''),
    weight: String(athlete.weight ?? athlete.weightKg ?? ''),
    dominantFoot: FEET.includes(athlete.dominantFoot as Foot) ? athlete.dominantFoot as Foot : 'Direita',
    ...(typeof athlete.updatedAt === 'string' ? { updatedAt: athlete.updatedAt } : {}),
  }
}

export function normalizeEvent(raw: unknown, index: number): CalendarEvent | null {
  if (!raw || typeof raw !== 'object') return null
  const event = raw as Record<string, unknown>
  const date = String(event.date ?? '')
  const title = String(event.title ?? '').trim()
  if (!date || !title) return null
  return {
    id: String(event.id ?? uid(`event-${index}`)),
    type: event.type === 'Jogo' ? 'Jogo' : 'Treino',
    title,
    date,
    opponent: String(event.opponent ?? ''),
    location: String(event.location ?? ''),
    mdTag: typeof event.mdTag === 'string' ? event.mdTag : event.type === 'Jogo' ? 'MD' : '',
    ...(typeof event.updatedAt === 'string' ? { updatedAt: event.updatedAt } : {}),
  }
}

export function count(value: unknown) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0
}

/**
 * Migra contadores da v2.1 para o formato atual.
 * O antigo contador "passes" não tem divisão certo/errado; é devolvido à parte (legacyPasses)
 * para ficar visível no histórico sem distorcer a precisão de passe.
 */
export function normalizeStats(raw: unknown): { stats: Stats; legacyPasses: number } {
  const value = (raw && typeof raw === 'object' ? raw : {}) as { game?: Record<string, unknown>; finishing?: Record<string, unknown> }
  const game = { ...EMPTY_GAME }
  const finishing = { ...EMPTY_FINISHING }
  for (const key of Object.keys(game) as GameMetric[]) game[key] = count(value.game?.[key])
  for (const key of Object.keys(finishing) as FinishingMetric[]) finishing[key] = count(value.finishing?.[key])
  return { stats: { game, finishing }, legacyPasses: count(value.game?.passes) }
}

export function normalizeSession(raw: unknown, category: CategoryId, footById: Map<string, Foot>, eventByDate: Map<string, CalendarEvent>): SessionRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const session = raw as Record<string, unknown>
  const athleteId = String(session.athleteId ?? '')
  const calendarDate = String(session.calendarDate ?? '') || String(session.createdAt ?? '').slice(0, 10)
  if (!athleteId || !calendarDate) return null
  const { stats, legacyPasses } = normalizeStats(session.stats)
  const snapshot = FEET.includes(session.dominantFootSnapshot as Foot) ? session.dominantFootSnapshot as Foot : footById.get(athleteId) ?? 'Direita'
  const linked = typeof session.eventId === 'string' ? session.eventId : eventByDate.get(calendarDate)?.id ?? ''
  const eventType = session.eventType === 'Jogo' || session.eventType === 'Treino' ? session.eventType : eventByDate.get(calendarDate)?.type ?? ''
  return {
    id: String(session.id ?? uid('session')),
    createdAt: String(session.createdAt ?? new Date().toISOString()),
    updatedAt: typeof session.updatedAt === 'string' ? session.updatedAt : undefined,
    category: isCategory(String(session.category)) ? String(session.category) as CategoryId : category,
    mode: session.mode === 'finishing' ? 'finishing' : 'game',
    athleteId,
    athleteName: String(session.athleteName ?? ''),
    dominantFootSnapshot: snapshot,
    calendarDate,
    periodizationTag: String(session.periodizationTag ?? ''),
    eventTitle: String(session.eventTitle ?? ''),
    eventId: linked,
    eventType,
    stats,
    ...(typeof session.matchId === 'string' && session.matchId ? {matchId:session.matchId}:{}),
    ...(typeof session.minutesPlayed === 'number' && Number.isFinite(session.minutesPlayed) && session.minutesPlayed>=0 ? {minutesPlayed: Math.floor(session.minutesPlayed)}:{}),
    ...(typeof session.legacyPasses === 'number' ? { legacyPasses: session.legacyPasses } : legacyPasses ? { legacyPasses } : {}),
    schemaVersion: 2,
  }
}

export function normalizeStored(raw: unknown): AppData {
  const data = freshData()
  if (!raw || typeof raw !== 'object') return data
  const source = raw as Partial<AppData>
  data.teamName = typeof source.teamName === 'string' ? source.teamName : ''
  data.tombstones = Array.isArray(source.tombstones) ? source.tombstones.filter((t) => t && typeof t.id === 'string' && isCategory(String(t.category))) : []
  for (const category of CATEGORIES) {
    const saved = source.categories?.[category] as Partial<CategoryData> | undefined
    if (!saved) continue
    const athletes = Array.isArray(saved.athletes) ? saved.athletes.map(normalizeAthlete).filter((item): item is Athlete => Boolean(item)) : []
    const events = Array.isArray(saved.events) ? saved.events.map(normalizeEvent).filter((item): item is CalendarEvent => Boolean(item)) : []
    const footById = new Map(athletes.map((athlete) => [athlete.id, athlete.dominantFoot]))
    const eventByDate = singleEventByDate(events)
    const sessions = Array.isArray(saved.sessions) ? saved.sessions.map((session) => normalizeSession(session, category, footById, eventByDate)).filter((item): item is SessionRecord => Boolean(item)) : []
    const rawStats = saved.stats && typeof saved.stats === 'object' ? saved.stats as Record<string, unknown> : {}
    const stats: Record<string, Stats> = {}
    Object.entries(rawStats).forEach(([id, value]) => { stats[id] = normalizeStats(value).stats })
    const evaluations = Array.isArray(saved.evaluations) ? saved.evaluations.map(normalizeEvaluation).filter((item): item is Evaluation => Boolean(item)) : []
    data.categories[category] = { athletes, events, stats, sessions, evaluations }
  }
  return data
}

export function normalizeLegacy(raw: unknown): AppData {
  const data = freshData()
  if (!raw || typeof raw !== 'object') return data
  const source = raw as Record<string, unknown>
  if (source.categories && typeof source.categories === 'object') return normalizeStored(raw)
  if (typeof source.teamName === 'string') data.teamName = source.teamName
  const category = isCategory(String(source.category)) ? String(source.category) as CategoryId : 'Sub-15'
  const possibleAthletes = Array.isArray(source.athletes) ? source.athletes : Array.isArray(source.roster) ? source.roster : []
  data.categories[category].athletes = possibleAthletes.map(normalizeAthlete).filter((item): item is Athlete => Boolean(item))
  const possibleEvents = Array.isArray(source.events) ? source.events : Array.isArray(source.calendar) ? source.calendar : []
  data.categories[category].events = possibleEvents.map(normalizeEvent).filter((item): item is CalendarEvent => Boolean(item))
  if (source.stats && typeof source.stats === 'object') {
    const rawStats = source.stats as Record<string, unknown>
    Object.entries(rawStats).forEach(([id, value]) => { data.categories[category].stats[id] = normalizeStats(value).stats })
  }
  if (Array.isArray(source.sessions)) {
    const footById = new Map(data.categories[category].athletes.map((athlete) => [athlete.id, athlete.dominantFoot]))
    const eventByDate = singleEventByDate(data.categories[category].events)
    data.categories[category].sessions = source.sessions.map((session) => normalizeSession(session, category, footById, eventByDate)).filter((item): item is SessionRecord => Boolean(item))
  }
  return data
}

export function loadData(): AppData {
  try {
    const current = readMigrated(window.localStorage, STORAGE_KEY, [OLD_STORAGE_KEY])
    if (current) return normalizeStored(JSON.parse(current))
    for (const key of LEGACY_KEYS) {
      const legacy = window.localStorage.getItem(key)
      if (legacy) return normalizeLegacy(JSON.parse(legacy))
    }
  } catch {
    // Mantém uma sessão limpa quando localStorage estiver corrompido ou indisponível.
  }
  return freshData()
}
