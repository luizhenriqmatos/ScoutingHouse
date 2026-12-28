/** A deterministic, private report from a freshly read atomic closing snapshot.
 * Counts observed actions, never infers unobserved performance or links assists to goals.
 */
import {activeEvents, actionLabel, byTacticalOrder, emptyTotals, isPlayerAction, minuteLabel, minutesPlayed, periodLabel, primaryPosition, reportCollective, reportPlayerTotals, roundMinutes, withDerivedReds, type EventKind, type MatchEvent, type Period, type PlayerTotals} from './match.ts'
import type {MatchPlayer, MatchRow} from './matchSync.ts'

type Extra = { passes:number; shotsOffTarget:number; ballActions:number; yellowCards:number; redCards:number; offsides:number }
export type ReportStats = PlayerTotals & Extra
type TeamStats = ReportStats & { goalsFor:number; goalsAgainst:number; cornersFor:number; cornersAgainst:number }
export type ReportPlayer = {athleteId:string; name:string; number:string; position:string; minutes:number; participated:boolean; stats:ReportStats}
type Rank = {label:string; entries:{athleteId:string; name:string; value:string}[]}
export const COVERAGE_NOTE='Cobertura não aferida: os números representam os lances registrados, não necessariamente todos os lances da partida. Zero significa nenhum registro confirmado.'
export const METHOD_NOTE='Finalizações no alvo incluem gols; finalizações totais = fora + no alvo. Ações com bola = passes tentados + perdas de posse + finalizações totais (sem contar gols duas vezes). Progressões, posse percentual e dados do adversário além dos eventos coletados não são calculados.'
export const reportPercent=(n:number,d:number)=>d>0?((100*n/d).toFixed(1).replace('.',',')+'%'):'—'
const disciplineKinds=['cartao_amarelo','cartao_vermelho','cartao_vermelho_2o_amarelo','impedimento'] as const
const relevantKinds:EventKind[]=['goal','assist','opponent_goal',...disciplineKinds]
const extra=(stats:PlayerTotals,events:MatchEvent[]):ReportStats=>({
 ...stats,passes:stats.accuratePasses+stats.wrongPasses,shotsOffTarget:stats.shots-stats.shotsOnTarget,
 ballActions:stats.accuratePasses+stats.wrongPasses+stats.possessionLoss+stats.shots,
 yellowCards:events.filter(e=>e.kind==='cartao_amarelo').length,
 redCards:events.filter(e=>e.kind==='cartao_vermelho'||e.kind==='cartao_vermelho_2o_amarelo').length,
 offsides:events.filter(e=>e.kind==='impedimento').length,
})
function collectiveStats(events:MatchEvent[],period?:Period):TeamStats{
 const total=reportCollective(events,period)
 return {...total,...extra(total,activeEvents(withDerivedReds(events)).filter(e=>!period||e.period===period))}
}
const labelFor=(p:ReportPlayer)=>p.number?p.number+' · '+p.name:p.name
function rank(players:ReportPlayer[],label:string,score:(p:ReportPlayer)=>number,format:(p:ReportPlayer)=>string=(p)=>String(score(p)),limit=3,eligible:(p:ReportPlayer)=>boolean=()=>true):Rank|null{
 const sorted=players.filter(p=>eligible(p)&&score(p)>0).sort((a,b)=>score(b)-score(a))
 if(!sorted.length)return null
 const cutoff=score(sorted[Math.min(sorted.length,limit)-1])
 return {label,entries:sorted.filter(p=>score(p)>=cutoff).map(p=>({athleteId:p.athleteId,name:labelFor(p),value:format(p)}))}
}
const compact=(items:(Rank|null)[]):Rank[]=>items.filter((r):r is Rank=>r!==null)
function unique(ids:string[],what:string){if(new Set(ids).size!==ids.length)throw new Error('Identificador duplicado: '+what+'. Confira os registros antes de emitir.')}
export function buildPostMatchReport(match:MatchRow,players:MatchPlayer[],events:MatchEvent[],clubName:string){
 if(match.status!=='finished'||match.atomicCloseVersion!==1||!match.sessionsGeneratedAt)throw new Error('O relatório exige fechamento seguro confirmado pelo servidor.')
 if(!players.length)throw new Error('Relação de atletas ausente. Não é possível emitir o relatório.')
 unique(players.map(p=>p.athleteId),'atleta');unique(events.map(e=>e.id),'evento')
 const official=activeEvents(events)
 const ids=new Set(players.map(p=>p.athleteId))
 if(official.some(e=>(isPlayerAction(e.kind)&&!e.athleteId)||(e.athleteId&&!ids.has(e.athleteId))))throw new Error('Há lance confirmado sem atleta na relação. Confira os registros.')
 const started=new Set(official.filter(e=>e.kind==='period_start'||e.kind==='period_end').map(e=>e.period))
 if(!started.size||[...started].some(p=>!official.some(e=>e.period===p&&e.kind==='period_end')))throw new Error('Minutagem sem encerramento confirmado. Confira os períodos.')
 const totals=reportPlayerTotals(official)
 const minutes=minutesPlayed(players,official)
 const derived=activeEvents(withDerivedReds(official))
 const rows:ReportPlayer[]=[...players].sort(byTacticalOrder).map(p=>{
   const stats=extra(totals.get(p.athleteId)??emptyTotals(),derived.filter(e=>e.athleteId===p.athleteId))
   const seconds=minutes.get(p.athleteId)??0
   return {athleteId:p.athleteId,name:p.athleteName,number:p.number,position:primaryPosition(p.positions)??p.positions??'—',minutes:roundMinutes(seconds),participated:p.starter||seconds>0||derived.some(e=>e.athleteId===p.athleteId&&e.kind==='sub_in'),stats}
 })
 const total=collectiveStats(official)
 const highlights=compact([
  rank(rows,'Mais passes certos',p=>p.stats.accuratePasses),
  rank(rows,'Mais desarmes',p=>p.stats.tackles),
  rank(rows,'Mais interceptações',p=>p.stats.interceptions),
  rank(rows,'Mais ações com bola',p=>p.stats.ballActions),
  rank(rows,'Melhor aproveitamento de passes',p=>p.stats.accuratePasses/p.stats.passes,p=>reportPercent(p.stats.accuratePasses,p.stats.passes)+' ('+p.stats.accuratePasses+'/'+p.stats.passes+')',1,p=>p.stats.passes>=10),
  rank(rows,'Mais finalizações',p=>p.stats.shots),
  rank(rows,'Mais faltas sofridas',p=>p.stats.foulsSuffered),
  rank(rows,'Gols',p=>p.stats.goals),rank(rows,'Assistências',p=>p.stats.assists),
 ])
 const attention=compact([
  rank(rows,'Perdas de posse registradas',p=>p.stats.possessionLoss),
  rank(rows,'Faltas cometidas registradas',p=>p.stats.foulsCommitted),
  rank(rows,'Passes errados registrados',p=>p.stats.wrongPasses),
  rank(rows,'Cartões amarelos',p=>p.stats.yellowCards),
  rank(rows,'Cartões vermelhos',p=>p.stats.redCards),
  rank(rows,'Impedimentos registrados',p=>p.stats.offsides),
 ])
 const reviewCount=events.filter(e=>!e.deletedAt&&(e.status==='revisao'||e.status==='duplicata_suspeita')).length
 const nameMap=new Map(rows.map(p=>[p.athleteId,labelFor(p)]))
 const relevant=derived.filter(e=>relevantKinds.includes(e.kind)).sort((a,b)=>a.period-b.period||a.clockSeconds-b.clockSeconds||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)).map(e=>({id:e.id,time:minuteLabel(e.period,e.clockSeconds),action:actionLabel(e.kind),athlete:e.athleteId?nameMap.get(e.athleteId)??'Não identificado':e.kind==='opponent_goal'?'Adversário':'Equipe'}))
 return {matchId:match.id,clubName:clubName||'Equipe',opponent:match.opponent||'Adversário',category:match.category,date:match.matchDate,closedAt:match.sessionsGeneratedAt,
  total,players:rows,periods:[...started].sort((a,b)=>a-b).map(p=>({label:periodLabel(p),total:collectiveStats(official,p)})),
  highlights,attention,relevant,reviewCount,excludedCount:events.length-official.length,confirmedCount:official.length,
  status:reviewCount?'Revisão pendente':'Para conferência da comissão'}
}
export type PostMatchReport=ReturnType<typeof buildPostMatchReport>
export const INDIVIDUAL_COLUMNS=[
 ['accuratePasses','PC','Passes certos'],['wrongPasses','PE','Passes errados'],['tackles','DES','Desarmes'],['interceptions','INT','Interceptações'],
 ['possessionLoss','PP','Perdas de posse'],['shotsOffTarget','FF','Finalizações fora'],['shotsOnTarget','FG','Finalizações no alvo (inclui gols)'],['shots','FT','Finalizações totais'],
 ['goals','G','Gols'],['foulsCommitted','FC','Faltas cometidas'],['foulsSuffered','FS','Faltas sofridas'],['assists','AST','Assistências'],
 ['yellowCards','CA','Amarelos'],['redCards','CV','Vermelhos'],['offsides','IMP','Impedimentos'],
] as const satisfies ReadonlyArray<readonly [keyof ReportStats,string,string]>
export const COLLECTIVE_COLUMNS=[...INDIVIDUAL_COLUMNS,['passes','PT','Passes tentados'],['ballActions','AB','Ações com bola'],['cornersFor','EF','Escanteios a favor'],['cornersAgainst','EC','Escanteios contra'],['goalsAgainst','GC','Gols sofridos']] as const satisfies ReadonlyArray<readonly [keyof TeamStats,string,string]>
function csvCell(value:string|number){
 // Excel/Sheets must treat text supplied by users as text, not executable formulas.
 let s=String(value)
 if(typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
}
export function reportCsv(r:PostMatchReport){
 const heading=['Partida','Clube','Adversário','Categoria','Data','Estado','Cobertura','Em revisão','Nº','Atleta','Posição','Minutos','Participou',...INDIVIDUAL_COLUMNS.map(c=>c[2]),'Aproveitamento de passes','Ações com bola']
 const rows=r.players.map(p=>[r.matchId,r.clubName,r.opponent,r.category,r.date,r.status,'Cobertura não aferida',r.reviewCount,p.number,p.name,p.position,p.minutes,p.participated?'Sim':'Não',...INDIVIDUAL_COLUMNS.map(([k])=>p.stats[k]),reportPercent(p.stats.accuratePasses,p.stats.passes),p.stats.ballActions])
 return '\uFEFF'+[heading,...rows].map(cols=>cols.map(csvCell).join(';')).join('\r\n')
}
export function reportPlainText(r:PostMatchReport){
 const list=(items:Rank[])=>items.map(x=>x.label+': '+x.entries.map(e=>e.name+' ('+e.value+')').join(', '))
 return [r.clubName+' '+r.total.goalsFor+' × '+r.total.goalsAgainst+' '+r.opponent,r.category+' · '+r.date,'USO INTERNO · '+r.status,'Registros excluídos: '+r.excludedCount+'; em revisão: '+r.reviewCount,COVERAGE_NOTE,METHOD_NOTE,'','LANCES RELEVANTES',...r.relevant.map(e=>e.time+' · '+e.action+' · '+e.athlete),'','COLETIVO',...COLLECTIVE_COLUMNS.map(([k,,label])=>label+': '+r.total[k]),'Aproveitamento de passes: '+reportPercent(r.total.accuratePasses,r.total.passes),'','DESTAQUES',...list(r.highlights),'','PONTOS DE ATENÇÃO',...list(r.attention),'','INDIVIDUAL',...r.players.map(p=>labelFor(p)+' · '+p.position+' · '+p.minutes+" min · "+(p.participated?'Participou':'Não entrou')+' · '+INDIVIDUAL_COLUMNS.map(([k,short])=>short+': '+p.stats[k]).join(' | '))].join('\n')
}
