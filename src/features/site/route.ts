/** Qual tela abre na raiz do endereço: a página de venda ou o sistema. */
export type RootView = 'site' | 'app'

type Where = { pathname: string; search: string; hash: string; hasSession: boolean }

/**
 * A página de venda abre na raiz, sem login guardado, inclusive com parâmetros conhecidos de campanha.
 * Tudo o que já funcionava continua indo direto ao sistema: link de convite (?convite=), relatório (?r=),
 * termos (?pagina=), retorno de e-mail de confirmação ou de senha (vem no # do endereço) e quem já está logado.
 */
export function chooseRootView({ pathname, search, hash, hasSession }: Where): RootView {
  if (pathname === '/app' || pathname.startsWith('/app/')) return 'app'
  // Anúncios podem chegar com parâmetros de campanha; não enviá-los ao app
  // nem armazená-los. Parâmetros funcionais/desconhecidos preservam a rota antiga.
  if (search.length > 1) {
    const marketing = new Set(['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id','gclid','fbclid','msclkid','ttclid','wbraid','gbraid'])
    const keys = [...new URLSearchParams(search).keys()]
    if (!keys.length || keys.some(key => !marketing.has(key))) return 'app'
  }
  // Âncoras da landing page não são retornos de autenticação. Suporta navegação e links diretos.
  const siteAnchors = new Set(['#inicio','#demo','#sobre','#recursos','#carga','#como-funciona','#celular','#comecar','#scout-demo','#faq','#relatorio'])
  if (siteAnchors.has(hash)) return 'site'
  if (hash.length > 1) return 'app'
  if (hasSession) return 'app'
  return 'site'
}

/** O Supabase guarda a sessão em `sb-<projeto>-auth-token`. Só olha se a chave existe; nunca lê o conteúdo. */
export function hasStoredSession(storage: Pick<Storage, 'length' | 'key'> | null): boolean {
  if (!storage) return false
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i) ?? ''
    if (key.startsWith('sb-') && key.endsWith('-auth-token')) return true
  }
  return false
}

export function currentRootView(): RootView {
  let storage: Storage | null = null
  try { storage = window.localStorage } catch { /* sem armazenamento: trata como sem login */ }
  const { pathname, search, hash } = window.location
  return chooseRootView({ pathname, search, hash, hasSession: hasStoredSession(storage) })
}
