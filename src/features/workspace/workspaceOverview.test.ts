import test from 'node:test'
import assert from 'node:assert/strict'
import {buildWorkspaceOverview, matchesRosterSearch} from './workspaceOverview.ts'
import type {Athlete, CalendarEvent, CategoryData, SessionRecord, Evaluation} from '../../types/index.ts'
const player=(id:string,positions:string,name=id,number=''):Athlete=>({id,name,number,positions,age:'',height:'',weight:'',dominantFoot:'Direita'})
const event=(id:string,date:string,type:CalendarEvent['type']='Treino',time=''):CalendarEvent=>({id,date,type,title:id,opponent:'',location:'',mdTag:type==='Jogo'?'MD':'',time})
const session=(eventId:string,athleteId:string,matchId?:string):SessionRecord=>({eventId,athleteId,matchId} as SessionRecord)
const evaluation=(athleteId:string):Evaluation=>({athleteId} as Evaluation)
const blank:CategoryData={athletes:[],events:[],stats:{},sessions:[],evaluations:[]}
test('agenda: ordena eventos, preserva múltiplos no mesmo dia e seleciona semana real',()=>{
 const r=buildWorkspaceOverview({...blank,events:[event('futuro','2027-01-04','Jogo'),event('hoje2','2026-12-28','Treino','16:00'),event('passado','2026-12-27','Jogo'),event('hoje1','2026-12-28','Treino','08:00'),event('match','2026-12-30','Jogo')]},'2026-12-28')
 assert.equal(r.nextEvent?.id,'hoje1');assert.equal(r.nextMatch?.id,'match');assert.equal(r.week[0].date,'2026-12-28');assert.equal(r.week[6].date,'2027-01-03')
 assert.deepEqual(r.week[0].events.map(e=>e.id),['hoje1','hoje2']);assert.equal(r.weekCount,3);assert.equal(r.todayCount,2)
})
test('só contabiliza avaliações de atletas da relação e sessões vinculadas, sem adivinhar fechamento',()=>{
 const r=buildWorkspaceOverview({...blank,athletes:[player('a','ZAG'),player('b','')],events:[event('j','2026-12-27','Jogo'),event('t','2026-12-26'),event('f','2027-01-01')],evaluations:[evaluation('a'),evaluation('a'),evaluation('x')],sessions:[session('j','a','m'),session('j','b','m'),session('t','a'),session('','b'),session('f','b')]},'2026-12-28')
 assert.equal(r.rosterCount,2);assert.equal(r.withoutPosition,1);assert.equal(r.evaluated,1);assert.equal(r.recordedEvent?.event.id,'j');assert.equal(r.recordedEvent?.sessions,2);assert.equal(r.recordedEvent?.hasMatch,true)
})
test('agenda vazia é explícita e treino com scout não vira relatório de jogo',()=>{
 const empty=buildWorkspaceOverview(blank,'2026-12-28');assert.equal(empty.nextEvent,null);assert.equal(empty.recordedEvent,null);assert.equal(empty.weekCount,0)
 const train=buildWorkspaceOverview({...blank,events:[event('t','2026-12-26')],sessions:[session('t','a')]},'2026-12-28');assert.equal(train.recordedEvent?.hasMatch,false)
})
test('busca por palavras, acentos, número, posição e query vazia',()=>{
 const a=player('a','Lateral direito','João Luís','12')
 assert.ok(matchesRosterSearch(a,'joao 12'));assert.ok(matchesRosterSearch(a,'lateral direito'));assert.ok(matchesRosterSearch(a,'LD'));assert.ok(matchesRosterSearch(a,''))
 assert.equal(matchesRosterSearch(a,'joao 2x'),false)
})
