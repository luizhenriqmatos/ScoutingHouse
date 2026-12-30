import test from 'node:test'
import assert from 'node:assert/strict'
import {inferLiveVoice,canConfirmLiveVoice,type VoiceCapture} from './liveVoiceModel.ts'
const roster=[{athleteId:'leo',athleteName:'Léo Jardim',number:'1'},{athleteId:'caio',athleteName:'Caio',number:'8'},{athleteId:'reserve',athleteName:'João',number:'15'}]
const capture:VoiceCapture={stamp:{matchId:'match',sessionId:'session',sector:'ALL',period:1,clockSeconds:100},eventId:'event',createdAt:'2026-12-30T12:00:00Z',roster,eligibleIds:['leo','caio']}
test('live voice: exact name or shirt both orders, accents and punctuation',()=>{
 for(const text of ['Léo Jardim, passe certo.','Passe certo, Léo Jardim!', 'Camisa um, passe certo','passe certo do camisa 1','camisa 1 passe certo']){
  const d=inferLiveVoice(text,capture);assert.equal(d.athleteId,'leo',text);assert.equal(d.action,'pass_ok',text)
 }
})
test('live voice: no fabricated or ambiguous athlete; corrections and multiple actions require explicit selection',()=>{
 for(const text of ['passe certo, Léo','gol camisa 28','não foi gol camisa 1','camisa 1 passe certo camisa 8 passe errado','passe certo do João']){
  assert.equal(inferLiveVoice(text,capture).athleteId,'',text)
 }
 const duplicate={...capture,roster:[...roster,{athleteId:'duplicate',athleteName:'Outro',number:'1'}]}
 assert.equal(inferLiveVoice('camisa 1 passe certo',duplicate).athleteId,'')
 assert.equal(inferLiveVoice('Léo Jardim, passe certo',duplicate).athleteId,'leo')
 const duplicateName={...capture,roster:[...roster,{athleteId:'duplicate',athleteName:'Leo Jardim',number:'3'}]}
 assert.equal(inferLiveVoice('Léo Jardim, passe certo',duplicateName).athleteId,'')
})
test('live voice: finalização no gol remains distinct from gol',()=>{
 assert.equal(inferLiveVoice('Caio, finalização no gol',capture).action,'shot_on_target')
 assert.equal(inferLiveVoice('gol Caio',capture).action,'goal')
})
test('live voice: validate scope, period, clock and eligible athlete at confirmation',()=>{
 const d=inferLiveVoice('camisa 8 passe certo',capture)
 assert.ok(canConfirmLiveVoice(capture,{...capture.stamp,clockSeconds:105},['leo','caio'],d))
 assert.equal(canConfirmLiveVoice(capture,{...capture.stamp,period:2},['caio'],d),false)
 assert.equal(canConfirmLiveVoice(capture,{...capture.stamp,sessionId:'other'},['caio'],d),false)
 assert.equal(canConfirmLiveVoice(capture,{...capture.stamp,sector:'MEI'},['caio'],d),false)
 assert.equal(canConfirmLiveVoice(capture,{...capture.stamp,clockSeconds:99},['caio'],d),false)
 assert.equal(canConfirmLiveVoice(capture,capture.stamp,['leo'],d),false)
})
