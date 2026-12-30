import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {AppData,CategoryData} from '../types'
import {normalizeSession} from '../app/appData.ts'
import {fingerprint,mergeRemote,pushChanges,rowSession,sessionRow} from './sync.ts'
const team='fixture-team', date='2026-12-28T12:00:00.000Z'
const row={team_id:team,id:'match-fixture-a',match_id:'fixture-match',category:'Sub-17',mode:'game',athlete_id:'a',athlete_name:'Atleta fictício',dominant_foot_snapshot:'Direita',calendar_date:'2026-12-28',periodization_tag:'MD',event_id:'j1',event_title:'Jogo',event_type:'Jogo',accurate_passes:3,created_at:date,updated_at:date,deleted_at:null}
const cat=(s= rowSession(row)):CategoryData=>({athletes:[],events:[],stats:{},sessions:[s],evaluations:[]})
const data=(s=rowSession(row)):AppData=>({teamName:'Clube fictício',categories:{'Sub-17':cat(s)},tombstones:[]})
const mock=(remote:Record<string,unknown>|null)=>{
 const writes:unknown[]=[],filters:unknown[]=[]
 const client={from(table:string){return{
  select(){return{eq(key:string,value:string){filters.push([table,key,value]);return this},async maybeSingle(){return{data:remote,error:null}}}},
  async upsert(rows:unknown[]){writes.push(...rows);return{error:null}},
 }}} as unknown as SupabaseClient
 return {client,writes,filters}
}
test('sessão vinculada é confirmada por leitura, nunca reenviada por upsert',async()=>{
 const m=mock(row)
 const result=await pushChanges(m.client,team,data(),{})
 assert.deepEqual(m.writes,[])
 assert.equal(result.sent,0)
 assert.equal(result.pushed['scout_sessions:match-fixture-a'],fingerprint(sessionRow(team,rowSession(row))))
 assert.deepEqual(m.filters,[['scout_sessions','team_id',team],['scout_sessions','id',row.id]])
})
test('sessão vinculada ausente ou divergente não é sobrescrita: falha visível',async()=>{
 for(const remote of [null,{...row,accurate_passes:999},{...row,deleted_at:date}]){
  const m=mock(remote)
  const result=await pushChanges(m.client,team,data(),{})
  assert.deepEqual(result.conflicts,[row.id]);assert.deepEqual(m.writes,[])
 }
})
test('sessão manual sem vínculo continua sincronizando normalmente',async()=>{
 const manual=rowSession({...row,id:'session-manual',match_id:null})
 const m=mock(null);const result=await pushChanges(m.client,team,data(manual),{})
 assert.equal(m.writes.length,1);assert.equal(result.sent,1)
})
test('pull com timestamps iguais não confirma alteração local de sessão oficial',()=>{
 const local=rowSession({...row,accurate_passes:999})
 const merged=mergeRemote(data(local),{athletes:[],events:[],evaluations:[],sessions:[row],teamName:null},team)
 assert.equal(merged.fromServer.get('scout_sessions:match-fixture-a'),fingerprint(sessionRow(team,rowSession(row))))
 assert.notEqual(merged.fromServer.get('scout_sessions:match-fixture-a'),fingerprint(sessionRow(team,local)))
})

test('conflito de jogo não bloqueia compromisso futuro do calendário',async()=>{
 const d=data();d.categories['Sub-17'].events=[{id:'future',type:'Treino',title:'Treino futuro',date:'2099-01-01',opponent:'',location:'',mdTag:'MD-2',updatedAt:date}]
 const m=mock({...row,accurate_passes:999})
 const result=await pushChanges(m.client,team,d,{})
 assert.deepEqual(result.conflicts,[row.id]);assert.equal(result.sent,1)
 assert.equal((m.writes[0] as {id:string}).id,'future')
 assert.ok(!result.pushed['scout_sessions:match-fixture-a'])
})
test('conflito local não some ao baixar versão oficial mais recente',()=>{
 const local=rowSession({...row,accurate_passes:999}), remote={...row,updated_at:'2026-12-29T12:00:00.000Z'}
 const merged=mergeRemote(data(local),{athletes:[],events:[],evaluations:[],sessions:[remote],teamName:null},team,{})
 assert.equal(fingerprint(sessionRow(team,merged.data.categories['Sub-17'].sessions[0]!)),fingerprint(sessionRow(team,local)))
})

test('normalização após recarregar preserva matchId e minutagem oficiais',()=>{
 const original=rowSession({...row,minutes_played:67})
 const restored=normalizeSession(original,'Sub-17',new Map(),new Map())!
 assert.equal(restored.matchId,original.matchId);assert.equal(restored.minutesPlayed,67)
 assert.equal(fingerprint(sessionRow(team,restored)),fingerprint(sessionRow(team,original)))
})
test('recupera metadados antes descartados somente se a sessão é idêntica',()=>{
 const server={...row,minutes_played:67},local=rowSession({...server,match_id:null,minutes_played:null})
 const remote={athletes:[],events:[],evaluations:[],sessions:[server],teamName:null}
 const merged=mergeRemote(data(local),remote,team)
 assert.equal(merged.data.categories['Sub-17'].sessions[0]?.matchId,'fixture-match')
 assert.equal(merged.data.categories['Sub-17'].sessions[0]?.minutesPlayed,67)
 const changed=rowSession({...server,match_id:null,minutes_played:null,accurate_passes:90})
 const conflict=mergeRemote(data(changed),remote,team)
 assert.equal(conflict.data.categories['Sub-17'].sessions[0]?.stats.game.accuratePasses,90)
 assert.equal(conflict.data.categories['Sub-17'].sessions[0]?.matchId,undefined)
})
