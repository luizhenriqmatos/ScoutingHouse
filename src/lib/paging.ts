/**
 * Leitura paginada com detecção de truncamento e concorrência.
 * Contagens por página são independentes no PostgREST: uma inserção/deleção pode
 * deslocar offsets. Nunca aceite contagem divergente ou IDs repetidos como leitura íntegra.
 * Isso não substitui o snapshot transacional usado no encerramento do jogo.
 */
export type Page<T> = { rows: T[]; total: number | null }
export const PAGE_SIZE = 500

export class TruncatedError extends Error {
  constructor(what: string, got: number, total: number) {
    super(`Resposta incompleta do servidor em ${what}: vieram ${got} de ${total} registros. Nada foi alterado neste aparelho.`)
    this.name = 'TruncatedError'
  }
}
export class UnstablePageError extends Error {
  constructor(what: string, reason: string) {
    super(`Leitura de ${what} instável (${reason}). Mantendo a última leitura íntegra; tente novamente.`)
    this.name = 'UnstablePageError'
  }
}

async function readAttempt<T>(what: string, fetchPage: (from: number, to: number) => Promise<Page<T>>, pageSize: number, identify?: (row: T) => string): Promise<T[]> {
  const all: T[] = []
  const seen = new Set<string>()
  let expected: number | null | undefined
  for (let guard = 0; guard < 10000; guard += 1) {
    const page = await fetchPage(all.length, all.length + pageSize - 1)
    if (identify && page.total === null) throw new UnstablePageError(what, 'contagem exata indisponível')
    if (expected !== undefined && expected !== page.total) throw new UnstablePageError(what, 'contagem mudou')
    if (expected === undefined) expected = page.total
    if (identify) for (const row of page.rows) {
      const id = identify(row)
      if (!id || seen.has(id)) throw new UnstablePageError(what, 'identificador ausente ou repetido')
      seen.add(id)
    }
    all.push(...page.rows)
    if (expected !== null && all.length > expected) throw new UnstablePageError(what, 'mais linhas que a contagem')
    if (!page.rows.length || (expected !== null && all.length === expected)) {
      if (expected !== null && all.length < expected) throw new TruncatedError(what, all.length, expected)
      return all
    }
    // Página menor que o pedido: o servidor pode ter um teto menor que pageSize.
  }
  throw new UnstablePageError(what, 'limite de paginação alcançado')
}

export async function fetchAll<T>(what: string, fetchPage: (from: number, to: number) => Promise<Page<T>>, pageSize = PAGE_SIZE, identify?: (row: T) => string): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize <= 0) throw new RangeError('Tamanho de página inválido')
  // Um único reinício completo quando a coleção muda; nunca publicar páginas de tentativas diferentes.
  try { return await readAttempt(what, fetchPage, pageSize, identify) }
  catch (error) {
    if (!(error instanceof UnstablePageError)) throw error
    return readAttempt(what, fetchPage, pageSize, identify)
  }
}
