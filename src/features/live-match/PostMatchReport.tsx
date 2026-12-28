import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Copy,Download,Printer,X} from 'lucide-react'
import {buildPostMatchReport,COLLECTIVE_COLUMNS,COVERAGE_NOTE,INDIVIDUAL_COLUMNS,METHOD_NOTE,reportCsv,reportPercent,reportPlainText,type PostMatchReport as Report} from '../../lib/postMatchReport'
import {fetchCloseSnapshot,type MatchRow} from '../../lib/matchSync'
import {downloadBlob} from '../../lib/download'
import './postMatchReport.css'

export function PostMatchReport({match,clubName,onClose}:{match:MatchRow;clubName:string;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [report,setReport]=useState<Report|null>(null)
 const [error,setError]=useState('')
 const [loading,setLoading]=useState(true)
 const [message,setMessage]=useState('')
 const [attempt,setAttempt]=useState(0)
 useEffect(()=>{const d=dialog.current;d?.showModal();return()=>{d?.close()}},[])
 useEffect(()=>{
  let active=true
  setLoading(true);setError('');setReport(null);setMessage('')
  void fetchCloseSnapshot(match.id).then(snapshot=>{
   if(snapshot.match.id!==match.id||snapshot.match.teamId!==match.teamId||snapshot.match.calendarEventId!==match.calendarEventId||snapshot.match.category!==match.category)throw new Error('A partida retornada não corresponde ao evento solicitado.')
   const value=buildPostMatchReport(snapshot.match,snapshot.players,snapshot.events,clubName)
   if(active)setReport(value)
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Não foi possível obter os registros confirmados.')}).finally(()=>{if(active)setLoading(false)})
  return()=>{active=false}
 },[match.id,match.teamId,match.calendarEventId,match.category,clubName,attempt])
 const copy=async()=>{if(!report)return;try{await navigator.clipboard.writeText(reportPlainText(report));setMessage('Texto copiado. Revise antes de compartilhar.')}catch{setMessage('Não foi possível copiar; use o CSV ou a impressão.')}}
 const csv=()=>report&&downloadBlob('ScoutHouse-pos-jogo-'+report.date+'.csv',new Blob([reportCsv(report)],{type:'text/csv;charset=utf-8'}))
 return createPortal(<dialog className="postmatch-overlay" ref={dialog} aria-labelledby="postmatch-title" onCancel={e=>{e.preventDefault();onClose()}}>
   <style media="print">{'@page { size: A4 landscape; margin: 11mm; }'}</style>
   <div className="postmatch-toolbar"><div><strong id="postmatch-title">Relatório pós-jogo</strong><small>Somente comissão técnica</small></div><button className="icon-button" type="button" onClick={onClose} aria-label="Fechar relatório pós-jogo"><X size={20}/></button></div>
   {loading&&<p className="postmatch-state" role="status">Conferindo os registros do servidor…</p>}
   {error&&<div className="postmatch-state" role="alert"><strong>Relatório não emitido</strong><p>{error}</p><button className="secondary-button" onClick={()=>setAttempt(n=>n+1)} type="button">Tentar obter relatório</button></div>}
   {report&&<><div className="postmatch-actions"><button className="primary-button" type="button" onClick={()=>window.print()}><Printer size={16}/> Imprimir / salvar PDF</button><button className="secondary-button" type="button" onClick={csv}><Download size={16}/> Exportar CSV</button><button className="secondary-button" type="button" onClick={()=>void copy()}><Copy size={16}/> Copiar texto</button><button className="secondary-button" type="button" onClick={()=>setAttempt(n=>n+1)}>Atualizar dados</button></div>
   {message&&<p className="postmatch-state" role="status">{message}</p>}
   <PostMatchSheet report={report}/></>}
 </dialog>,document.body)
}
const dateText=(iso:string)=>iso.split('-').reverse().join('/')
function PostMatchSheet({report:r}:{report:Report}){
 const rate=reportPercent(r.total.accuratePasses,r.total.passes)
 return <article className="postmatch-sheet" aria-label="Prévia do relatório pós-jogo">
  <section className="postmatch-page">
   <header className="postmatch-dochead"><span className="postmatch-brand"><b>S</b> SCOUTHOUSE <i> / </i> ANÁLISE DE DESEMPENHO</span><span>USO INTERNO · {dateText(r.date)} · {r.category}</span></header>
   <h1>Relatório de jogo</h1>
   <div className="postmatch-overview-grid"><div className="postmatch-overview-main"><div className="postmatch-score"><strong>{r.clubName}</strong><b>{r.total.goalsFor} <i>×</i> {r.total.goalsAgainst}</b><strong>{r.opponent}</strong></div>
   <p className={'postmatch-status '+(r.reviewCount?'postmatch-warning':'')}><strong>{r.status}</strong> · {r.confirmedCount} registros confirmados (inclui controles) · {r.excludedCount} excluídos · {r.reviewCount} em revisão</p>
   <p className="postmatch-note">{COVERAGE_NOTE} {r.reviewCount>0?'Resolva as revisões antes de divulgar; elas não integram os valores abaixo.':''}</p>
   <div className="postmatch-kpis"><div><small>Passes tentados</small><strong>{r.total.passes}</strong><span>{r.total.accuratePasses} certos · {r.total.wrongPasses} errados</span></div><div><small>Aproveitamento</small><strong>{rate}</strong><span>{r.total.passes? r.total.accuratePasses+'/'+r.total.passes:'Sem passes registrados'}</span></div><div><small>Finalizações</small><strong>{r.total.shots}</strong><span>{r.total.shotsOnTarget} no alvo (inclui gols)</span></div><div><small>Desarmes + interceptações</small><strong>{r.total.tackles+r.total.interceptions}</strong><span>{r.total.tackles} + {r.total.interceptions}</span></div></div>
   <h2>01 <span>Lances relevantes</span></h2>
   {r.relevant.length?<div className="postmatch-scroll"><table><thead><tr><th>Tempo</th><th>Lance</th><th>Atleta / equipe</th></tr></thead><tbody>{r.relevant.map(e=><tr key={e.id}><td>{e.time}</td><td>{e.action}</td><td>{e.athlete}</td></tr>)}</tbody></table></div>:<p className="postmatch-note">Nenhum gol, assistência ou lance disciplinar confirmado.</p>}
   <p className="postmatch-note">Gols e assistências são apresentados separadamente; o scout não vincula automaticamente um passe a um gol.</p>
   </div><div className="postmatch-overview-stats"><h2>02 <span>Números coletivos</span></h2>
   <div className="postmatch-scroll"><table><thead><tr><th>Indicador</th>{r.periods.map(p=><th key={p.label}>{p.label}</th>)}<th>Total</th></tr></thead><tbody>{COLLECTIVE_COLUMNS.map(([k,,label])=><tr key={k}><th scope="row">{label}</th>{r.periods.map(p=><td key={p.label}>{p.total[k]}</td>)}<td><b>{r.total[k]}</b></td></tr>)}<tr><th scope="row">Aproveitamento de passes</th>{r.periods.map(p=><td key={p.label}>{reportPercent(p.total.accuratePasses,p.total.passes)}</td>)}<td><b>{rate}</b></td></tr></tbody></table></div></div></div>
  </section>
  <section className="postmatch-page">
   <header className="postmatch-dochead"><span>SCOUTHOUSE / ANÁLISE</span><span>{r.clubName} {r.total.goalsFor} × {r.total.goalsAgainst} {r.opponent} · {r.status}</span></header>
   <h2>03 <span>Destaques registrados</span></h2>
   <p className="postmatch-note">Até três posições por volume, incluindo empates; melhor aproveitamento exige pelo menos 10 passes tentados. Não é uma nota de desempenho.</p>
   <RankTable items={r.highlights} empty="Sem volume suficiente para destacar ações registradas."/>
   <h2>04 <span>Pontos de atenção</span></h2>
   <p className="postmatch-note">Volumes absolutos para revisão da comissão, não diagnóstico de qualidade ou recomendação automática sobre atletas.</p>
   <RankTable items={r.attention} empty="Nenhum ponto de atenção registrado nas métricas cobertas."/>
   <p className="postmatch-note">{METHOD_NOTE}</p>
  </section>
  <section className="postmatch-page">
   <header className="postmatch-dochead"><span>SCOUTHOUSE / INDIVIDUAL</span><span>{r.clubName} {r.total.goalsFor} × {r.total.goalsAgainst} {r.opponent} · {r.status}</span></header>
   <h2>05 <span>Desempenho individual</span></h2>
   <p className="postmatch-note">{r.players.filter(p=>p.participated).length} atletas participaram · {r.players.length} relacionados. Minutos arredondados conforme as sessões de scout. Reservas sem entrada permanecem na relação.</p>
   <div className="postmatch-scroll"><table className="postmatch-individual"><thead><tr><th>Nº</th><th>Atleta</th><th>Pos</th><th>Min</th>{INDIVIDUAL_COLUMNS.map(([k,short,label])=><th key={k} title={label}>{short}</th>)}<th>% PC</th></tr></thead><tbody>{r.players.map(p=><tr key={p.athleteId}><td>{p.number||'—'}</td><th scope="row">{p.name}{!p.participated&&<small> Não entrou</small>}</th><td>{p.position||'—'}</td><td>{p.minutes}</td>{INDIVIDUAL_COLUMNS.map(([k])=><td key={k}>{p.stats[k]}</td>)}<td>{reportPercent(p.stats.accuratePasses,p.stats.passes)}</td></tr>)}</tbody><tfoot><tr><th colSpan={4}>Total individual</th>{INDIVIDUAL_COLUMNS.map(([k])=><td key={k}>{r.players.reduce((sum,p)=>sum+p.stats[k],0)}</td>)}<td>{rate}</td></tr></tfoot></table></div>
   <p className="postmatch-note">{INDIVIDUAL_COLUMNS.map(([,short,label])=>short+' '+label).join(' · ')} · % PC aproveitamento de passes. Eventos coletivos sem atleta identificado aparecem apenas no coletivo.</p>
   <p className="postmatch-note">{COVERAGE_NOTE}</p>
   <footer className="postmatch-foot">ScoutHouse · Fechamento confirmado em {new Date(r.closedAt).toLocaleString('pt-BR')} · Uso interno · Conferir antes de compartilhar</footer>
  </section>
 </article>
}
function RankTable({items,empty}:{items:Report['highlights'];empty:string}){
 return items.length?<div className="postmatch-scroll"><table className="postmatch-ranks"><tbody>{items.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{row.entries.map(e=><span key={e.athleteId}>{e.name} <b>{e.value}</b></span>)}</td></tr>)}</tbody></table></div>:<p className="postmatch-note">{empty}</p>
}
