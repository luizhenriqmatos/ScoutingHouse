import { useEffect,useState,type CSSProperties } from 'react'
import { CheckCircle2,ShieldCheck } from 'lucide-react'
import { fetchForm,sendForm,type PublicForm } from './loadApi'
import { effortColors,effortLabels,painRegions,validMonitoring,type PainRegion } from './loadMetrics'
import { formatDate } from '../../shared/lib/dates'
import './load.css'

export function PublicLoadForm({token}:{token:string}){
 const [form,setForm]=useState<PublicForm|null>(null)
 const [state,setState]=useState<'loading'|'ready'|'invalid'|'done'|'error'>('loading')
 const [pse,setPse]=useState<number|null>(null), [pain,setPain]=useState<boolean|null>(null)
 const [declined,setDeclined]=useState(false)
 const [regions,setRegions]=useState<PainRegion[]>([]),[intensity,setIntensity]=useState<number|null>(null),[notes,setNotes]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0)
 useEffect(()=>{let active=true;setState('loading');fetchForm(token).then(data=>{if(active){setForm(data);setState(data?'ready':'invalid')}}).catch(()=>{if(active)setState('error')});return()=>{active=false}},[token,attempt])
 const canSubmit=validMonitoring(pse,pain,regions,intensity,notes,declined)
 function selectPain(v:boolean){setDeclined(false);setPain(v);setRegions([]);setIntensity(v?null:0)}
 function declinePain(){setDeclined(true);setPain(null);setRegions([]);setIntensity(null);setNotes('')}
 async function submit(){
  if(!canSubmit||busy)return
  setBusy(true);setError('')
  try{
   if(await sendForm(token,pse!,{reported:pain,regions,intensity,notes})){
    setState('done');setForm(null);setNotes('');setRegions([]);window.history.replaceState(null,'',window.location.pathname)
   }else setState('invalid')
  }catch{setError('Não foi possível confirmar o envio. Tente novamente ou peça à comissão para conferir a resposta.')}finally{setBusy(false)}
 }
 return <main className="load-public"><div className="load-public-brand"><span className="brand-mark">R1</span><b>ROUND1 · MONITORAMENTO</b></div><div className="load-card">
  {state==='loading'&&<p role="status">Abrindo formulário...</p>}
  {state==='error'&&<><h1>Não foi possível abrir</h1><p>Confira sua conexão e tente novamente.</p><button className="primary-button" onClick={()=>setAttempt(x=>x+1)}>Tentar novamente</button></>}
  {state==='invalid'&&<><h1>Link indisponível</h1><p>Este link pode ter sido usado, substituído, expirado ou encerrado. Peça um novo à comissão.</p></>}
  {state==='done'&&<><CheckCircle2 size={42}/><h1>Resposta enviada!</h1><p>Sua percepção de esforço foi registrada. O monitoramento de dor só foi registrado se você quis informar. A comissão informará os minutos. Obrigado.</p></>}
  {state==='ready'&&form&&<form onSubmit={e=>{e.preventDefault();void submit()}}>
   <div className="load-form-context"><b>{form.event_type}</b><span>{formatDate(form.event_date)} {form.md_tag&&' · '+form.md_tag}</span></div>
   <h1>Como você se sentiu?</h1><p className="load-note">{form.event_title}</p>
   <fieldset disabled={busy} className="load-fieldset"><legend>1. Esforço percebido (PSE)</legend><p>Considerando toda a sessão, quanto esforço você sentiu?</p>
    <div className="load-scale effort-scale">{effortColors.map((color,i)=><button type="button" key={i} style={{backgroundColor:color,'--monitoring-scale':color} as CSSProperties} className={pse===i?'selected':''} aria-pressed={pse===i} title={effortLabels[i]} onClick={()=>setPse(i)}>{i}</button>)}</div><div className="load-scale-label"><span>0 · Nenhum</span><span>5 · Forte</span><span>10 · Máximo</span></div>
    <p className="load-selected-value" aria-live="polite">{pse===null?'Escolha um número de 0 a 10.':pse+' de 10 · '+effortLabels[pse]}</p>
   </fieldset>
   <fieldset disabled={busy} className="load-fieldset"><legend>2. Sentiu dor ou desconforto? (opcional)</legend><p>Serve ao acompanhamento individual pela comissão autorizada, não a diagnóstico. Informe apenas se a coleta foi devidamente autorizada pelo clube e, quando aplicável, pelo responsável. Você pode preferir não informar.</p><div className="monitoring-answer">
    <button type="button" aria-pressed={pain===false} className="secondary-button" onClick={()=>selectPain(false)}>Não</button>
    <button type="button" aria-pressed={pain===true} className="secondary-button" onClick={()=>selectPain(true)}>Sim</button>
    <button type="button" aria-pressed={declined} className="secondary-button" onClick={declinePain}>Prefiro não informar</button>
   </div></fieldset>
   {pain===true&&<><fieldset disabled={busy} className="load-fieldset"><legend>Em qual região? (marque todas que se aplicam)</legend><div className="monitoring-regions">{painRegions.map(([id,label])=><label key={id}><input type="checkbox" checked={regions.includes(id)} onChange={e=>setRegions(old=>e.target.checked?[...old,id]:old.filter(r=>r!==id))}/>{label}</label>)}</div></fieldset>
   <fieldset disabled={busy} className="load-fieldset"><legend>Intensidade da dor ou desconforto</legend><p>1 = muito leve; 10 = máxima. Se não sentiu dor, selecione “Não” acima.</p>
    <div className="load-scale pain-scale">{effortColors.slice(1).map((color,index)=>{const i=index+1;return <button type="button" key={i} style={{backgroundColor:color,'--monitoring-scale':color} as CSSProperties} aria-pressed={intensity===i} className={intensity===i?'selected':''} aria-label={'Dor '+i} onClick={()=>setIntensity(i)}>{i}</button>})}</div><p className="load-selected-value" aria-live="polite">{intensity===null?'Selecione a intensidade.':'Intensidade: '+intensity+' de 10'}</p>
   </fieldset></>}
   {pain!==null&&<label className="load-label">Observações (opcional)<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} rows={2} placeholder="Se necessário, informe um detalhe para a comissão." disabled={busy}/></label>}
   <p className="load-note">Os minutos serão informados pela comissão. Não inclua informações médicas desnecessárias. Este formulário é de acompanhamento, não de diagnóstico.</p>
   {error&&<div className="notice error" role="alert">{error}</div>}<button className="primary-button full-button" disabled={!canSubmit||busy} type="submit">{busy?'Enviando...':'Enviar resposta'}</button>
  </form>}
 </div><small className="load-privacy"><ShieldCheck size={15}/> Resposta individual; dor e observações acessíveis somente à comissão autorizada. Responda apenas se recebeu este link para você.</small></main>
}
