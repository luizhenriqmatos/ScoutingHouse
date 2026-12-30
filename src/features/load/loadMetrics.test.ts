import test from 'node:test'
import assert from 'node:assert/strict'
import { loadUA,validLoad,summarize,dailySummary,athleteWeek,exportLoadCsv,csvCell,validMonitoring,type LoadEntry,type LoadSession } from './loadMetrics.ts'
const session=(id:string,date='2026-12-16'):LoadSession=>({id,event_id:id,event_date:date,event_title:'Treino',event_type:'Treino',md_tag:'MD-4',closed_at:null})
const row=(id:string,athlete:string,pse:number|null,minutes:number|null,status:LoadEntry['status']='received',s='s1'):LoadEntry=>({id,session_id:s,athlete_id:athlete,athlete_name:athlete,pse,minutes,status,load_ua:pse===null||minutes===null?null:pse*minutes,responded_at:null,updated_at:''})
test('carga = PSE × minutos; zero explícito válido',()=>{assert.equal(loadUA(7,90),630);assert.equal(loadUA(0,45),0)})
test('rejeita NaN, decimal, PSE fora da faixa e minutos inválidos',()=>{for(const [p,m] of [[-1,90],[11,90],[7.1,90],[7,0],[7,1441],[7,10.5],[NaN,30],[4,Infinity]]){assert.equal(validLoad(p,m),false);assert.throws(()=>loadUA(p,m))}})
test('modelo diário: 535 UA, 75% de cobertura sem imputar zero',()=>{const values=[[7,90],[6,80],[8,90],[5,60],[7,90],[6,75]];const rows=values.map(([p,m],i)=>row('r'+i,'a'+i,p,m));rows.push(row('p1','a7',null,null,'pending'),row('p2','a8',null,null,'pending'));assert.deepEqual(summarize(rows),{expected:8,responses:6,pending:2,awaitingMinutes:0,awaitingResponse:2,absent:0,mean:535,max:720,coverage:.75})})
test('sem respostas é null, não zero; ausência excluída da cobertura',()=>{assert.deepEqual(summarize([row('a','a',null,null,'absent'),row('b','b',null,null,'pending')]),{expected:1,responses:0,pending:1,awaitingMinutes:0,awaitingResponse:1,absent:1,mean:null,max:null,coverage:0});assert.equal(summarize([]).coverage,null)})
test('várias sessões: primeiro soma por atleta, não média de respostas',()=>{const sessions=[session('s1'),session('s2')];const rows=[row('1','A',5,60,'received','s1'),row('2','A',4,30,'received','s2'),row('3','B',7,90,'received','s1'),row('4','B',null,null,'pending','s2'),row('5','C',null,null,'pending','s2')];const result=dailySummary(sessions,rows,'2026-12-16');assert.equal(result.mean,525);assert.equal(result.observed,2);assert.equal(result.expected,3);assert.equal(result.incomplete,2)})
test('dia vazio e histórico parcial não são zeros',()=>{const s=[session('s1'),session('s2','2026-12-17')];const e=[row('1','A',7,90),row('2','A',null,null,'pending','s2')];assert.equal(dailySummary(s,e,'2026-12-18').mean,null);assert.equal(athleteWeek(s,e,'A').sum,630);assert.equal(athleteWeek(s,e,'A').pending,1);assert.equal(athleteWeek(s,e,'B').sum,null)})
test('CSV protege fórmulas e omite carga de pendentes',()=>{assert.equal(csvCell('=cmd'),'"\'=cmd"');assert.equal(csvCell('teste;"a"'),'"teste;""a"""');const csv=exportLoadCsv([session('s1')],[row('a','A',7,90),row('p','B',null,null,'pending')]);assert.match(csv,/"630"/);assert.match(csv,/"Pendente";"";"";""/);assert.match(csv,/^\uFEFF/)})

test('PSE recebido sem minutos fica separado e não cria carga',()=>{
 const rows=[row('1','A',7,null,'partial'),row('2','B',null,80,'pending'),row('3','C',6,60,'received')]
 const s=summarize(rows);assert.equal(s.awaitingMinutes,1);assert.equal(s.awaitingResponse,1);assert.equal(s.responses,1);assert.equal(s.mean,360)
 assert.match(exportLoadCsv([session('s1')],rows),/"Aguardando minutos";"7";"";""/)
})
test('monitoramento exige escolha explícita, região válida, intensidade e notas limitadas',()=>{
 assert.equal(validMonitoring(0,false,[],0,''),true)
 assert.equal(validMonitoring(7,true,['joelho','panturrilha'],4,'Relato'),true)
 assert.equal(validMonitoring(7,null,[],null,''),false)
 assert.equal(validMonitoring(7,null,[],null,'',true),true)
 assert.equal(validMonitoring(7,null,[],null,'nota',true),false)
 assert.equal(validMonitoring(7,true,['joelho','joelho'],3,''),false)
 assert.equal(validMonitoring(7,true,[],3,''),false)
 assert.equal(validMonitoring(7,false,[],3,''),false)
 assert.equal(validMonitoring(7,true,['joelho'],0,''),false)
 assert.equal(validMonitoring(7,true,['joelho'],10,'a'.repeat(501)),false)
})
