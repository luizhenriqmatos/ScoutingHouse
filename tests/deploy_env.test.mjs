import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateDeployEnv} from '../scripts/check-deploy-env.mjs'
const stage = 'https://cutlxrjlziehdidkpxqo.supabase.co'
const prod = 'https://flniuxtlodyumvfennyw.supabase.co'
const config = (target, url, key='sb_publishable_fixture') => ({
  VERCEL:'1',VERCEL_ENV:target,VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key,
})
test('local mode is intentional', () => assert.equal(validateDeployEnv({}), 'local'))
test('preview only accepts staging', () => assert.equal(validateDeployEnv(config('preview',stage)), 'preview'))
test('preview cannot accidentally use production', () => assert.throws(() => validateDeployEnv(config('preview',prod)), /URL/))
test('preview fails closed when configuration is missing', () => assert.throws(() => validateDeployEnv({VERCEL:'1',VERCEL_ENV:'preview'}), /URL/))
test('production only accepts production', () => assert.equal(validateDeployEnv(config('production',prod)), 'production'))
test('production cannot use staging', () => assert.throws(() => validateDeployEnv(config('production',stage)), /URL/))
test('hosted build rejects an administrative key', () => assert.throws(() => validateDeployEnv(config('preview',stage,'sb_secret_example')), /PUBLISHABLE/))
test('missing or unknown hosted environment is rejected', () => assert.throws(() => validateDeployEnv({VERCEL:'1'}), /Ambiente/))
test('spoofed host is rejected', () => assert.throws(() => validateDeployEnv(config('preview',stage+'.example.com')), /URL/))
test('voice preview cannot be enabled in production',()=>assert.throws(()=>validateDeployEnv({...config('production',prod),VITE_VOICE_PREVIEW:'true'}),/experimental/))
test('voice preview is permitted on staging',()=>assert.equal(validateDeployEnv({...config('preview',stage),VITE_VOICE_PREVIEW:'true'}),'preview'))

test('voice beta is permitted on the production database only',()=>assert.equal(validateDeployEnv({...config('production',prod),VITE_VOICE_BETA:'true'}),'production'))
test('voice beta cannot use staging or the preview flag in production',()=>{assert.throws(()=>validateDeployEnv({...config('production',stage),VITE_VOICE_BETA:'true'}),/URL/);assert.throws(()=>validateDeployEnv({...config('production',prod),VITE_VOICE_BETA:'true',VITE_VOICE_PREVIEW:'true'}),/experimental/);assert.throws(()=>validateDeployEnv({...config('preview',stage),VITE_VOICE_BETA:'true'}),/beta/)})
