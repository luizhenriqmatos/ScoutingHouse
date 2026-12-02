/**
 * Idade do atleta. Com data de nascimento, a idade é calculada (sempre certa);
 * sem ela, vale o número digitado no cadastro antigo.
 */
import type { Athlete, CategoryId } from '../types/index.ts'

/** Anos completos na data `today`. Data inválida ou futura: null. */
export function ageFromBirthDate(birthDate: string, today = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const ty = today.getFullYear()
  const tm = today.getMonth() + 1
  const td = today.getDate()
  if (year > ty || (year === ty && (month > tm || (month === tm && day > td)))) return null
  let age = ty - year
  if (tm < month || (tm === month && td < day)) age -= 1
  return age
}

export function athleteAge(athlete: Pick<Athlete, 'age' | 'birthDate'>, today = new Date()): string {
  if (athlete.birthDate) {
    const age = ageFromBirthDate(athlete.birthDate, today)
    if (age !== null) return String(age)
  }
  return athlete.age
}

/** Data em pt-BR (dd/mm/aaaa) sem passar por fuso horário. */
export function formatBirthDate(birthDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : ''
}

/* ---------- idade x categoria ---------- */

/** "Sub-15" aceita no máximo 15 anos. "Profissional" não tem limite (null). */
export function categoryMaxAge(category: CategoryId): number | null {
  const match = /^Sub-(\d+)$/.exec(category)
  return match ? Number(match[1]) : null
}

/**
 * Critério do futebol de base: vale o ano de nascimento, não o aniversário.
 * Em 2026, Sub-15 aceita quem nasceu em 2011 ou depois (idade que faz até 31/12 do ano).
 * Só avisa quem está ACIMA do limite; atleta mais novo jogando acima é comum e não é alerta.
 */
export function isOverCategoryAge(athlete: Pick<Athlete, 'age' | 'birthDate'>, category: CategoryId, today = new Date()): boolean {
  const max = categoryMaxAge(category)
  if (max === null) return false
  if (athlete.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(athlete.birthDate)) return today.getFullYear() - Number(athlete.birthDate.slice(0, 4)) > max
  // sem data de nascimento (cadastro antigo): só a idade digitada, que já é a de hoje
  const age = Number(athlete.age)
  return Number.isFinite(age) && age > max
}

/** Primeiro ano de nascimento aceito na categoria (ex.: Sub-15 em 2026 = 2011). */
export function oldestBirthYear(category: CategoryId, today = new Date()): number | null {
  const max = categoryMaxAge(category)
  return max === null ? null : today.getFullYear() - max
}
