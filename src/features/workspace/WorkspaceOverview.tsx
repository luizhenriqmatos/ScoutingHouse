import {useMemo,useState} from 'react'
import {Activity,ArrowUpRight,CalendarDays,ChevronRight,ClipboardCheck,Clock3,MapPin,Swords,Target,Users} from 'lucide-react'
import type {CalendarEvent,CategoryData,ScoutMode} from '../../types'
import {formatDayMonth,fromIsoDate} from '../../shared/lib/dates'
import {buildWorkspaceOverview} from './workspaceOverview'

const weekdays=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
const dateLabel=(date:string)=>new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'long'}).format(fromIsoDate(date))
export function WorkspaceOverview({clubName,data,today,readOnly,connected,onAgenda,onRoster,onEvaluations,onLoad,onScout,onPerformance}:{clubName:string;data:CategoryData;today:string;readOnly:boolean;connected:boolean;onAgenda:(date?:string)=>void;onRoster:()=>void;onEvaluations:()=>void;onLoad:(event?:CalendarEvent)=>void;onScout:(event:CalendarEvent,mode:ScoutMode)=>void;onPerformance:(event:CalendarEvent)=>void}){
 const info=useMemo(()=>buildWorkspaceOverview(data,today),[data,today])
 const focus=info.nextEvent
 const last=info.recordedEvent
 const [fixtureFilter,setFixtureFilter]=useState<"all"|"upcoming"|"past">("all")
 const fixtures=useMemo(()=>[...data.events].filter(e=>e.type==="Jogo"&&e.id!==focus?.id&&e.id!==last?.event.id).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"99:99").localeCompare(b.time||"99:99")),[data.events,focus?.id,last?.event.id])
 const upcoming=fixtures.filter(e=>e.date>=today).slice(0,4)
 const past=fixtures.filter(e=>e.date<today).reverse().slice(0,4)
 const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join("")||"—"
 return <section className="workspace-overview" aria-label="Centro de operações da categoria">
  <div className="overview-heading"><div><span className="workspace-kicker">CENTRO DE OPERAÇÕES</span><h2>Hoje na categoria</h2></div><time dateTime={today}>{dateLabel(today)}</time></div>
  <div className="overview-top">
   <article className="overview-focus" aria-label="Próximo compromisso">
    <div className="focus-topline"><span className="workspace-kicker"><i className="focus-dot"/> {focus?.date===today?'COMPROMISSO DE HOJE':'PRÓXIMO COMPROMISSO'}</span>{focus&&<span className={'workspace-md '+(focus.type==='Jogo'?'match':'')}>{focus.mdTag||focus.type}</span>}</div>
    {focus?<><div className="focus-content"><div className="focus-text"><span className="focus-type">{focus.type==='Jogo'?'Jogo · preparação e scout':'Treino · controle da comissão'}</span><h3>{focus.title}</h3><div className="focus-facts"><span><CalendarDays size={15}/>{dateLabel(focus.date)}</span><span><Clock3 size={15}/>{focus.time||'Horário não informado'}</span>{focus.location&&<span><MapPin size={15}/>{focus.location}</span>}</div>{focus.opponent&&focus.type==='Jogo'&&<p className="focus-opponent">Adversário: {focus.opponent}</p>}</div><div className="focus-pitch" aria-hidden="true"><svg viewBox="0 0 120 88"><rect x="2" y="2" width="116" height="84" rx="2"/><path d="M60 2v84M2 20h19v48H2M118 20H99v48h19M2 32h8v24H2M118 32h-8v24h8"/><circle cx="60" cy="44" r="12"/><circle className="pitch-point" cx="60" cy="44" r="3"/></svg><span>{focus.type==='Jogo'?'MATCH DAY':'SESSÃO'}</span></div></div>
    {focus.type==="Jogo"&&<div className="mobile-fixture-match" aria-label="Confronto programado"><div><b>{initials(clubName)}</b><span>{clubName}</span></div><strong>{focus.time||"A definir"}</strong><div><b>{initials(focus.opponent||"Adversário")}</b><span>{focus.opponent||"Adversário"}</span></div></div>}
    <div className="focus-actions">{!readOnly&&<button className="primary-button" type="button" onClick={()=>focus.type==='Jogo'?onScout(focus,'game'):onLoad(focus)}>{focus.type==='Jogo'?<Swords size={17}/>:<Activity size={17}/>} {focus.type==='Jogo'?(connected?'Abrir jogo ao vivo':'Abrir scout de jogo'):'Controle de carga (PSE)'}<ArrowUpRight size={16}/></button>}<button className="secondary-button" type="button" onClick={()=>onAgenda(focus.date)}>Ver na agenda <ChevronRight size={16}/></button></div></>:<><div className="focus-empty"><CalendarDays size={30}/><h3>Nenhum compromisso futuro</h3><p>Os jogos e treinos aparecem aqui quando cadastrados na agenda.</p></div><div className="focus-actions"><button className="primary-button" onClick={()=>onAgenda(today)} type="button">{readOnly?'Consultar agenda':'Organizar a agenda'} <ArrowUpRight size={16}/></button></div></>}
   </article>
   <article className="overview-last" aria-label="Último evento com scout">
    <div className="panel-title"><span className="workspace-kicker">PÓS-EVENTO</span><span className="workspace-mini-icon"><ClipboardCheck size={18}/></span></div>
    {last?<><h3>{last.event.title}</h3><span className="last-date">{formatDayMonth(last.event.date)} · {last.event.type}</span><div className="last-value"><b>{last.sessions}</b><span>sessões de scout<br/>vinculadas</span></div><p className="last-hint">Registros disponíveis, sem inferir cobertura integral da partida.</p><div className="last-actions"><button className="secondary-button" type="button" onClick={()=>onPerformance(last.event)}>Ver desempenho <ChevronRight size={16}/></button>{last.hasMatch&&connected&&!readOnly&&<button className="link-button" type="button" onClick={()=>onScout(last.event,'game')}>Abrir scout do jogo <ArrowUpRight size={14}/></button>}</div></>:<div className="last-empty"><h3>Histórico de scout</h3><p>Nenhuma sessão vinculada a um compromisso até hoje. Consulte a agenda para iniciar ou localizar registros.</p><button className="secondary-button" type="button" onClick={()=>onAgenda()}>Consultar agenda <ChevronRight size={16}/></button></div>}
   </article>
  </div>
  <section className="overview-week" aria-label="Semana da categoria">
   <header><div><span className="workspace-kicker">MICROCICLO · {formatDayMonth(info.week[0].date)} — {formatDayMonth(info.week[6].date)}</span><h3>Sua semana <span>{info.weekCount} {info.weekCount===1?'compromisso':'compromissos'}</span></h3></div><button className="workspace-text-button" type="button" onClick={()=>onAgenda()}>Calendário completo <ArrowUpRight size={15}/></button></header>
   <div className="week-rail">{info.week.map((day,i)=>{
    const match=day.events.find(e=>e.type==='Jogo');const first=match??day.events[0]
    const todayDay=day.date===today
    return <button key={day.date} className={'week-day '+(todayDay?'is-today ':'')+(match?'has-match':first?'has-training':'')} type="button" aria-label={dateLabel(day.date)+', '+day.events.length+' compromisso(s)'+(first?', '+first.title:'')+(todayDay?', hoje':'')} aria-current={todayDay?'date':undefined} onClick={()=>onAgenda(day.date)}><span className="day-top"><span>{weekdays[i]}</span>{todayDay&&<i/>}</span><strong>{Number(day.date.slice(-2))}</strong><span className="week-tag">{first?.mdTag||first?.type||'—'}</span><span className="week-event">{first?first.title:'Sem evento'}{day.events.length>1&&<b> +{day.events.length-1}</b>}</span></button>
   })}</div>
   <div className="week-note"><span><i className="week-key match"/> Jogo (MD)</span><span><i className="week-key training"/> Treino</span><span>{info.nextMatch?'Próximo jogo: '+formatDayMonth(info.nextMatch.date)+' · '+info.nextMatch.title:'Nenhum jogo futuro cadastrado'}</span></div>
  </section>
  <section className="mobile-fixtures" aria-label="Outras partidas do calendário">
   <div className="fixture-header"><h3>Partidas</h3><button className="link-button" type="button" onClick={()=>onAgenda()}>Ver calendário <ChevronRight size={14}/></button></div>
   <div className="fixture-filters" role="group" aria-label="Filtrar partidas">{([["all","Todas"],["upcoming","Próximas"],["past","Anteriores"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={fixtureFilter===key} onClick={()=>setFixtureFilter(key)}>{label}</button>)}</div>
   {(([["upcoming","Próximas",upcoming],["past","Anteriores",past]] as const).filter(([key])=>fixtureFilter==="all"||key===fixtureFilter)).map(([key,label,items])=><div className="fixture-group" key={key}><h4>{label}</h4>{items.length?<ul>{items.map(e=><li key={e.id}><button type="button" onClick={()=>onAgenda(e.date)}><span className="fixture-initials">{initials(e.opponent||e.title)}</span><span className="fixture-copy"><strong>{e.title}</strong><small>{e.opponent||e.location||"Partida do calendário"}</small></span><span className="fixture-date"><b>{formatDayMonth(e.date)}</b><small>{e.time||"—"}</small></span><ChevronRight size={15}/></button></li>)}</ul>:<p>Nenhuma outra partida neste grupo.</p>}</div>)}
  </section>
  <section className="overview-readiness" aria-label="Contexto do elenco e avaliações">
   <div className="readiness-header"><span className="workspace-kicker">CONTEXTO DA COMISSÃO</span><h3>Acompanhe a categoria</h3></div>
   <div className="readiness-grid">
    <button className="readiness-row" type="button" onClick={onRoster}><span className="workspace-mini-icon"><Users size={19}/></span><span><strong>Elenco cadastrado</strong><small>{info.withoutPosition?info.withoutPosition+' sem posição definida':info.rosterCount?'Posições definidas no elenco':'Cadastre o elenco da categoria'}</small></span><b>{info.rosterCount}</b><ChevronRight size={16}/></button>
    <button className="readiness-row" type="button" onClick={onEvaluations}><span className="workspace-mini-icon"><ClipboardCheck size={19}/></span><span><strong>Atletas com avaliação</strong><small>Em todo o histórico disponível</small></span><b>{info.evaluated}<small>/{info.rosterCount}</small></b><ChevronRight size={16}/></button>
    <button className="readiness-row" type="button" onClick={()=>onLoad()}><span className="workspace-mini-icon"><Activity size={19}/></span><span><strong>Controle de carga</strong><small>Consultar PSE, cobertura e histórico</small></span><ChevronRight size={16}/></button>
    <button className="readiness-row" type="button" onClick={()=>onAgenda(today)}><span className="workspace-mini-icon"><Target size={19}/></span><span><strong>Compromissos de hoje</strong><small>Treinos e jogos cadastrados</small></span><b>{info.todayCount}</b><ChevronRight size={16}/></button>
   </div>
  </section>
 </section>
}
