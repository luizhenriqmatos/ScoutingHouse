import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { LEGAL_VERSION, acceptanceAction, asVersion, legalCacheKey } from '../legal'

export type LegalStatus = 'checking' | 'ok' | 'needed'

const TIMEOUT_MS = 6000

function cachedVersion(userId: string): number | null {
  try { return asVersion(window.localStorage.getItem(legalCacheKey(userId))) } catch { return null }
}
function cacheVersion(userId: string) {
  try { window.localStorage.setItem(legalCacheKey(userId), String(LEGAL_VERSION)) } catch { /* sem armazenamento: confere de novo na próxima vez */ }
}

/**
 * Confere se quem entrou aceitou a versão atual dos Termos e da Política de Privacidade.
 * Sem internet, ou se o servidor não responder, a pessoa NÃO fica travada (o jogo ao vivo não pode parar):
 * a conferência é feita de novo na próxima abertura. Depois de confirmado, a versão fica guardada no aparelho.
 */
export function useLegalAcceptance(session: Session | null) {
  const userId = session?.user.id ?? null
  const meta = session?.user.user_metadata as { aceite_versao?: unknown; aceite_em?: unknown } | undefined
  const metaVersion = asVersion(meta?.aceite_versao)
  const metaTime = typeof meta?.aceite_em === 'string' ? meta.aceite_em : null
  const [result, setResult] = useState<{ userId: string | null; status: LegalStatus }>({ userId: null, status: 'ok' })

  useEffect(() => {
    if (!userId || !supabase) { setResult({ userId, status: 'ok' }); return }
    const client = supabase
    const cached = cachedVersion(userId)
    if (cached !== null && cached >= LEGAL_VERSION) { setResult({ userId, status: 'ok' }); return }
    let cancelled = false
    const done = (status: LegalStatus) => { if (!cancelled) setResult({ userId, status }) }
    const timer = window.setTimeout(() => done('ok'), TIMEOUT_MS)
    ;(async () => {
      const { data, error } = await client.from('aceite_usuario').select('versao').eq('user_id', userId).order('versao', { ascending: false }).limit(1)
      if (cancelled) return
      if (error) { done('ok'); return }
      const recorded = data?.[0]?.versao ?? null
      const action = acceptanceAction({ current: LEGAL_VERSION, recorded: asVersion(recorded), metadata: metaVersion })
      if (action === 'needed') { done('needed'); return }
      if (action === 'record') {
        const { error: insertError } = await client.from('aceite_usuario').insert({ user_id: userId, versao: LEGAL_VERSION, origem: 'cadastro', aceito_cliente_em: metaTime })
        if (!insertError) cacheVersion(userId)
        done('ok')
        return
      }
      cacheVersion(userId)
      done('ok')
    })().catch(() => done('ok')).finally(() => window.clearTimeout(timer))
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [userId, metaVersion, metaTime])

  const accept = useCallback(async (): Promise<string> => {
    if (!userId || !supabase) return 'Entre na sua conta para aceitar.'
    const { error } = await supabase.from('aceite_usuario').insert({ user_id: userId, versao: LEGAL_VERSION, origem: 'tela_aceite' })
    // 23505 = já existe um aceite desta versão (duplo clique): vale como aceito
    if (error && error.code !== '23505') return 'Não foi possível registrar o aceite. Confira a internet e tente de novo.'
    cacheVersion(userId)
    setResult({ userId, status: 'ok' })
    return ''
  }, [userId])

  const status: LegalStatus = userId && result.userId !== userId ? 'checking' : result.status
  return { status, accept }
}
