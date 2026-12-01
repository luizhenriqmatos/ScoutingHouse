/**
 * Decide o que fazer com o aceite dos Termos e da Política de Privacidade de quem acabou de entrar.
 *  - recorded: versão mais alta já gravada em `aceite_usuario` (null = nenhuma)
 *  - metadata: versão que a pessoa marcou no cadastro (guardada no perfil da conta; null = nenhuma)
 * 'record' = marcou no cadastro, falta só gravar o registro (sem pedir de novo).
 */
export type AcceptanceAction = 'ok' | 'record' | 'needed'

export function acceptanceAction(input: { current: number; recorded: number | null; metadata: number | null }): AcceptanceAction {
  if (input.recorded !== null && input.recorded >= input.current) return 'ok'
  if (input.metadata !== null && input.metadata >= input.current) return 'record'
  return 'needed'
}

export const legalCacheKey = (userId: string) => `scouthouse_legal_${userId}`

/** Lê um número de versão de um valor qualquer (metadados vêm sem tipo). */
export function asVersion(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isInteger(n) && n > 0 ? n : null
}
