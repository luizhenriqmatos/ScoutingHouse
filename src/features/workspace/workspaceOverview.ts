import type {Athlete,CalendarEvent,CategoryData} from '../../types/index.ts'
import {primaryPosition,positionCodes} from '../../lib/match.ts'
import {addDays,fromIsoDate,toIsoDate,weekStart} from '../../shared/lib/dates.ts'

const order = (a:CalendarEvent,b:CalendarEvent)=>a.date.localeCompare(b.date)||(a.time||'99:99').localeCompare(b.time||'99:99')||a.id.localeCompare(b.id)
export function buildWorkspaceOverview(data:CategoryData,today:string){
 const events=[...data.events].sort(order)
 const upcoming=events.filter(e=>e.date>=today)
 const first=weekStart(fromIsoDate(today))
 const week=Array.from({length:7},(_,i)=>{
  const date=toIsoDate(addDays(first,i))
  return {date,events:events.filter(e=>e.date===date)}
 })
 const rosterIds=new Set(data.athletes.map(a=>a.id))
 const evaluated=new Set((data.evaluations??[]).filter(e=>rosterIds.has(e.athleteId)).map(e=>e.athleteId)).size
 const linked=new Map<string,{sessions:number;hasMatch:boolean}>()
 for(const s of data.sessions){
  if(!s.eventId)continue
  const prev=linked.get(s.eventId)??{sessions:0,hasMatch:false}
  linked.set(s.eventId,{sessions:prev.sessions+1,hasMatch:prev.hasMatch||Boolean(s.matchId)})
 }
 // A record is evidence of a linked session, not proof of coverage or final game status.
 const last=[...events].reverse().find(e=>e.date<=today&&linked.has(e.id))
 return {nextEvent:upcoming[0]??null,nextMatch:upcoming.find(e=>e.type==='Jogo')??null,
  todayCount:events.filter(e=>e.date===today).length, week,weekCount:week.reduce((n,d)=>n+d.events.length,0),
  rosterCount:data.athletes.length,withoutPosition:data.athletes.filter(a=>!primaryPosition(a.positions)).length,evaluated,
  recordedEvent:last?{event:last,sessions:linked.get(last.id)!.sessions,hasMatch:last.type==='Jogo'&&linked.get(last.id)!.hasMatch}:null}
}
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
export function matchesRosterSearch(athlete:Athlete,query:string){
 const q=normalize(query)
 if(!q)return true
 const haystack=normalize([athlete.name,athlete.number,athlete.positions,...positionCodes(athlete.positions)].join(' '))
 return q.split(/\s+/).every(word=>haystack.includes(word))
}
