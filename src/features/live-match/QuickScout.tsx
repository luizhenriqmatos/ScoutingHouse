import {useEffect,useState} from 'react'
import {Check,Lock,Undo2,Users} from 'lucide-react'
import {PLAYER_ACTIONS,primaryPosition,actionLabel,minuteLabel,type MatchEvent,type PlayerAction,type TeamAction,type playerTotals} from '../../lib/match'
import type {MatchPlayer} from '../../lib/matchSync'
import './quickScout.css'

type Props={
 players:MatchPlayer[]
 totals:ReturnType<typeof playerTotals>
 lockedBy:(p:MatchPlayer)=>string|null
 canRecord:boolean
 canUndo:boolean
 latestOwn:MatchEvent|null
 lastLabel:string
 flash:string
 commander:boolean
 team:{cornersFor:number;cornersAgainst:number;goalsAgainst:number}
 onAction:(kind:PlayerAction|TeamAction,id:string|null)=>void
 onUndo:(id:string)=>void
 onLineup:()=>void
}
export function QuickScout({players,totals,lockedBy,canRecord,canUndo,latestOwn,lastLabel,flash,commander,team,onAction,onUndo,onLineup}:Props){
 const [selectedId,setSelectedId]=useState('')
 // Explicit selection is required even when a sector has a single athlete.
 const selected=players.find(p=>p.athleteId===selectedId)
 useEffect(()=>{if(selectedId&&!selected)setSelectedId('')},[selectedId,selected])
 const owner=selected?lockedBy(selected):null
 const enabled=Boolean(selected&&!owner&&canRecord)
 return <section className="live-quick-scout" aria-label="Modo de registro rápido">
  <div className="quick-roster-head"><div><h2>Em campo <span>{players.length}</span></h2><p>Selecione a camisa para registrar.</p></div>{commander&&<button className="secondary-button compact" onClick={onLineup} type="button"><Users size={15}/> Relação</button>}</div>
  <div className="quick-roster" role="group" aria-label="Selecionar atleta">
   {players.map(p=>{
    const locked=lockedBy(p)
    return <button key={p.athleteId} type="button" aria-pressed={selectedId===p.athleteId} aria-label={`${p.number||'Sem número'} · ${p.athleteName}${locked?' · setor de '+locked:''}`} onClick={()=>setSelectedId(p.athleteId)} className="quick-shirt"><b>{p.number||'—'}{locked&&<Lock size={11}/>}</b><span>{p.athleteName}</span></button>
   })}
  </div>
  <div className="quick-selected" aria-live="polite"><div><small>{selected?'Atleta selecionado':'Nenhum atleta selecionado'}</small><strong>{selected?`${selected.number||'—'} · ${selected.athleteName}`:'Escolha uma camisa'}</strong></div>{selected&&<span>{primaryPosition(selected.positions)||'Sem posição'}</span>}</div>
  {owner&&<p className="quick-lock" role="status"><Lock size={14}/> Setor de {owner}. Você pode consultar, mas não registrar.</p>}
  <div className="quick-actions" role="group" aria-label="Ações individuais">
   {PLAYER_ACTIONS.map(a=><button key={a.kind} type="button" disabled={!enabled} aria-label={`${a.label}${selected?': '+selected.athleteName:''}`} className={`quick-action tone-${a.tone} ${selected&&flash===selected.athleteId+':'+a.kind?'flash':''}`} onClick={()=>selected&&onAction(a.kind,selected.athleteId)}><span>{a.label}</span><b>{selected?(totals.get(selected.athleteId)?.[a.metric]??0):'—'}</b></button>)}
  </div>
  <div className="quick-last" aria-label="Último registro">
   <div role="status" aria-live="polite">{latestOwn?<><small><Check size={13}/> Último registro seu · {minuteLabel(latestOwn.period,latestOwn.clockSeconds)}</small><b>{actionLabel(latestOwn.kind)} · {lastLabel}</b></>:<><small>Seus registros</small><b>Nenhuma ação registrada por você</b></>}</div>
   <button type="button" disabled={!latestOwn||!canUndo} onClick={()=>latestOwn&&onUndo(latestOwn.id)} aria-label="Desfazer último registro mostrado"><Undo2 size={18}/> Desfazer</button>
  </div>
  <div className="quick-collective"><h3>Coletivo</h3><div className="quick-team-actions">{([{kind:'corner_for',label:'Escanteio a favor',value:team.cornersFor},{kind:'corner_against',label:'Escanteio contra',value:team.cornersAgainst},{kind:'opponent_goal',label:'Gol sofrido',value:team.goalsAgainst}] as const).map(a=><button key={a.kind} type="button" onClick={()=>onAction(a.kind,null)} disabled={!commander||!canRecord} aria-label={a.label+': registrar'}><span>{a.label}</span><b>{a.value}</b></button>)}</div>{!commander&&<small>Somente o comando pode registrar ações coletivas.</small>}</div>
 </section>
}
