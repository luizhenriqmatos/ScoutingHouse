import {useState} from 'react'
import {CheckCircle2, RotateCcw} from 'lucide-react'
import {loadUA,validLoad,summarize,type LoadEntry} from '../load/loadMetrics'

const row=(name:string,id:string,pse:number|null,minutes:number|null):LoadEntry=>({
 id,session_id:'demo',athlete_id:id,athlete_name:name,status:pse===null?'pending':'received',pse,minutes,
 load_ua:pse!==null&&minutes!==null?loadUA(pse,minutes):null,responded_at:null,updated_at:''
})
export function LoadDemo(){
 const [pse,setPse]=useState<number|null>(null),[minutes,setMinutes]=useState('50'),[submitted,setSubmitted]=useState<{pse:number;minutes:number}|null>(null)
 const rows=[row('Atleta A','a',6,75),row('Atleta B','b',submitted?.pse??null,submitted?.minutes??null),row('Atleta C','c',null,null)]
 const stats=summarize(rows)
 const ready=pse!==null&&validLoad(pse,Number(minutes))
 const format=(number:number|null)=>number===null?'—':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(number)
 return <section className="site-wrap live-demo" id="demo">
  <div className="demo-head" id="carga"><div><p className="site-eyebrow"><span className="accent-square"/> EXEMPLO 02 · CONTROLE DE CARGA</p><h2>Do celular à comissão.</h2></div><p>Simule uma resposta de esforço. A carga e a cobertura são recalculadas no mesmo instante, sem cadastro.</p></div><div className="demo-formula"><strong>PSE × minutos = UA</strong><span>Unidades arbitrárias de carga · dados fictícios</span></div>
  <div className="live-demo-board">
   <form className="live-demo-form" onSubmit={e=>{e.preventDefault();if(ready&&!submitted)setSubmitted({pse:pse!,minutes:Number(minutes)})}}>
    <div className="demo-panel-title"><b>Atleta B</b><span>Treino MD-3 · Sub-17</span></div>
    <h3>Como foi sua sessão?</h3>
    <fieldset disabled={!!submitted}><legend>Esforço percebido (PSE)</legend><div className="demo-scale">{Array.from({length:11},(_,i)=><button type="button" key={i} aria-pressed={pse===i} onClick={()=>setPse(i)}>{i}</button>)}</div><div className="demo-scale-caption"><span>0 · Nenhum</span><span>10 · Máximo</span></div></fieldset>
    <label htmlFor="demo-minutes">Minutos realizados</label><input id="demo-minutes" type="number" min={1} max={1440} step={1} inputMode="numeric" value={minutes} disabled={!!submitted} onChange={e=>setMinutes(e.target.value)}/>
    <button type="submit" className="btn btn-accent" disabled={!ready||!!submitted}>{submitted?<><CheckCircle2 size={17}/> Resposta simulada</>:'Simular envio'}</button>
    {submitted&&<button type="button" className="demo-reset" onClick={()=>{setPse(null);setMinutes('50');setSubmitted(null)}}><RotateCcw size={15}/> Reiniciar exemplo</button>}
   </form>
   <div className="live-demo-results" aria-live="polite">
    <div className="demo-panel-title"><b>Painel da comissão</b><span>Treino de hoje</span></div>
    <div className="demo-results-top"><div><span>Carga média observada</span><strong>{format(stats.mean)} <small>UA</small></strong></div><div><span>Cobertura</span><strong>{stats.responses}/{stats.expected}</strong><div className="demo-progress"><span style={{width:((stats.coverage??0)*100)+'%'}}/></div><small>{Math.round((stats.coverage??0)*100)}% das respostas previstas</small></div></div>
    <table className="demo-results-table"><thead><tr><th>Atleta</th><th>PSE</th><th>Min.</th><th>UA</th><th>Situação</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><th>{r.athlete_name}</th><td>{r.pse??'—'}</td><td>{r.minutes??'—'}</td><td>{r.load_ua??'—'}</td><td className={r.status}>{r.status==='pending'?'Pendente':'Recebido'}</td></tr>)}</tbody></table>
    <p className="demo-result-note">{stats.pending} {stats.pending===1?'resposta pendente':'respostas pendentes'}. Atletas sem resposta não entram na média.</p>
    <p className="demo-fictitious">Simulação local, sem envio de dados ou cadastro. O formulário real por link requer conexão.</p>
   </div>
  </div>
 </section>
}
