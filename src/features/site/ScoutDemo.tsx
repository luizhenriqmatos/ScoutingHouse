import {useState} from 'react'
import {ArrowRight,Check,RotateCcw} from 'lucide-react'
import {scoutDemoState,DEMO_STEPS} from './scoutDemo'

const home=[[75,165],[143,78],[143,240],[218,181],[218,94],[218,258],[305,70],[305,235],[407,123],[442,204],[410,282]]
const away=[[530,83],[530,245],[470,160],[340,130],[345,210],[285,166],[465,50],[548,165]]
export function ScoutDemo(){
 const [step,setStep]=useState(0)
 const demo=scoutDemoState(step)
 const shown=demo.last??demo.next
 const action=demo.next?.button??'Reiniciar jogada'
 return <section className="scout-demo" id="scout-demo" aria-label="Demonstração de scout ao vivo">
   <div className="scout-demo-header"><div><span className="demo-live-dot"/><strong>SCOUT AO VIVO</strong></div><span>SIMULAÇÃO · SUB-17</span></div>
   <div className="demo-score" aria-live="polite"><span>CLUBE DEMO</span><strong data-testid="scout-score">{demo.stats.goalsFor}<i>×</i>{demo.stats.goalsAgainst}</strong><span>VISITANTE</span></div>
   <div className="demo-pitch-wrap"><span className="pitch-coordinate">1º T · {shown?.time??"14'"}</span><span className="pitch-demo-label">JOGADA ESQUEMÁTICA</span>
    <svg className="demo-pitch" viewBox="0 0 600 340" aria-hidden="true">
      <defs><pattern id="demo-pitch-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#343936" strokeWidth=".55"/></pattern><marker id="demo-lance-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#e95537"/></marker></defs>
      <rect x="24" y="24" width="552" height="292" fill="url(#demo-pitch-grid)" stroke="#737975" strokeWidth="1.4"/>
      <g fill="none" stroke="#737975" strokeWidth="1.4"><path d="M300 24V316M24 83H104V257H24M576 83H496V257H576M24 126H56V214H24M576 126H544V214H576"/><circle cx="300" cy="170" r="42"/><path d="M24 145H12V195H24M576 145H588V195H576"/><circle cx="300" cy="170" r="2" fill="#737975"/></g>
      {away.map(([x,y],i)=><circle key={'a'+i} cx={x} cy={y} r="6" fill="#353c38" stroke="#808982" strokeWidth=".9"/>)}
      {home.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={i===3||i===8||i===9?10:7} fill={i===3||i===8||i===9?'#e95537':'#d1d1c8'} stroke="#101110" strokeWidth="1.6"/>{[3,8,9].includes(i)&&<text x={x} y={y+3.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#101110">{i===3?'8':'9'}</text>}</g>)}
      {shown&&<g key={demo.count}><path className={demo.last?'demo-trajectory registered':'demo-trajectory'} d={shown.path} stroke="#e95537" fill="none" markerEnd="url(#demo-lance-arrow)" strokeWidth="2.6" strokeLinecap="round"/><circle cx={shown.point[0]} cy={shown.point[1]} r="13" fill="none" stroke="#e95537" strokeWidth="1.5" opacity=".8"/><circle cx={shown.point[0]} cy={shown.point[1]} r="3.5" fill="#f5f4ef" stroke="#101110" strokeWidth="1"/></g>}
    </svg>
   </div>
   <div className="scout-demo-stats" aria-live="polite"><div><small>Passes certos</small><strong data-testid="scout-passes">{demo.stats.accuratePasses}<i>/{demo.stats.accuratePasses+demo.stats.wrongPasses}</i></strong></div><div><small>Finalizações</small><strong data-testid="scout-shots">{demo.stats.shots}</strong></div><div><small>No alvo</small><strong data-testid="scout-target">{demo.stats.shotsOnTarget}</strong></div></div>
   <div className="demo-event-status" role="status"><div className="demo-step-progress" aria-label={demo.count+' de '+DEMO_STEPS.length+' lances registrados'}>{DEMO_STEPS.map((s,i)=><span key={s.kind} className={i<demo.count?'filled':''}/>)}</div><span>{demo.complete?<><Check size={14}/> Sequência concluída · resumo atualizado</>:demo.last?<><Check size={14}/> {demo.last.title} registrado · {demo.count}/{DEMO_STEPS.length}</>:<>Experimente registrar 3 lances fictícios</>}</span></div>
   <div className="demo-scout-actions"><button className="btn btn-accent" type="button" onClick={()=>setStep(p=>p===DEMO_STEPS.length?0:p+1)}>{demo.complete?<RotateCcw size={17}/>:<ArrowRight size={17}/>} {action}</button>{step>0&&!demo.complete&&<button className="demo-scout-reset" type="button" onClick={()=>setStep(0)} aria-label="Reiniciar demonstração de scout"><RotateCcw size={17}/></button>}</div>
   <p className="demo-scout-note">Cenário fictício com registros iniciais. Desenho esquemático, sem rastreamento ou envio de dados.</p>
 </section>
}
