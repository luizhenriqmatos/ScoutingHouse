import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseRootView, hasStoredSession } from './route.ts'

const at = (over: Partial<Parameters<typeof chooseRootView>[0]> = {}) => chooseRootView({ pathname: '/', search: '', hash: '', hasSession: false, ...over })

test('quem chega à raiz sem nada vê a página de venda', () => {
  assert.equal(at(), 'site')
})

test('/app e subcaminhos abrem o sistema', () => {
  assert.equal(at({ pathname: '/app' }), 'app')
  assert.equal(at({ pathname: '/app/' }), 'app')
  assert.equal(at({ pathname: '/aplicativo' }), 'site')
})

test('links que já funcionavam continuam indo ao sistema', () => {
  assert.equal(at({ search: '?convite=ABC123' }), 'app')
  assert.equal(at({ search: '?r=token' }), 'app')
  assert.equal(at({ search: '?pagina=termos' }), 'app')
  assert.equal(at({ hash: '#access_token=x&type=recovery' }), 'app')
})

test('quem já está logado não passa pela página de venda', () => {
  assert.equal(at({ hasSession: true }), 'app')
})

test('sessão guardada: só a chave do Supabase conta', () => {
  const store = (keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null })
  assert.equal(hasStoredSession(store(['sb-abc-auth-token'])), true)
  assert.equal(hasStoredSession(store(['scouthouse.theme', 'sb-abc-auth-token-code-verifier'])), false)
  assert.equal(hasStoredSession(store([])), false)
  assert.equal(hasStoredSession(null), false)
})


test('âncoras da landing page continuam na página pública, inclusive após hashchange', () => {
  assert.equal(chooseRootView({pathname:'/',search:'',hash:'#carga',hasSession:false}),'site')
  assert.equal(chooseRootView({pathname:'/',search:'',hash:'#demo',hasSession:false}),'site')
  assert.equal(chooseRootView({pathname:'/',search:'',hash:'#recursos',hasSession:true}),'site')
  assert.equal(chooseRootView({pathname:'/',search:'',hash:'#access_token=xyz',hasSession:false}),'app')
  assert.equal(chooseRootView({pathname:'/app',search:'',hash:'#carga',hasSession:false}),'app')
})
