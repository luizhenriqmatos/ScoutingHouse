import { pathToFileURL } from "node:url"

// The Vite app intentionally supports offline mode in local development.
// Hosted builds must never silently fall back to local-first (or cross databases).
const projectRefs = Object.freeze({
  preview: 'cutlxrjlziehdidkpxqo',
  production: 'flniuxtlodyumvfennyw',
})

export function validateDeployEnv(env) {
  if (env.VERCEL_ENV === 'development' || (!env.VERCEL_ENV && env.VERCEL !== '1')) return 'local'
  const target = env.VERCEL_ENV
  if (target === 'production' && env.VITE_VOICE_PREVIEW === 'true') throw new Error('Scout por Voz experimental não pode ser ativado em produção.')
  if (target !== 'production' && env.VITE_VOICE_BETA === 'true') throw new Error('A habilitação beta de produção não deve ser usada em Preview.')
  if (!Object.hasOwn(projectRefs, target)) throw new Error('Ambiente Vercel ausente ou não reconhecido.')
  const expected = 'https://' + projectRefs[target] + '.supabase.co'
  if (env.VITE_SUPABASE_URL?.trim() !== expected) {
    throw new Error('VITE_SUPABASE_URL ausente ou diferente do projeto autorizado para ' + target + '.')
  }
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY ausente ou inválida; use somente a chave pública.')
  }
  return target
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log('Configuração do build: ' + validateDeployEnv(process.env)) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
