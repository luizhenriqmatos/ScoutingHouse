import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const manifest=JSON.parse(read('supabase/release-manifest.json'))
test('release manifest pins exactly the reviewed migrations, in order',()=>{
 const ids=['20261226010000','20261227000000','20261227010000','20261228000000','20261228010000','20261230090000']
 assert.deepEqual(manifest.order.map(x=>x.path.match(/(\d{14})_/)[1]),ids)
 for(const {path,sha256} of manifest.order){
  assert.equal(createHash('sha256').update(read(path)).digest('hex'),sha256,'migration drift: '+path)
 }
})
test('release build matches the client version gate',()=>{
 assert.equal(manifest.appBuild,Number(read('src/lib/versao.ts').toString().match(/APP_BUILD = (\d+)/)[1]))
})
