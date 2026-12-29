import { useEffect,useState } from 'react'
import { CheckCircle2,ShieldCheck } from 'lucide-react'
import { fetchForm,sendForm,type PublicForm } from './loadApi'
import { validLoad } from './loadMetrics'
import { formatDate } from '../../shared/lib/dates'
import './load.css'
export function PublicLoadForm({token}:{token:string}){
  const [form,setForm]=useState<PublicForm|null>(null)
  const [state,setState]=useState<'loading'|'ready'|'invalid'|'done'|'error'>('loading')
  const [pse,setPse]=useState<number|null>(null)
  const [minutes,setMinutes]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{let active=true;setState('loading');fetchForm(token).then(data=>{if(active){setForm(data);setState(data?'ready':'invalid')}}).catch(()=>{if(active)setState('error')});return()=>{active=false}},[token,attempt])
  const canSubmit=pse!==null&&minutes!==''&&validLoad(pse,Number(minutes))
  async function submit(){if(!canSubmit||busy)return;setBusy(true);setError('');try{if(await sendForm(token,pse!,Number(minutes))){setState('done');setForm(null);window.history.replaceState(null,'',window.location.pathname)}else{setState('invalid')}}catch{setError('Não foi possível confirmar o envio. Tente novamente ou peça à comissão para conferir a resposta.')}finally{setBusy(false)}}
  return <main className="load-public"><div className="load-public-brand"><span className="brand-mark">R1</span><b>ROUND1 · CARGA DE TREINO</b></div><div className="load-card">
    {state==='loading'&&<p role="status">Abrindo formulário...</p>}
    {state==='error'&&<><h1>Não foi possível abrir</h1><p>Confira sua conexão e tente novamente.</p><button className="primary-button" onClick={()=>setAttempt(x=>x+1)}>Tentar novamente</button></>}
    {state==='invalid'&&<><h1>Link indisponível</h1><p>Este link pode ter sido usado, substituído, expirado ou encerrado. Peça um novo à comissão.</p></>}
    {state==='done'&&<><CheckCircle2 size={42}/><h1>Resposta enviada!</h1><p>Sua percepção de esforço foi registrada. Obrigado.</p></>}
    {state==='ready'&&form&&<form onSubmit={e=>{e.preventDefault();void submit()}}><div className="load-form-context"><b>{form.category}</b><span>{formatDate(form.event_date)} {form.md_tag&&' · '+form.md_tag}</span></div><h1>Como foi sua sessão?</h1><p className="load-form-person">{form.athlete_name}<span>{form.event_title}</span></p><fieldset disabled={busy} className="load-fieldset"><legend>Esforço percebido (PSE)</legend><p>Considerando a sessão inteira, quanto esforço você sentiu?</p><div className="load-scale">{Array.from({length:11},(_,i)=><button type="button" key={i} className={pse===i?'selected':''} aria-pressed={pse===i} onClick={()=>setPse(i)}>{i}</button>)}</div><div className="load-scale-label"><span>0 · Nenhum esforço</span><span>10 · Máximo</span></div><p className="load-selected-value" aria-live="polite">{pse===null?'Escolha um número de 0 a 10.':'Esforço selecionado: '+pse+' de 10'}</p></fieldset><label className="load-label">Minutos efetivamente realizados<input type="number" min="1" max="1440" step="1" inputMode="numeric" value={minutes} onChange={e=>setMinutes(e.target.value)} placeholder="Ex.: 90" required disabled={busy}/></label><p className="load-note">Responda individualmente. Se você não participou, avise a comissão em vez de registrar minutos.</p>{error&&<div className="notice error" role="alert">{error}</div>}<button className="primary-button full-button" disabled={!canSubmit||busy} type="submit">{busy?'Enviando...':'Enviar resposta'}</button></form>}
  </div><small className="load-privacy"><ShieldCheck size={15}/> Sua resposta é individual e acessível à comissão autorizada.</small></main>
}
