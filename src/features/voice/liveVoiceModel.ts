import type { PlayerAction, Period } from '../../lib/match.ts'

export type VoiceRosterPlayer={athleteId:string;athleteName:string;number:string}
export type VoiceStamp={matchId:string;sessionId:string;sector:string;period:Period;clockSeconds:number}
export type VoiceCapture={stamp:VoiceStamp;eventId:string;createdAt:string;roster:VoiceRosterPlayer[];eligibleIds:string[]}
export type LiveVoiceDraft={athleteId:string;action:PlayerAction|'';notice:string}

const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim()
const numbers:Record<string,number>={um:1,dois:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,catorze:14,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20}
const actions:Record<PlayerAction,string[]>={
 pass_ok:['passe certo','passe correto'],
 pass_bad:['passe errado'],
 tackle:['desarme'],
 interception:['interceptacao'],
 possession_loss:['perda de posse','perda de bola'],
 shot:['finalizacao para fora','finalizacao fora','chute para fora'],
 shot_on_target:['finalizacao no gol','finalizacao no alvo','chute no alvo'],
 goal:['gol'],
 assist:['assistencia'],
 foul_committed:['falta cometida'],
 foul_suffered:['falta sofrida'],
}
const finiteShirt=(s:string)=>/^\d{1,2}$/.test(s)&&Number(s)>0
function resolvePlayer(subject:string,roster:readonly VoiceRosterPlayer[]){
 const shirt=/^(?:(?:camisa|numero|jogador)\s+)?([0-9]{1,2}|[a-z]+)$/.exec(subject)
 const value=shirt?.[1]??''
 const n=finiteShirt(value)?Number(value):numbers[value]
 if(n)return roster.filter(p=>finiteShirt(p.number.trim())&&Number(p.number)===n)
 return roster.filter(p=>normalize(p.athleteName)===subject)
}

/** Exact, bounded single-command grammar; no fuzzy matching, no guesses, no official writes. */
export function inferLiveVoice(text:string,capture:VoiceCapture):LiveVoiceDraft{
 const normalized=normalize(text)
 const empty={athleteId:'',action:'' as const}
 if(!normalized||normalized.length>240)return {...empty,notice:'Não identifiquei um comando curto. Repita ou registre manualmente.'}
 if(/\b(nao|nem|errei|corrijo|corrigir|desculpa|talvez)\b/.test(normalized))return {...empty,notice:'Possível negação ou correção. Escolha os dados após conferir a fala.'}
 const matches:{action:PlayerAction;athleteId:string}[]=[]
 const possible:PlayerAction[]=[]
 for(const [action,labels] of Object.entries(actions) as [PlayerAction,string[]][]){
  for(const label of labels){
   let subject=''
   if(normalized.startsWith(label+' '))subject=normalized.slice(label.length+1).replace(/^(?:do|da|de|pelo|pela)\s+/,'')
   else if(normalized.endsWith(' '+label))subject=normalized.slice(0,-label.length-1)
   if(!subject)continue
   possible.push(action)
   for(const player of resolvePlayer(subject,capture.roster))matches.push({action,athleteId:player.athleteId})
  }
 }
 // Deduplicate only identical interpretations, never select among competing players/actions.
 const unique=[...new Map(matches.map(m=>[m.athleteId+'|'+m.action,m])).values()]
 if(unique.length!==1){
  const distinct=[...new Set(possible)]
  return {athleteId:'',action:unique.length===0&&distinct.length===1?distinct[0]!:'' ,notice:unique.length>1?'Nome ou camisa não é único. Selecione o atleta.':'Comando não identificado por completo. Confira e selecione os dados.'}
 }
 const m=unique[0]!
 if(!capture.eligibleIds.includes(m.athleteId))return {...empty,notice:'O atleta identificado não estava disponível para registro neste setor. Confira antes de registrar.'}
 return {...m,notice:''}
}

export function sameVoiceScope(capture:VoiceStamp,current:VoiceStamp|null){
 return !!current&&current.matchId===capture.matchId&&current.sessionId===capture.sessionId&&current.sector===capture.sector&&current.period===capture.period&&current.clockSeconds>=capture.clockSeconds
}
export function canConfirmLiveVoice(capture:VoiceCapture,current:VoiceStamp|null,currentEligible:readonly string[],draft:LiveVoiceDraft){
 return sameVoiceScope(capture.stamp,current)&&!!draft.action&&Object.hasOwn(actions,draft.action)&&!!draft.athleteId&&capture.eligibleIds.includes(draft.athleteId)&&currentEligible.includes(draft.athleteId)
}
