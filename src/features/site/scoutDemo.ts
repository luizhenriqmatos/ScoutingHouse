import {reportCollective,type MatchEvent,type EventKind} from '../../lib/match.ts'
/** Fictional sequence only: no server, no storage, no tracking or real players. */
const make=(id:string,kind:EventKind,athleteId:string,seconds:number):MatchEvent=>({id,kind,athleteId,period:1,clockSeconds:seconds,createdBy:'demo',createdAt:'2027-01-01T00:00:00Z',deletedAt:null,status:'confirmado'})
const seed:MatchEvent[]=[
 ...Array.from({length:6},(_,i)=>make('pc'+i,'pass_ok','7',180+i*10)),
 ...Array.from({length:2},(_,i)=>make('pe'+i,'pass_bad','8',280+i*10)),
 make('fora','shot','9',600),
]
export const DEMO_STEPS=[
 {kind:'pass_ok',title:'Passe certo',button:'Registrar passe certo',player:'08',time:"12'",event:make('demo-pass','pass_ok','8',720),path:'M 218 181 Q 300 120 407 123',point:[407,123]},
 {kind:'shot_on_target',title:'Finalização no alvo',button:'Registrar finalização no alvo',player:'09',time:"13'",event:make('demo-shot','shot_on_target','9',780),path:'M 407 123 Q 485 92 557 155',point:[557,155]},
 {kind:'goal',title:'Gol',button:'Registrar gol',player:'09',time:"14'",event:make('demo-goal','goal','9',840),path:'M 442 204 Q 524 172 575 163',point:[575,163]},
] as const
export function scoutDemoState(progress:number){
 const count=Number.isFinite(progress)?Math.max(0,Math.min(DEMO_STEPS.length,Math.trunc(progress))):0
 const committed=DEMO_STEPS.slice(0,count)
 const stats=reportCollective([...seed,...committed.map(s=>s.event)])
 return {count,stats,complete:count===DEMO_STEPS.length,committed,last:committed.at(-1)??null,next:DEMO_STEPS[count]??null}
}
