/**
 * Calendário — regras puras.
 * Um compromisso é identificado pelo `id`, nunca pela data: a mesma categoria pode ter
 * mais de um compromisso no mesmo dia (dois jogos de torneio, treino + jogo).
 */
import type { CalendarEvent, EventType } from '../types'

const byDateThenId = (a: CalendarEvent, b: CalendarEvent) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)

/** Salva um compromisso: troca o que tem o mesmo `id`; se não existir, acrescenta. Nunca toca nos outros. */
export function upsertEvent(events: CalendarEvent[], event: CalendarEvent): CalendarEvent[] {
  const exists = events.some((item) => item.id === event.id)
  const next = exists ? events.map((item) => (item.id === event.id ? event : item)) : [...events, event]
  return next.sort(byDateThenId)
}

/** Compromissos agrupados por data, em ordem estável. */
export function eventsByDate(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>()
  for (const event of [...events].sort(byDateThenId)) map.set(event.date, [...(map.get(event.date) ?? []), event])
  return map
}

/**
 * Só as datas com exatamente um compromisso. Usado para vincular sessões antigas (sem eventId) pela data:
 * com dois compromissos no dia não dá para adivinhar qual era, então a sessão fica sem vínculo.
 */
export function singleEventByDate(events: CalendarEvent[]): Map<string, CalendarEvent> {
  const map = new Map<string, CalendarEvent>()
  for (const [date, list] of eventsByDate(events)) if (list.length === 1) map.set(date, list[0])
  return map
}

/* ---------- hora do compromisso ---------- */

const BAHIA = 'America/Bahia'
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
export const isValidTime = (time: string | undefined): time is string => !!time && TIME_RE.test(time)

/** Instante ISO (fuso da Bahia, -03:00) de data + hora real. Sem hora válida: null (a hora é presumida no servidor). */
export function eventInstant(date: string, time: string | undefined): string | null {
  return isValidTime(time) ? `${date}T${time}:00-03:00` : null
}

/** HH:MM no horário da Bahia a partir do instante guardado no servidor. */
export function timeFromInstant(instant: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: BAHIA, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(instant))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  return `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}`
}

/** Duração suposta de um compromisso para avisar sobreposição (o app ainda não guarda duração). */
export const ASSUMED_DURATION_MIN = 120
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Compromissos do mesmo dia cujos horários (reais) se sobrepõem a este. Só avisa, nunca bloqueia. */
export function overlappingEvents(events: CalendarEvent[], candidate: { id: string; date: string; time?: string }): CalendarEvent[] {
  if (!isValidTime(candidate.time)) return []
  const start = minutes(candidate.time)
  return events.filter((item) => item.id !== candidate.id && item.date === candidate.date && isValidTime(item.time)
    && start < minutes(item.time) + ASSUMED_DURATION_MIN && minutes(item.time) < start + ASSUMED_DURATION_MIN)
}

/* ---------- etiqueta MD (periodização) calculada, nunca digitada ---------- */

/** Quantos dias antes do jogo o treino ainda recebe etiqueta (MD-1 ... MD-7). */
export const MD_WINDOW_DAYS = 7

/** Dias de `from` até `to` (negativo se `to` vem antes). Datas AAAA-MM-DD, sem depender de fuso. */
export function daysBetweenDates(from: string, to: string): number {
  const utc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
  return Math.round((utc(to) - utc(from)) / 86_400_000)
}

/** Próximo jogo depois de `date` (o mais perto), ignorando o próprio compromisso. */
export function nextGameAfter(events: CalendarEvent[], date: string, ignoreId?: string): CalendarEvent | null {
  let next: CalendarEvent | null = null
  for (const item of events) {
    if (item.type !== 'Jogo' || item.id === ignoreId || item.date <= date) continue
    if (!next || item.date < next.date) next = item
  }
  return next
}

/**
 * Regra única da etiqueta:
 * - Jogo é sempre "MD" (Match Day, o dia do jogo). Dois jogos na mesma semana são dois "MD": não se contradizem.
 * - Treino é "MD-n", onde n = dias até o PRÓXIMO jogo, de 1 a 7.
 * - Treino sem jogo nos próximos 7 dias, ou no próprio dia de jogo, fica sem etiqueta ("").
 */
export function expectedMdTag(events: CalendarEvent[], candidate: { id: string; type: EventType; date: string }): string {
  if (candidate.type === 'Jogo') return 'MD'
  const game = nextGameAfter(events, candidate.date, candidate.id)
  if (!game) return ''
  const days = daysBetweenDates(candidate.date, game.date)
  return days >= 1 && days <= MD_WINDOW_DAYS ? `MD-${days}` : ''
}

/** Frase que explica de onde veio a etiqueta, para o painel do dia. */
export function mdTagExplanation(events: CalendarEvent[], candidate: { id: string; type: EventType; date: string }): string {
  if (candidate.type === 'Jogo') return 'Dia de jogo (MD = Match Day). Os treinos dos 7 dias anteriores recebem MD-1 a MD-7 sozinhos.'
  const tag = expectedMdTag(events, candidate)
  const game = nextGameAfter(events, candidate.date, candidate.id)
  if (tag && game) {
    const days = daysBetweenDates(candidate.date, game.date)
    return `${tag}: ${days} ${days === 1 ? 'dia' : 'dias'} antes do jogo de ${game.date.slice(8, 10)}/${game.date.slice(5, 7)}${game.opponent ? ` (${game.opponent})` : ''}.`
  }
  return 'Sem etiqueta: não há jogo nos próximos 7 dias. Cadastre o jogo e a etiqueta aparece sozinha.'
}

/** Recalcula a etiqueta de todos os compromissos. Só mexe (e atualiza `updatedAt`) no que mudou. */
export function applyMdTags(events: CalendarEvent[], stamp: string): CalendarEvent[] {
  return events.map((item) => {
    const mdTag = expectedMdTag(events, item)
    return mdTag === item.mdTag ? item : { ...item, mdTag, updatedAt: stamp }
  })
}
