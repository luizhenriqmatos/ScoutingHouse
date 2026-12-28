import test from 'node:test'
import assert from 'node:assert/strict'
import {buildPostMatchReport, reportCsv, reportPlainText, reportPercent} from './postMatchReport.ts'
import type {MatchEvent} from './match.ts'
import type {MatchRow,MatchPlayer} from './matchSync.ts'

const match={id:'m',teamId:'t',calendarEventId:'e',category:'Sub-17',opponent:'Visitante',matchDate:'2026-12-30',status:'finished',atomicCloseVersion:1,sessionsGeneratedAt:'2026-12-30T20:00:00Z',phase:'done'} as MatchRow
const players:MatchPlayer[]=[
  {athleteId:'a',athleteName:'Atleta A',number:'8',positions:'MC',sector:'MEI',starter:true,onField:false,dominantFoot:'Direita'},
  {athleteId:'b',athleteName:'Atleta B',number:'9',positions:'ATA',sector:'ATA',starter:true,onField:true,dominantFoot:'Direita'},
  {athleteId:'c',athleteName:'Atleta C',number:'12',positions:'ATA',sector:'ATA',starter:false,onField:true,dominantFoot:'Direita'},
  {athleteId:'d',athleteName:'=1+1',number:'20',positions:'ZAG',sector:'DEF',starter:false,onField:false,dominantFoot:'Direita'},
]
let n=0
function ev(kind:MatchEvent['kind'],athleteId:string|null,extras:Partial<MatchEvent>={}):MatchEvent {
 return {id:'ev'+ ++n,kind,athleteId,period:1,clockSeconds:100,createdAt:'2026-12-30T18:00:00Z',createdBy:'observer',deletedAt:null,status:'confirmado',...extras}
}
const periods=[ev('period_start',null,{clockSeconds:0}),ev('period_end',null,{clockSeconds:2700}),ev('period_start',null,{period:2,clockSeconds:0}),ev('period_end',null,{period:2,clockSeconds:2880})]
function report(events:MatchEvent[], overrides:Partial<MatchRow>={}){return buildPostMatchReport({...match,...overrides},players,[...periods,...events],'Clube Demo')}
test('placar, chutes inclusivos, 257/314, sem duplicar gol ou aceitar revisão',()=>{
 const events=[...Array.from({length:257},()=>ev('pass_ok','a')),...Array.from({length:57},()=>ev('pass_bad','b')),ev('goal','a'),ev('shot_on_target','a'),ev('shot','b'),ev('opponent_goal',null),ev('pass_bad','a',{deletedAt:'x'}),ev('goal','a',{status:'revisao'}),ev('pass_ok','a',{status:'duplicata_suspeita'}),ev('goal','a',{status:'anulado'})]
 const r=report(events)
 assert.equal(r.total.accuratePasses,257);assert.equal(r.total.wrongPasses,57)
 assert.equal(reportPercent(r.total.accuratePasses,r.total.passes),'81,8%')
 assert.deepEqual([r.total.goalsFor,r.total.goalsAgainst,r.total.shots,r.total.shotsOnTarget,r.total.shotsOffTarget],[1,1,3,2,1])
 assert.equal(r.reviewCount,2);assert.equal(r.excludedCount,4)
 assert.equal(r.players.find(p=>p.athleteId==='a')!.stats.ballActions,259)
})
test('minutos, prorrogação, substituição e expulsão, banco e posição',()=>{
 const r=report([ev('sub_out','a',{clockSeconds:1800}),ev('sub_in','c',{clockSeconds:1800}),ev('cartao_amarelo','b',{period:2,clockSeconds:300}),ev('cartao_amarelo','b',{period:2,clockSeconds:600}),ev('cartao_vermelho_2o_amarelo','b',{period:2,clockSeconds:600}),ev('period_start',null,{period:3,clockSeconds:0}),ev('period_end',null,{period:3,clockSeconds:900})])
 const byId=Object.fromEntries(r.players.map(p=>[p.athleteId,p]))
 assert.equal(byId.a.minutes,30);assert.equal(byId.b.minutes,55);assert.equal(byId.c.minutes,78);assert.equal(byId.d.minutes,0);assert.equal(byId.d.participated,false)
 assert.equal(r.total.redCards,1);assert.equal(r.total.yellowCards,2);assert.equal(r.periods.length,3)
})
test('ranking empates, amostra mínima e nenhum destaque inventado',()=>{
 const r=report([...Array.from({length:10},()=>ev('pass_ok','a')),...Array.from({length:10},()=>ev('pass_ok','b')),ev('pass_ok','c')])
 const item=r.highlights.find(x=>x.label==='Melhor aproveitamento de passes')!
 assert.deepEqual(item.entries.map(e=>e.athleteId).sort(),['a','b'])
 assert.equal(reportPercent(0,0),'—')
 assert.equal(report([]).highlights.length,0);assert.equal(report([]).attention.length,0)
})
test('bloqueia partidas não fechadas, legadas, ids duplicados e ações órfãs',()=>{
 assert.throws(()=>report([],{status:'live'}),/fechamento/)
 assert.throws(()=>report([],{atomicCloseVersion:null}),/fechamento/)
 const e=ev('goal','a');assert.throws(()=>report([e,e]),/duplicado/)
 assert.throws(()=>report([ev('goal','desconhecido')]),/atleta/)
})
test('CSV contém elenco inteiro e proteção de fórmula; texto declara cobertura e revisões',()=>{
 const r=report([ev('goal','a'),ev('goal','b',{status:'revisao'})])
 const csv=reportCsv(r);assert.ok(csv.includes("'=1+1"));assert.ok(csv.includes('Atleta C'));assert.ok(csv.includes('Revisão pendente'));assert.ok(csv.includes('Cobertura não aferida'))
 const txt=reportPlainText(r);assert.match(txt,/Cobertura não aferida/);assert.match(txt,/Revisão pendente/);assert.match(txt,/Progressões/);assert.match(txt,/Atleta C/)
})
