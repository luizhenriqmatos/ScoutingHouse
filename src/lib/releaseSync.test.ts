import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {AppData,CategoryData} from '../types'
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
  await assert.rejects(()=>pushChanges(m.client,team,data(),{}),/divergente/)
  assert.deepEqual(m.writes,[])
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
