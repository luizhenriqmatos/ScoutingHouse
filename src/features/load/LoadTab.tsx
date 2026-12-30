import { useEffect,useMemo,useState } from 'react'
import { Activity,CalendarDays,Check,ChevronLeft,ChevronRight,ClipboardCopy,Download,Link2,Lock,Printer,RefreshCw,Users } from 'lucide-react'
import type { Athlete,CalendarEvent,CategoryId } from '../../types'
import { addDays,formatDate,formatDayMonth,fromIsoDate,todayIso,toIsoDate,weekStart } from '../../shared/lib/dates'
import { downloadBlob } from '../../lib/download'
import { athleteWeek,dailySummary,exportLoadCsv,loadUA,summarize,validLoad,painRegions,type MonitoringReport,type LoadEntry,type LoadSession,type LoadStatus } from './loadMetrics'
import { closeLoad,correctLoad,issueLink,loadAudit,loadWeek,openLoad,readMonitoring,setLoadMinutes } from './loadApi'
import './load.css'

type Props={teamId:string|null; clubName:string; category:CategoryId; athletes:Athlete[]; events:CalendarEvent[]; initialEvent:CalendarEvent|null; readOnly:boolean; syncForLoad:()=>Promise<void>}
const fmt=(n:number|null)=>n===null?'—':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(n)
const statusText={pending:'Pendente',partial:'Aguardando minutos',received:'Recebido',absent:'Ausente'}
const weekdays=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
type ActionLink={name:string;url:string}
type Audit=Awaited<ReturnType<typeof loadAudit>>
function weekOf(iso:string){return toIsoDate(weekStart(fromIsoDate(iso)))}
function buildLink(token:string){const url=new URL('/app',window.location.origin);url.hash='pse='+token;return url.toString()}
export function LoadTab({teamId,clubName,category,athletes,events,initialEvent,readOnly,syncForLoad}:Props){
  const [week,setWeek]=useState(()=>weekOf(initialEvent?.date??todayIso()))
  const [selected,setSelected]=useState(initialEvent?.id??'')
  const [snapshot,setSnapshot]=useState<{week:string;sessions:LoadSession[];entries:LoadEntry[]}|null>(null)
  const [revision,setRevision]=useState(0)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [link,setLink]=useState<ActionLink|null>(null)
  const [correction,setCorrection]=useState<LoadEntry|null>(null)
  const [audit,setAudit]=useState<Audit|null>(null)
  const [monitoring,setMonitoring]=useState<{entry:LoadEntry;session:LoadSession;data:MonitoringReport|null}|null>(null)
  const [roster,setRoster]=useState<string[]>(()=>athletes.map(a=>a.id))
  const [individual,setIndividual]=useState('')
  const [rowFilter,setRowFilter]=useState<'all'|LoadStatus>('all')
  const dates=useMemo(()=>Array.from({length:7},(_,i)=>toIsoDate(addDays(fromIsoDate(week),i))),[week])
  const end=dates[6]
  useEffect(()=>{
    let cancelled=false
    setLoading(true);setError('');setLink(null);setCorrection(null);setAudit(null);setMonitoring(null)
    if(!teamId){setLoading(false);return}
    loadWeek(teamId,category,week,end).then(data=>{if(!cancelled)setSnapshot({week,...data})}).catch(err=>{if(!cancelled){setError(err instanceof Error?err.message:'Falha ao carregar cargas.')}}).finally(()=>{if(!cancelled)setLoading(false)})
    return()=>{cancelled=true}
  },[teamId,category,week,end,revision])
  useEffect(()=>{
    if(!teamId||busy||link||correction||monitoring||audit)return
    let active=true,refreshing=false
    const refresh=async()=>{if(!active||refreshing||document.visibilityState!=='visible'||!navigator.onLine)return;refreshing=true;try{
      const next=await loadWeek(teamId,category,week,end)
      if(active)setSnapshot({week,...next})
    }catch{/* A poll failure never replaces the last confirmed snapshot. Manual refresh reports errors. */}finally{refreshing=false}}
    const interval=window.setInterval(()=>void refresh(),15000)
    return()=>{active=false;window.clearInterval(interval)}
  },[teamId,category,week,end,busy,link,correction,monitoring,audit,revision])
  const currentSnapshot=snapshot?.week===week?snapshot:null
  const sessions=currentSnapshot?.sessions??[],entries=currentSnapshot?.entries??[]
  const options=useMemo(()=>{
    const byId=new Map<string,{id:string;date:string;title:string;tag:string}>()
    events.filter(e=>e.date>=week&&e.date<=end).forEach(e=>byId.set(e.id,{id:e.id,date:e.date,title:e.title,tag:e.mdTag}))
    sessions.forEach(s=>byId.set(s.event_id,{id:s.event_id,date:s.event_date,title:s.event_title,tag:s.md_tag}))
    return [...byId.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title))
  },[events,sessions,week,end])
  useEffect(()=>{if(!options.some(o=>o.id===selected))setSelected(options[0]?.id??'')},[options,selected])
  useEffect(()=>{setRoster(athletes.map(a=>a.id));setCorrection(null);setLink(null);setAudit(null);setMonitoring(null);setRowFilter('all')},[selected,athletes.map(a=>a.id).join('|')])
  const selectedSession=sessions.find(s=>s.event_id===selected)
  const rows=entries.filter(e=>e.session_id===selectedSession?.id).sort((a,b)=>a.athlete_name.localeCompare(b.athlete_name,'pt-BR'))
  const summary=summarize(rows), weekly=dates.map(d=>dailySummary(sessions,entries,d))
  const chartPeak=Math.max(1,...weekly.map(d=>d.mean??0))
  const chartStep=Math.max(1,Math.ceil(chartPeak/400)*100)
  const chartMax=chartStep*4
  const filteredRows=rowFilter==='all'?rows:rows.filter(row=>row.status===rowFilter)
  const uncollected=events.filter(e=>e.date>=week&&e.date<=end&&!sessions.some(s=>s.event_id===e.id)).length
  const missingByDate=new Map(dates.map(d=>[d,events.filter(e=>e.date===d&&!sessions.some(s=>s.event_id===e.id)).length]))
  const tagFor=(d:string)=>{const tags=[...new Set([...events.filter(e=>e.date===d).map(e=>e.mdTag),...sessions.filter(s=>s.event_date===d).map(s=>s.md_tag)].filter(Boolean))];return tags.includes("MD")?"MD":tags[0]??""}
  const individuals=[...new Map(entries.map(e=>[e.athlete_id,e.athlete_name])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'))
  const athleteId=individuals.some(([id])=>id===individual)?individual:individuals[0]?.[0]
  const individualSummary=athleteId?athleteWeek(sessions,entries,athleteId):null
  const selectedEvent=options.find(o=>o.id===selected)
  async function run(action:()=>Promise<void>,refresh=true){
    if(busy)return
    setBusy(true);setError('');setNotice('')
    try{await action();if(refresh)setRevision(r=>r+1)}catch(err){setError(err instanceof Error?err.message:'Não foi possível concluir.') }finally{setBusy(false)}
  }
  if(!teamId)return <section className="content-section"><h2>Round1 | Controle de carga</h2><p>Conecte-se a um clube para abrir coletas e acessar relatórios de carga.</p></section>
  return <section className="load-section content-section">
    <div className="load-print-only"><h1>Round1 | Controle de carga</h1><p>{clubName} · {category} · {formatDate(week)} a {formatDate(end)}</p></div>
    <div className="section-heading"><div><h2>Controle de carga</h2><p>{clubName} · {category} · Registro de esforço por sessão</p></div><button className="secondary-button load-no-print" onClick={()=>setRevision(x=>x+1)} disabled={loading||busy}><RefreshCw size={16}/> Atualizar respostas</button></div>
    <div className="load-toolbar load-no-print">
      <button className="icon-button" type="button" aria-label="Semana anterior" onClick={()=>setWeek(toIsoDate(addDays(fromIsoDate(week),-7)))} disabled={busy}><ChevronLeft size={18}/></button>
      <label>Semana de <input type="date" value={week} onChange={e=>{if(e.target.value)setWeek(weekOf(e.target.value))}} disabled={busy}/></label>
      <button className="icon-button" type="button" aria-label="Semana seguinte" onClick={()=>setWeek(toIsoDate(addDays(fromIsoDate(week),7)))} disabled={busy}><ChevronRight size={18}/></button>
      <button className="secondary-button" type="button" onClick={()=>setWeek(weekOf(todayIso()))} disabled={busy}>Esta semana</button>
      <span>{formatDayMonth(week)} – {formatDayMonth(end)} · {category}</span>
    </div>
    {error&&<div className="notice error" role="alert">{error}</div>}
    {notice&&<div className="notice" role="status">{notice}</div>}
    {loading&&<p role="status">Carregando registros...</p>}
    {!loading&&currentSnapshot&&<>
      <div className="load-overview">
      <div className="load-card load-week-card">
        <div className="load-card-head"><div><h3>Microciclo</h3><small>Carga média diária observada · UA</small></div><Activity size={21}/></div>
        <div className="load-chart-frame"><div className="load-axis" aria-hidden="true">{[4,3,2,1,0].map(n=><span key={n}>{fmt(n*chartStep)}</span>)}</div><div className="load-chart" role="img" aria-label={weekly.map((d,i)=>weekdayDescription(d,i)).join('; ')}>
          {weekly.map((d,i)=><div className="load-chart-col" key={d.date}><strong>{fmt(d.mean)}</strong><div className="load-bar-track">{d.mean!==null&&<div className={"load-bar"+(d.incomplete>0?" partial":"")} style={{height:`${d.mean===0?0:Math.max(1,d.mean/chartMax*100)}%`}}/>}</div><b>{weekdays[i]} {tagFor(d.date)&&<span className="load-md">{tagFor(d.date)}</span>}</b><small>{d.expected?`${d.observed}/${d.expected}`:'—'}</small><small className="load-warn">{d.incomplete>0?d.incomplete+" parcial/pend.":""}{(missingByDate.get(d.date)??0)>0?<><br/>{missingByDate.get(d.date)} sem coleta</>:null}</small></div>)}
        </div></div>
        <div className="load-chart-legend"><span><i/> Observada</span><span><i className="partial"/> Parcial</span><span>— Sem dados</span></div>
        <p className="load-note">Média das cargas diárias observadas por atleta. Dia sem resposta não vale zero. Cobertura exclui ausentes.</p>
      </div>
      <aside className="load-card load-focus">
        <div className="load-card-head"><div><h3>Sessão em foco</h3><small>{selectedEvent ? formatDayMonth(selectedEvent.date)+' · '+(selectedEvent.tag||'Sem MD') : 'Selecione um compromisso'}</small></div><CalendarDays size={21}/></div>
        <h4>{selectedEvent?.title||'Sem compromisso selecionado'}</h4>
        {selectedSession?<><div className="load-focus-value"><strong>{fmt(summary.mean)}</strong>{summary.mean!==null&&<span>UA</span>}</div><small>Média das respostas válidas</small><div className="load-coverage-copy"><b>{summary.responses} de {summary.expected} respostas</b><span>{summary.coverage===null?'—':Math.round(summary.coverage*100)+'%'}</span></div><div className="load-progress" role="progressbar" aria-label="Cobertura da coleta" aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.coverage===null?undefined:Math.round(summary.coverage*100)}><span style={{width:`${(summary.coverage??0)*100}%`}}/></div><p className="load-focus-status">{selectedSession.closed_at?'Coleta encerrada':summary.pending?summary.pending+(summary.pending===1?' resposta pendente':' respostas pendentes'):'Nenhuma resposta pendente'} · {summary.absent} {summary.absent===1?'ausente':'ausentes'}</p></>:<p className="load-focus-status">{selectedEvent?'Coleta ainda não aberta.':'Não há sessão selecionada.'}</p>}
        {uncollected>0&&<p className="load-uncollected">{uncollected} compromisso(s) da semana sem coleta</p>}
        <button type="button" className="load-focus-link load-no-print" onClick={()=>document.getElementById('load-session-workspace')?.scrollIntoView({block:'start'})}>{selectedSession?'Ver registros da sessão':'Configurar coleta'} <ChevronRight size={16}/></button>
      </aside>
      </div>
      <div className="load-card load-session-workspace" id="load-session-workspace">
        <div className="load-card-head"><div><h3>{selectedSession?'Relatório da sessão':'Abrir coleta'}</h3><small>Selecione um evento do calendário nesta semana.</small></div><CalendarDays size={22}/></div>
        <label className="load-label load-no-print">Compromisso<select value={selected} onChange={e=>setSelected(e.target.value)} disabled={busy} aria-label="Compromisso de carga"><option value="">Selecionar compromisso</option>{options.map(e=><option key={e.id} value={e.id}>{formatDayMonth(e.date)} · {e.tag||'—'} · {e.title}</option>)}</select></label>
        {selectedEvent&&<p className="load-note">{formatDate(selectedEvent.date)} · {selectedEvent.tag||'Sem etiqueta'} · {selectedEvent.title}</p>}
        {selectedEvent&&selectedEvent.date>todayIso()&&<p className="load-note">Compromisso futuro: é possível preparar a coleta e os links antecipadamente. Registre respostas reais após a sessão.</p>}
        {!selected&&!options.length&&<p>Nenhum compromisso nesta semana. Adicione um jogo ou treino no calendário.</p>}
        {selected&&!selectedSession&&!readOnly&&<div className="load-no-print"><p>Selecione os participantes previstos. A coleta fixa a lista e data do compromisso para preservar o histórico.</p><div className="load-roster"><button className="secondary-button" onClick={()=>setRoster(athletes.map(a=>a.id))} disabled={busy}>Selecionar todos</button><button className="secondary-button" onClick={()=>setRoster([])} disabled={busy}>Limpar</button></div><div className="load-roster-list">{athletes.map(a=><label key={a.id}><input type="checkbox" checked={roster.includes(a.id)} onChange={e=>setRoster(old=>e.target.checked?[...old,a.id]:old.filter(id=>id!==a.id))} disabled={busy}/>{a.name}</label>)}</div><button className="primary-button" disabled={busy||!roster.length} onClick={()=>void run(async()=>{await syncForLoad();await openLoad(teamId,selected,roster);setNotice('Coleta aberta. Gere links individuais abaixo.')})}><Check size={16}/> Abrir coleta ({roster.length})</button></div>}
        {selected&&!selectedSession&&readOnly&&<p>Nenhuma coleta aberta. Somente a comissão autorizada pode abrir uma.</p>}
        {selectedSession&&<>
          <div className="load-session-facts"><span>Maior carga observada <b>{fmt(summary.max)}{summary.max!==null?' UA':''}</b></span><span>{summary.responses}/{summary.expected} respostas válidas</span></div>
          <p className="load-note">{summary.awaitingResponse} aguardam PSE · {summary.awaitingMinutes} aguardam minutos · {summary.absent} ausentes · {selectedSession.closed_at?'Coleta encerrada':'Coleta aberta'}. Carga em UA disponível somente após PSE e minutos. Atualização automática a cada 15 segundos quando a tela está aberta.</p>
          <div className="load-row-filters load-no-print" aria-label="Filtrar atletas">{([['all','Todos',rows.length],['pending','Pendentes',summary.awaitingResponse],['partial','Aguardando minutos',summary.awaitingMinutes],['received','Recebidos',summary.responses],['absent','Ausentes',summary.absent]] as const).map(([key,label,count])=><button type="button" aria-pressed={rowFilter===key} key={key} onClick={()=>setRowFilter(key)}>{label} <b>{count}</b></button>)}</div>
          <div className="load-table-scroll"><table className="load-table"><thead><tr><th>Atleta</th><th>PSE</th><th>Min.</th><th>UA</th><th>Situação</th>{!readOnly&&<th className="load-no-print">Ações</th>}</tr></thead><tbody>{rows.map(e=><tr key={e.id} className={rowFilter!=='all'&&rowFilter!==e.status?'load-row-hidden':undefined}><th>{e.athlete_name}</th><td data-label="PSE">{e.pse??'—'}</td><td data-label="Min.">{!readOnly&&e.status!=='absent'?<MinutesField key={e.id} entry={e} busy={busy} onSave={minutes=>void run(async()=>{await setLoadMinutes(e.id,minutes);setNotice('Minutos registrados pela comissão.')})}/>:e.minutes??'—'}{!readOnly&&e.status!=='absent'&&<span className="load-print-only">{e.minutes??'—'}</span>}</td><td data-label="UA">{e.status==='received'&&e.pse!==null&&e.minutes!==null?loadUA(e.pse,e.minutes):'—'}</td><td data-label="Situação"><span className={'load-status '+e.status}>{statusText[e.status]}</span></td>{!readOnly&&<td className="load-no-print load-table-actions"><div className="load-actions">{e.status==='pending'&&!selectedSession.closed_at&&<button className="primary-button" disabled={busy} onClick={()=>void run(async()=>{const token=await issueLink(e.id);setLink({name:e.athlete_name,url:buildLink(token)})},false)}><Link2 size={14}/> Gerar link</button>}{(e.status==='received'||e.status==='partial')&&<button className="secondary-button" disabled={busy} onClick={()=>void run(async()=>setMonitoring({entry:e,session:selectedSession,data:await readMonitoring(e.id)}),false)}>Monitoramento</button>}<button className="secondary-button" disabled={busy} onClick={()=>setCorrection(e)}>Corrigir</button></div></td>}</tr>)}</tbody></table>{!filteredRows.length&&<p className="load-note load-empty-filter load-no-print">Nenhum atleta neste filtro.</p>}</div>
          {!readOnly&&<div className="load-actions load-no-print">{!selectedSession.closed_at&&<button className="secondary-button" disabled={busy} onClick={()=>{if(window.confirm('Encerrar a coleta? Links pendentes deixarão de aceitar respostas. Correções da comissão continuam registradas.'))void run(async()=>{await closeLoad(selectedSession.id);setNotice('Coleta encerrada.')})}}><Lock size={15}/> Encerrar coleta</button>}<button className="secondary-button" disabled={busy} onClick={()=>void run(async()=>setAudit(await loadAudit(selectedSession.id)),false)}>Histórico de alterações</button></div>}
          {audit&&<div className="load-audit load-no-print"><h4>Últimos registros de auditoria</h4>{audit.map(a=><div key={a.id}><b>{a.action==='staff_minutes'?'Minutos informados':a.action==='staff_correction'?'Correção':a.action==='athlete_response'?'Resposta do atleta':a.action==='link_issued'?'Link emitido':a.action==='close'?'Encerramento':'Abertura'}</b><small> · {new Date(a.occurred_at).toLocaleString('pt-BR')}{a.reason?` · ${a.reason}`:''}</small>{a.before_state!==null&&a.after_state!==null&&<p className="load-note">{auditState(a.before_state)} → {auditState(a.after_state)}</p>}</div>)}</div>}
        </>}
      </div>
      <div className="load-card"><div className="load-card-head"><div><h3>Carga semanal por atleta</h3></div><Users size={22}/></div>
        {individualSummary&&athleteId?<><label className="load-label load-no-print">Atleta<select value={athleteId} onChange={e=>setIndividual(e.target.value)}>{individuals.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><p>{individuals.find(([id])=>id===athleteId)?.[1]}</p><div className="load-summary"><div><small>Carga observada</small><strong>{fmt(individualSummary.sum)}{individualSummary.sum!==null?' UA':''}</strong></div><div><small>Sessões registradas</small><strong>{individualSummary.responses}/{individualSummary.expected}</strong></div><div><small>Pendências</small><strong>{individualSummary.pending}</strong></div></div>
          <div className="load-days">{dates.map((d,i)=>{const one=athleteWeek(sessions.filter(s=>s.event_date===d),entries,athleteId);return <div key={d}><small>{weekdays[i]}</small><b>{fmt(one.sum)}</b><small>{one.expected?`${one.responses}/${one.expected}`:'—'}</small></div>})}</div></>:<p>Sem registros individuais nesta semana.</p>}
      </div>
      <div className="load-actions load-no-print"><button className="secondary-button" disabled={!entries.length} onClick={()=>downloadBlob(`scouthouse-load-${category}-${week}.csv`,new Blob([exportLoadCsv(sessions,entries)],{type:'text/csv;charset=utf-8'}))}><Download size={16}/> Exportar semana CSV</button><button className="secondary-button" disabled={!entries.length} onClick={()=>window.print()}><Printer size={16}/> Imprimir / salvar PDF</button></div>
      <p className="load-note">A métrica descreve esforço relatado, não diagnostica fadiga, risco de lesão ou prescreve carga.</p>
    </>}
    {link&&<div className="modal-backdrop" role="presentation"><div className="report-modal" role="dialog" aria-modal="true" aria-label="Link individual"><h3>Link de {link.name}</h3><p>O atleta responde apenas PSE e dor/desconforto. Você informa os minutos na tabela. Válido por 48 horas e aceita uma resposta. Gerar outro link invalida o anterior. Compartilhe apenas com este atleta pelo canal autorizado do clube.</p><input className="load-link-input" readOnly value={link.url} aria-label="Link individual do atleta" onFocus={e=>e.target.select()}/>{notice&&<p role="status">{notice}</p>}<div className="modal-actions"><button className="secondary-button" onClick={()=>setLink(null)}>Fechar</button><button className="primary-button" onClick={()=>{navigator.clipboard?.writeText(link.url).then(()=>setNotice('Link copiado.'),()=>setNotice('Selecione e copie o link manualmente.'));if(!navigator.clipboard)setNotice('Selecione e copie o link manualmente.')}}><ClipboardCopy size={15}/> Copiar</button></div></div></div>}
    {monitoring&&<MonitoringDialog clubName={clubName} category={category} {...monitoring} onClose={()=>setMonitoring(null)}/>}
    {correction&&<Correction entry={correction} busy={busy} error={error} onCancel={()=>setCorrection(null)} onSave={(status,pse,minutes,reason)=>void run(async()=>{await correctLoad(correction.id,status,pse,minutes,reason);setCorrection(null);setNotice('Correção registrada.')})}/>}
  </section>
}
function auditState(input:unknown){
  if(!input||typeof input!=='object')return '—'
  const v=input as {status?:LoadStatus;pse?:number|null;minutes?:number|null}
  return [v.status?statusText[v.status]:'',v.pse!==null&&v.pse!==undefined?`PSE ${v.pse}`:'',v.minutes!==null&&v.minutes!==undefined?`${v.minutes} min`:''].filter(Boolean).join(' · ')||'—'
}
function weekdayDescription(d:ReturnType<typeof dailySummary>,i:number){return `${weekdays[i]}: ${d.mean===null?'sem dados':fmt(d.mean)+' UA'}, ${d.observed}/${d.expected} atletas, ${d.incomplete} incompletos`}
function Correction({entry,busy,error,onCancel,onSave}:{entry:LoadEntry;busy:boolean;error:string;onCancel:()=>void;onSave:(status:LoadStatus,pse:number|null,minutes:number|null,reason:string)=>void}){
  const[status,setStatus]=useState<LoadStatus>(entry.status)
  const[pse,setPse]=useState(entry.pse===null?'':String(entry.pse))
  const[minutes,setMinutes]=useState(entry.minutes===null?'':String(entry.minutes))
  const[reason,setReason]=useState('')
  const valid=reason.trim().length>=3&&reason.trim().length<=300&&(status==='received'?pse!==''&&minutes!==''&&validLoad(Number(pse),Number(minutes)):status==='partial'?pse!==''&&validLoad(Number(pse),1):true)
  return <div className="modal-backdrop" role="presentation"><form className="report-modal load-correction" role="dialog" aria-modal="true" aria-label="Corrigir registro" onSubmit={e=>{e.preventDefault();if(valid)onSave(status,(status==='received'||status==='partial')?Number(pse):null,status==='received'?Number(minutes):null,reason.trim())}}><h3>{entry.athlete_name}</h3><p>Uma correção invalida o link anterior e preserva o histórico.</p><label className="load-label">Situação<select value={status} onChange={e=>setStatus(e.target.value as LoadStatus)}><option value="received">Recebido (registro manual)</option><option value="partial">PSE recebido, aguardando minutos</option><option value="absent">Ausente / não participou</option><option value="pending">Pendente</option></select></label>{(status==='received'||status==='partial')&&<><label className="load-label">PSE<input type="number" min="0" max="10" step="1" required value={pse} onChange={e=>setPse(e.target.value)}/></label>{status==='received'&&<label className="load-label">Minutos<input type="number" min="1" max="1440" step="1" required value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>}</>}<label className="load-label">Motivo obrigatório<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ex.: duração confirmada pela comissão"/></label>{error&&<div className="notice error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>Cancelar</button><button type="submit" className="primary-button" disabled={busy||!valid}>Registrar correção</button></div></form></div>
}

function MinutesField({entry,busy,onSave}:{entry:LoadEntry;busy:boolean;onSave:(minutes:number)=>void}){
 const [value,setValue]=useState(entry.minutes===null?'':String(entry.minutes))
 useEffect(()=>setValue(entry.minutes===null?'':String(entry.minutes)),[entry.minutes])
 const n=Number(value),valid=value!==''&&Number.isInteger(n)&&n>=1&&n<=1440
 return <div className="load-minutes load-no-print"><input type="number" inputMode="numeric" min="1" max="1440" step="1" aria-label={'Minutos de '+entry.athlete_name} value={value} placeholder="—" disabled={busy} onChange={e=>setValue(e.target.value)}/><button type="button" className="secondary-button" aria-label={'Salvar minutos de '+entry.athlete_name} disabled={busy||!valid||entry.minutes===n} onClick={()=>onSave(n)}><Check size={14}/> Salvar</button></div>
}
function MonitoringDialog({entry,session,data,category,clubName,onClose}:{entry:LoadEntry;session:LoadSession;data:MonitoringReport|null;category:string;clubName:string;onClose:()=>void}){
 return <div className="modal-backdrop monitoring-backdrop" role="presentation"><article className="report-modal monitoring-dialog" role="dialog" aria-modal="true" aria-label="Relatório de monitoramento do atleta">
  <h3>Relatório de Monitoramento do Atleta</h3><p>Percepção de esforço e dor · {clubName}</p>
  <dl className="monitoring-facts"><div><dt>Atleta</dt><dd>{entry.athlete_name}</dd></div><div><dt>Categoria</dt><dd>{category}</dd></div><div><dt>Data</dt><dd>{formatDate(session.event_date)}</dd></div><div><dt>Sessão</dt><dd>{session.event_type} · {session.event_title}</dd></div><div><dt>PSE</dt><dd>{entry.pse??'Não informado'} / 10</dd></div><div><dt>Minutos · UA</dt><dd>{entry.minutes??'Pendente'} · {entry.load_ua??'Pendente'}</dd></div></dl>
  {!data?<p>Informação de dor não informada para esta resposta (registro anterior, manual ou opção de não informar).</p>:<>
   <h4>Dor ou desconforto: {data.reported?'Sim':'Não'} · Intensidade {data.intensity}/10</h4>
   <div className="monitoring-report-regions">{painRegions.map(([id,label])=><div key={id}><span>{label}</span><b>{data.regions.includes(id)?'Sim':'Não'}</b></div>)}</div>
   <h4>Observações</h4><p className="monitoring-notes">{data.notes||'Nenhuma observação informada.'}</p>
  </>}
  <p className="load-note">Dados individuais e confidenciais. Relato de acompanhamento, não diagnóstico. Compartilhe somente com pessoa autorizada pelo clube.</p>
  <div className="modal-actions load-no-print"><button className="secondary-button" onClick={onClose}>Fechar</button><button className="primary-button" onClick={()=>window.print()}><Printer size={16}/> Imprimir relatório</button></div>
 </article></div>
}
