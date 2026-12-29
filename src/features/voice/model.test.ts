import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseVoice,reportVoice,isReviewable,voiceCsv,voiceReviewCsv} from './model.ts'
const words=(t:string)=>t.split(' ').map((text,i)=>({text,start:i*.1,end:i*.1+.1}))
test('ordem natural, múltiplos lances, ordem inversa, números por extenso',()=>{
 const r=parseVoice(words('um passe certo do 7, passe errado do 1, camisa seis interceptação'))
 assert.deepEqual(r.map(d=>[d.shirt,d.action,d.status]),[['7','pass_ok','pending'],['1','pass_bad','pending'],['6','interception','pending']])
})
test('finalização ambígua nunca vira gol e camisa ausente não é inventada',()=>{
 const r=parseVoice(words('finalização do gol do 9. passe certo do...'))
 assert.ok(r.length);assert.ok(r.every(d=>d.action!=='goal'));assert.ok(r.some(d=>!d.shirt))
})
test('repetição próxima exige revisão, nenhum evento é confirmado automaticamente',()=>{
 const r=parseVoice(words('passe certo do 7, passe certo do 7'))
 assert.equal(r.length,2);assert.ok(r.every(d=>d.status==='pending'&&d.warning.includes('Repetição')))
})
test('somente confirmados com camisa unívoca entram no relatório; CSV seguro',()=>{
 const r=parseVoice(words('passe certo do 7, passe errado do 1, desarme do 6'))
 const roster=[{number:'7',name:'=SUM(1,1)'},{number:'1',name:'A'},{number:'6',name:'B'},{number:'06',name:'C'}]
 r[0]!.status='confirmed';r[2]!.status='confirmed'
 assert.equal(isReviewable(r[2]!,roster),false)
 const rep=reportVoice(r,roster);assert.equal(rep.confirmed,1);assert.equal(rep.passAccuracy,100);assert.equal(rep.pending,2)
 assert.ok(voiceCsv(r,roster).includes("'=SUM"));assert.ok(!voiceCsv(r,roster).includes('Passe errado'))
})

test('sem elenco cadastrado: relatório por camisa, sem inventar atleta',()=>{
 const r=parseVoice(words('passe certo do 7'));r[0]!.status='confirmed'
 const report=reportVoice(r,[]);assert.equal(report.confirmed,1);assert.equal(report.players[0]!.name,'Camisa não cadastrada')
})

test('exporta todas as decisões sem tornar pendentes ou descartados oficiais',()=>{
 const rows=parseVoice(words('passe certo do 7, passe errado do 1, desarme do 6'))
 rows[0]!.status='confirmed';rows[1]!.status='discarded';rows[2]!.source='=IMPORT(1)'
 const csv=voiceReviewCsv(rows,[{number:'7',name:'Atleta'}])
 assert.match(csv,/Confirmado/);assert.match(csv,/Descartado/);assert.match(csv,/Pendente/)
 assert.ok(csv.includes("'=IMPORT(1)"));assert.equal(csv.split('\r\n').length,4)
 assert.equal(reportVoice(rows,[]).confirmed,1)
})
test('tempo inválido impede confirmação e não entra em relatório ou CSV oficial',()=>{
 const rows=parseVoice(words('passe certo do 7'));rows[0]!.time=NaN;rows[0]!.status='confirmed'
 assert.equal(isReviewable(rows[0]!,[]),false);assert.equal(reportVoice(rows,[]).pending,1)
 assert.ok(!voiceCsv(rows,[]).includes('Passe certo'));assert.match(voiceReviewCsv(rows,[]),/Inválido/)
})
