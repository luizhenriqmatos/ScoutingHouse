import type { PlayerAction } from '../../lib/match.ts'

export const voiceActions: ReadonlyArray<[PlayerAction,string]> = [
 ['pass_ok','Passe certo'],['pass_bad','Passe errado'],['interception','Interceptação'],
 ['tackle','Desarme'],['possession_loss','Perda de posse'],['shot','Finalização para fora'],
 ['shot_on_target','Finalização no gol'],['goal','Gol'],['assist','Assistência'],
 ['foul_committed','Falta cometida'],['foul_suffered','Falta sofrida']
]
export type Word = {start:number;end:number;text:string}
export type Draft = {id:string;time:number;shirt:string;action:PlayerAction|'';source:string;warning:string;status:'pending'|'confirmed'|'discarded'}
const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').trim()
const numbers:Record<string,number>={um:1,dois:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,catorze:14,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20}
const aliases:Record<string,PlayerAction>={
 'passe certo':'pass_ok','passe correto':'pass_ok','passe errado':'pass_bad',
 'passa certo':'pass_ok','passa errado':'pass_bad','interceptacao':'interception',
 'interseptacao':'interception','desarme':'tackle','perda de posse':'possession_loss',
 'perca de posse':'possession_loss','perda de bola':'possession_loss','perca de bola':'possession_loss',
 'finalizacao para fora':'shot','finalizacao fora':'shot','chute para fora':'shot',
 'finalizacao no gol':'shot_on_target','finalizacao no alvo':'shot_on_target','chute no alvo':'shot_on_target',
 'gol':'goal','assistencia':'assist','falta cometida':'foul_committed','falta sofrida':'foul_suffered'
}
const a=Object.keys(aliases).sort((x,y)=>y.length-x.length).join('|')
const n='(?:[0-9]{1,2}|'+Object.keys(numbers).join('|')+')'
const after=new RegExp('\\b('+a+')\\s+(?:do|da|de|pelo|no)\\s+(?:(?:camisa|jogador|numero)\\s+)*('+n+')\\b','g')
const before=new RegExp('\\b(?:camisa|jogador|numero)\\s+(?:numero\\s+)?('+n+')\\s+('+a+')\\b','g')
const mentions=/\b(?:passe|passa|passato|interceptacao|interseptacao|desarme|perda|perca|finalizacao|chute|gol|assistencia|falta|escanteio|cartao|impedimento|defesa)\b/g
export const timeLabel=(s:number)=>[Math.floor(s/60),Math.floor(s%60)].map(x=>String(x).padStart(2,'0')).join(':')
export function parseVoice(words:Word[]):Draft[]{
 // Separate speech by a pause; never invent a number from adjacent commentary.
 const groups:Word[][]=[]
 for(const w of words){const g=groups.at(-1);if(!g||w.start-g.at(-1)!.end>2.5||/[.!?]$/.test(g.at(-1)!.text.trim()))groups.push([w]);else g.push(w)}
 const rows:Draft[]=[]
 for(const g of groups){
  const spans:{lo:number;hi:number;word:Word}[]=[];let text=''
  for(const w of g){const v=normalize(w.text);if(!v)continue;if(text)text+=' ';const lo=text.length;text+=v;spans.push({lo,hi:text.length,word:w})}
  const candidates:{start:number;end:number;shirt:string;action:PlayerAction|'';warning:string}[]=[]
  for(const [re,reverse] of [[after,false],[before,true]] as const){
   re.lastIndex=0
   for(const m of text.matchAll(re)){const v=m[reverse?1:2]!,phrase=m[reverse?2:1]!
    const shirt=String(numbers[v]??Number(v)),start=m.index!,end=start+m[0].length
    if(candidates.some(x=>start<x.end&&end>x.start))continue
    const context=text.slice(Math.max(0,start-45),end)
    const ambiguous=phrase==='gol'&&/\b(finalizacao|chute|cara)\b/.test(context)
    const warning=ambiguous?'Finalização ou gol? Confirme no áudio.':/\b(nao|nem|errei|corrig|corrigir|desculpa)\b/.test(text)?'Possível correção ou negação.':phrase.startsWith('passa ')||phrase==='interseptacao'?'Grafia reconhecida: conferir.':''
    candidates.push({start,end,shirt,action:ambiguous?'':aliases[phrase]!,warning})
   }
  }
  mentions.lastIndex=0
  for(const m of text.matchAll(mentions)){const start=m.index!;if(!candidates.some(c=>c.start<=start&&start<c.end))candidates.push({start,end:start+m[0].length,shirt:'',action:'',warning:'Menção incompleta ou ambígua; ouça o trecho.'})}
  for(const c of candidates.sort((x,y)=>x.start-y.start)){
   const start=spans.find(s=>s.lo<=c.start&&s.hi>c.start)?.word.start??g[0]!.start
   rows.push({id:'voice-'+rows.length,time:start,shirt:c.shirt,action:c.action,source:g.map(x=>x.text.trim()).join(' '),warning:c.warning,status:'pending'})
  }
 }
 // Repeated mentions: mark both for human review, never silently deduplicate.
 for(let i=1;i<rows.length;i++){const p=rows[i-1]!,r=rows[i]!;if(r.action&&r.shirt&&p.action===r.action&&p.shirt===r.shirt&&r.time-p.time<10){for(const v of [p,r])v.warning=[v.warning,'Repetição próxima: confira se foram dois lances.'].filter(Boolean).join(' ')}}
 return rows
}
export function isReviewable(d:Draft,roster:readonly {number:string}[]):boolean{
 return Number.isFinite(d.time)&&d.time>=0&&!!d.action&&voiceActions.some(([key])=>key===d.action)&&/^\d{1,2}$/.test(d.shirt)&&Number(d.shirt)>0&&roster.filter(a=>a.number.trim()!==''&&Number(a.number)===Number(d.shirt)).length<=1
}
export function reportVoice(drafts:Draft[],roster:readonly {number:string;name:string}[]){
 const confirmed=drafts.filter(d=>d.status==='confirmed'&&isReviewable(d,roster)&&Number.isFinite(d.time)&&d.time>=0)
 const totals=Object.fromEntries(voiceActions.map(([a])=>[a,0])) as Record<PlayerAction,number>
 const players=new Map<string,{name:string;number:string;counts:Record<PlayerAction,number>}>()
 for(const d of confirmed){const key=String(Number(d.shirt));const athlete=roster.find(a=>a.number.trim()!==''&&Number(a.number)===Number(key))
  if(!players.has(key))players.set(key,{name:athlete?.name??'Camisa não cadastrada',number:key,counts:Object.fromEntries(voiceActions.map(([a])=>[a,0])) as Record<PlayerAction,number>})
  const action=d.action as PlayerAction;players.get(key)!.counts[action]++;totals[action]++}
 const attempts=totals.pass_ok+totals.pass_bad
 return {confirmed:confirmed.length,pending:drafts.filter(d=>d.status==='pending'||d.status==='confirmed'&&!isReviewable(d,roster)).length,discarded:drafts.filter(d=>d.status==='discarded').length,totals,players:[...players.values()].sort((x,y)=>Number(x.number)-Number(y.number)),passAccuracy:attempts?totals.pass_ok/attempts*100:null}
}
export const csvCell=(value:unknown)=>'"'+String(value??'').replace(/^\s*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"'
export function voiceCsv(drafts:Draft[],roster:readonly {number:string;name:string}[],sources?:string[]){
 const rows=[['Tempo na gravação','Camisa','Atleta','Ação','Situação',...(sources?['Gravação']:[])]]
 for(const d of drafts.filter(x=>x.status==='confirmed'&&isReviewable(x,roster)))rows.push([timeLabel(d.time),d.shirt,roster.find(a=>a.number.trim()!==''&&Number(a.number)===Number(d.shirt))?.name??'Camisa não cadastrada',voiceActions.find(([a])=>a===d.action)![1],'Confirmado para relatório de áudio',...(sources?[d.source.split(' | ')[0]??'']:[])])
 return '\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')
}

/** Recovery/audit export: all candidates, never an official match report. */
export function voiceReviewCsv(drafts:Draft[],roster:readonly {number:string;name:string}[]){
 const rows=[['Tempo na gravação','Camisa','Atleta','Ação sugerida','Situação da revisão','Aviso','Trecho reconhecido']]
 for(const d of drafts){
  const known=d.shirt?roster.filter(a=>a.number.trim()!==''&&Number(a.number)===Number(d.shirt)):[]
  const athlete=known.length===1?known[0]!.name:known.length>1?'Camisa ambígua':d.shirt?'Camisa não cadastrada':'Não identificado'
  const status=d.status==='discarded'?'Descartado':d.status==='confirmed'&&isReviewable(d,roster)?'Confirmado':'Pendente'
  rows.push([Number.isFinite(d.time)&&d.time>=0?timeLabel(d.time):'Inválido',d.shirt,athlete,voiceActions.find(([a])=>a===d.action)?.[1]??'Não identificada',status,d.warning,d.source])
 }
 return '\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')
}
