export type LoadStatus = 'pending' | 'partial' | 'received' | 'absent'
export type LoadSession = {
  id: string; event_id: string; event_date: string; event_title: string; event_type: 'Treino' | 'Jogo'; md_tag: string; closed_at: string | null
}
export type LoadEntry = {
  id: string; session_id: string; athlete_id: string; athlete_name: string; status: LoadStatus
  pse: number | null; minutes: number | null; load_ua: number | null; responded_at: string | null; updated_at: string
}
export function validLoad(pse: number, minutes: number): boolean {
  return Number.isInteger(pse) && pse >= 0 && pse <= 10 && Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440
}
export function loadUA(pse: number, minutes: number): number {
  if (!validLoad(pse, minutes)) throw new Error('PSE ou minutos inválidos.')
  return pse * minutes
}
function received(e: LoadEntry): boolean {
  return e.status === 'received' && e.pse !== null && e.minutes !== null && validLoad(e.pse,e.minutes)
}
export function summarize(entries: LoadEntry[]) {
  const valid = entries.filter(received)
  const loads = valid.map(e => loadUA(e.pse!,e.minutes!))
  const expected = entries.filter(e => e.status !== 'absent').length
  return { expected, responses: valid.length, pending: expected-valid.length, awaitingMinutes: entries.filter(e=>e.status==='partial').length, awaitingResponse: entries.filter(e=>e.status==='pending').length, absent: entries.length-expected,
    mean: loads.length ? loads.reduce((a,b)=>a+b,0)/loads.length : null,
    max: loads.length ? Math.max(...loads) : null, coverage: expected ? valid.length/expected : null }
}
/** For multiple sessions per day, first aggregate observed loads by athlete. Mark partial days explicitly. */
export function dailySummary(sessions: LoadSession[], entries: LoadEntry[], date: string) {
  const ids = new Set(sessions.filter(s => s.event_date===date).map(s=>s.id))
  const rows = entries.filter(e=>ids.has(e.session_id))
  const obs = new Map<string,number>(), expected = new Set<string>(), incomplete = new Set<string>()
  for (const e of rows) {
    if (e.status==='absent') continue
    expected.add(e.athlete_id)
    if (received(e)) obs.set(e.athlete_id,(obs.get(e.athlete_id)??0)+loadUA(e.pse!,e.minutes!))
    else incomplete.add(e.athlete_id)
  }
  const values=[...obs.values()]
  return { date, mean:values.length ? values.reduce((a,b)=>a+b,0)/values.length : null, observed:obs.size,
    expected:expected.size, incomplete:incomplete.size, sessions:ids.size, coverage:expected.size? obs.size/expected.size:null }
}
export function athleteWeek(sessions: LoadSession[],entries: LoadEntry[],athlete: string) {
  const ids=new Set(sessions.map(s=>s.id)); const own=entries.filter(e=>ids.has(e.session_id)&&e.athlete_id===athlete)
  const valid=own.filter(received)
  return {sum:valid.length?valid.reduce((a,e)=>a+loadUA(e.pse!,e.minutes!),0):null, ...summarize(own)}
}
/** Quote cells and neutralize spreadsheet formula injection in user-provided labels. */
export function csvCell(value: string | number | null): string {
  let s=value===null?'':String(value)
  if (typeof value==='string' && (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s))) s="'"+s
  return '"'+s.replace(/"/g,'""')+'"'
}
export function exportLoadCsv(sessions: LoadSession[],entries: LoadEntry[]) {
  const map=new Map(sessions.map(s=>[s.id,s]))
  const lines=[['Data','Evento','MD','Atleta','Situação','PSE','Minutos','Carga (UA)']]
  for (const e of entries) {
    const s=map.get(e.session_id); if(!s)continue
    lines.push([s.event_date,s.event_title,s.md_tag,e.athlete_name,e.status==='received'?'Recebido':e.status==='partial'?'Aguardando minutos':e.status==='absent'?'Ausente':'Pendente',e.pse===null?'':String(e.pse),e.minutes===null?'':String(e.minutes),received(e)?String(loadUA(e.pse!,e.minutes!)):''])
  }
  return '\uFEFF'+lines.map(row=>row.map(csvCell).join(';')).join('\r\n')
}

export const painRegions = [
 ['lombar','Região lombar'],['quadril_virilha','Quadril / virilha (adutores)'],['coxa_anterior','Anterior da coxa (quadríceps)'],
 ['coxa_posterior','Posterior da coxa (isquiotibiais)'],['joelho','Joelho'],['panturrilha','Panturrilha'],['tornozelo','Tornozelo'],['pe','Pé'],
] as const
export type PainRegion=typeof painRegions[number][0]
export type PainReport={reported:boolean|null;regions:PainRegion[];intensity:number|null;notes:string}
export type MonitoringReport=Omit<PainReport,'reported'|'intensity'>&{reported:boolean;intensity:number;responded_at:string}
export function validMonitoring(pse:number|null,pain:boolean|null,regions:PainRegion[],intensity:number|null,notes:string,declined=false){
 if(pse===null||!Number.isInteger(pse)||pse<0||pse>10||notes.length>500)return false
 if(pain===null)return declined&&regions.length===0&&intensity===null&&notes===''
 if(regions.some(r=>!painRegions.some(([id])=>r===id))||new Set(regions).size!==regions.length)return false
 return pain?regions.length>0&&intensity!==null&&Number.isInteger(intensity)&&intensity>=1&&intensity<=10:regions.length===0&&intensity===0
}
export const effortLabels=['Nenhum','Muito leve','Leve','Moderado','Moderado','Forte','Forte','Muito forte','Muito forte','Quase máximo','Máximo'] as const
export const effortColors=['#dce7ea','#c7ebce','#abe3b6','#d6e79b','#f4ec90','#ffe28b','#ffcc8a','#ffb089','#ff9b96','#f9858c','#f57883'] as const
