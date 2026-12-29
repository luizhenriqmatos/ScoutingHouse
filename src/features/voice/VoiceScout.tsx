import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,Mic,Pause,Play,Square,Upload,Download,FileText,Check,X} from 'lucide-react'
import type {Athlete,CalendarEvent} from '../../types'
import {downloadBlob} from '../../lib/download'
import {parseVoice,reportVoice,isReviewable,voiceCsv,voiceReviewCsv,voiceActions,timeLabel,type Draft,type Word} from './model'
import {savePart,recordings,deleteRecording,getReview,saveReview,type Recording,type Review} from './store'
import './voice.css'

const MAX_BYTES=50*1024*1024
const MAX_SECONDS=30*60
const emptyBlob=new Blob([])
type WorkingPhase='decoding'|'model'|'inference'|'saving'
const PHASE_LABEL:Record<WorkingPhase,string>={decoding:'Decodificando áudio',model:'Preparando modelo local',inference:'Transcrevendo áudio',saving:'Salvando revisão local'}
const makeName=(type:string)=>'round1-'+new Date().toISOString().replace(/[:.]/g,'-')+(type.includes('mp4')?'.m4a':type.includes('ogg')?'.ogg':'.webm')
type Props={events:CalendarEvent[];athletes:Athlete[];scopeBase:string;clubName:string;category:string;onBack:()=>void}
export function VoiceScout({events,athletes,scopeBase,clubName,category,onBack}:Props){
 const games=events.filter(e=>e.type==='Jogo').sort((a,b)=>b.date.localeCompare(a.date))
 const [game,setGame]=useState(''),scope=game?scopeBase+':'+game:''
 const [files,setFiles]=useState<Recording[]>([]),[selected,setSelected]=useState<Recording|null>(null)
 const [review,setReview]=useState<Review|null>(null),[included,setIncluded]=useState<string[]>([]),[combined,setCombined]=useState<{drafts:Draft[];sources:string[]}|null>(null),[nonOverlap,setNonOverlap]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('')
 const [consent,setConsent]=useState(false),[mode,setMode]=useState<'idle'|'recording'|'paused'|'saving'|'working'>('idle')
 const [seconds,setSeconds]=useState(0),[audioUrl,setAudioUrl]=useState(''),[showReport,setShowReport]=useState(false)
 const [workingPhase,setWorkingPhase]=useState<WorkingPhase|null>(null),[elapsed,setElapsed]=useState(0),[fileProgress,setFileProgress]=useState<number|null>(null)
 const phaseRef=useRef<WorkingPhase|null>(null),startedAt=useRef(0)
 const [filter,setFilter]=useState<'pending'|'all'>('pending')
 const [storageOK,setStorageOK]=useState(false)
 const worker=useRef<Worker|null>(null),rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null)
 const reviewWrite=useRef<Promise<unknown>>(Promise.resolve()),selection=useRef(0),saving=useRef<Promise<unknown>>(Promise.resolve()),active=useRef(true),audio=useRef<HTMLAudioElement|null>(null),job=useRef(0)
 const timer=useRef<number|null>(null),runningSince=useRef(0),recordedMs=useRef(0)
 const mounted=()=>active.current
 function changePhase(next:WorkingPhase|null,progress:number|null=null){phaseRef.current=next;setWorkingPhase(next);setFileProgress(progress)}
 useEffect(()=>{if(mode!=='working')return;const tick=()=>setElapsed(Math.max(0,Math.floor((performance.now()-startedAt.current)/1000)));tick();const id=window.setInterval(tick,1000);return()=>window.clearInterval(id)},[mode])
 useEffect(()=>{active.current=true;return()=>{active.current=false;job.current++;worker.current?.terminate();if(rec.current&&rec.current.state!=='inactive')rec.current.stop();else stream.current?.getTracks().forEach(t=>t.stop());if(timer.current)window.clearInterval(timer.current)}},[])
 useEffect(()=>{let valid=true;selection.current++;setFiles([]);setSelected(null);setReview(null);setIncluded([]);setCombined(null);setNonOverlap(false);setShowReport(false);setStorageOK(false);setError('');if(scope)recordings(scope).then(r=>{if(valid){setFiles(r);setStorageOK(true)}}).catch(()=>valid&&setError('Não foi possível abrir o armazenamento local. Não grave sem backup.'));return()=>{valid=false}},[scope])
 useEffect(()=>{if(!selected){setAudioUrl('');return}const url=URL.createObjectURL(selected.blob);setAudioUrl(url);return()=>URL.revokeObjectURL(url)},[selected])
 useEffect(()=>{if(mode!=='idle'){const prevent=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent)}},[mode])
 async function refresh(){const f=await recordings(scope);if(mounted())setFiles(f);return f}
 async function choose(f:Recording){if(mode!=='idle')return;const token=++selection.current;setSelected(f);setReview(null);setShowReport(false);setCombined(null);setError('');try{await reviewWrite.current;const r=await getReview(scope,f.id);if(mounted()&&selection.current===token)setReview(r??null)}catch{setError('Não foi possível recuperar a revisão.')}}
 async function start(){
  if(!scope||!storageOK||!consent||mode!=='idle')return
  setError('');setStatus('Pedindo acesso ao microfone…');setMode('saving')
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Gravação indisponível neste navegador. Importe o áudio.')
   if(!navigator.storage)throw Error('Armazenamento indisponível')
   const estimate=await navigator.storage.estimate();if(estimate.quota!==undefined&&estimate.usage!==undefined&&estimate.quota-estimate.usage<MAX_BYTES*2)throw Error('Pouco espaço livre. Salve e libere espaço antes de gravar.')
   const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false})
   if(!mounted()){media.getTracks().forEach(t=>t.stop());return}stream.current=media
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t))
   const recorder=new MediaRecorder(media,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:64000});rec.current=recorder
   const id=crypto.randomUUID(),name=makeName(recorder.mimeType);let seq=0;let failed=false;let interrupted=false
   saving.current=Promise.resolve();recordedMs.current=0;runningSince.current=Date.now();setSeconds(0)
   recorder.ondataavailable=e=>{if(!e.data.size)return;const part={scope,id,name,mime:recorder.mimeType||e.data.type,seq:seq++,blob:e.data}
    saving.current=saving.current.then(()=>savePart(part)).catch(()=>{failed=true;if(mounted())setError('Falha no armazenamento. Parte da gravação pode não ter sido salva. Use o gravador de backup.');if(recorder.state!=='inactive')recorder.stop()})}
   recorder.onerror=()=>{interrupted=true;if(mounted())setError('Gravação interrompida. Confira e baixe o trecho recuperado.');if(recorder.state!=='inactive')recorder.stop()}
   media.getTracks().forEach(t=>{t.onended=()=>{interrupted=true;if(recorder.state!=='inactive')recorder.stop()}})
   recorder.onstop=async()=>{if(timer.current)window.clearInterval(timer.current);media.getTracks().forEach(t=>t.stop());rec.current=null;if(mounted())setMode('saving')
    try{await saving.current;if(!failed&&!interrupted&&mounted())await savePart({scope,id,name,mime:recorder.mimeType,seq:-1,blob:emptyBlob,done:true});if(mounted()){await refresh();setStatus(failed||interrupted?'Gravação parcial: confira o trecho.':'Gravação salva neste dispositivo.');setMode('idle')}}catch{if(mounted()){setError('Não foi possível finalizar o arquivo. Confira os trechos recuperados.');setMode('idle')}}}
   recorder.start(3000);setMode('recording');setStatus('Gravando neste dispositivo. Mantenha esta tela aberta.')
   timer.current=window.setInterval(()=>{const ms=recordedMs.current+(recorder.state==='recording'?Date.now()-runningSince.current:0);setSeconds(Math.floor(ms/1000));if(ms>=MAX_SECONDS*1000&&recorder.state!=='inactive')recorder.stop()},500)
  }catch(e){stream.current?.getTracks().forEach(t=>t.stop());setMode('idle');setError(e instanceof Error?e.message:'Não foi possível iniciar.');setStatus('')}
 }
 function togglePause(){const r=rec.current;if(!r)return;if(r.state==='recording'){recordedMs.current+=Date.now()-runningSince.current;r.pause();setMode('paused');setStatus('Gravação em pausa.')}else if(r.state==='paused'){runningSince.current=Date.now();r.resume();setMode('recording');setStatus('Gravando neste dispositivo.')}}
 function stop(){if(rec.current?.state!=='inactive'){rec.current?.stop();setMode('saving')}}
 async function importAudio(file:File){if(!scope||!storageOK||!consent||mode!=='idle')return;setError('');if(file.size===0||file.size>MAX_BYTES){setError('Arquivo vazio ou acima de 50 MB. Divida o áudio em partes.');return}
  setMode('saving');try{
   const sameSize=files.filter(x=>x.blob.size===file.size)
   if(sameSize.length){const hash=async(blob:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join(',');const incoming=await hash(file)
    for(const existing of sameSize){if(await hash(existing.blob)===incoming){selection.current++;setSelected(existing);setReview((await getReview(scope,existing.id))??null);setShowReport(false);setCombined(null);setStatus('Este áudio já está salvo. A cópia existente foi selecionada; nenhum duplicado criado.');return}}}
   const id=crypto.randomUUID();await savePart({scope,id,name:file.name,mime:file.type||'audio/mp4',seq:0,blob:file,done:true});const f=await refresh();const first=f.find(x=>x.id===id);if(first){selection.current++;setSelected(first);setReview(null);setShowReport(false);setCombined(null)}setStatus('Áudio importado e salvo no dispositivo.')}catch{setError('Não foi possível salvar o arquivo.')}finally{setMode('idle')}}
 async function process(){
  if(!selected||!consent||!storageOK||mode!=='idle'||phaseRef.current)return
  const source=selected;const token=++job.current;startedAt.current=performance.now();setElapsed(0);changePhase('decoding');setError('');setMode('working');setStatus('Decodificando arquivo…')
  let context:AudioContext|undefined
  try{
   if(source.blob.size>MAX_BYTES)throw Error('Arquivo acima de 50 MB; divida a gravação.')
   // Check duration using the media element before decoding whenever available.
   if(audio.current&&Number.isFinite(audio.current.duration)&&audio.current.duration>MAX_SECONDS+1)throw Error('Use partes de até 30 minutos.')
   context=new AudioContext({sampleRate:16000})
   const buffer=await context.decodeAudioData(await source.blob.arrayBuffer());if(buffer.duration>MAX_SECONDS+1)throw Error('Use partes de até 30 minutos.')
   if(buffer.sampleRate!==16000)throw Error('Este navegador não disponibilizou áudio a 16 kHz. Tente no computador.')
   const samples=new Float32Array(buffer.length);for(let c=0;c<buffer.numberOfChannels;c++){const channel=buffer.getChannelData(c);for(let i=0;i<samples.length;i++)samples[i]!+=channel[i]!/buffer.numberOfChannels}
   if(!mounted()||job.current!==token)return
   const w=new Worker(new URL('./voice.worker.ts',import.meta.url),{type:'module'});worker.current=w
   const finish=()=>{w.terminate();if(worker.current===w)worker.current=null;if(mounted()&&job.current===token){changePhase(null);setMode('idle')}}
   w.onmessage=async e=>{if(!mounted()||job.current!==token||phaseRef.current==='saving')return;const msg=e.data as {kind:string;text:string;words?:Word[];stage?:'model'|'inference';fileProgress?:number}
    if(msg.kind==='status'){if(msg.stage==='model'||msg.stage==='inference')changePhase(msg.stage,msg.stage==='model'&&typeof msg.fileProgress==='number'&&Number.isFinite(msg.fileProgress)?Math.max(0,Math.min(100,msg.fileProgress)):null);setStatus(msg.text)}
    else if(msg.kind==='error'){setError('Transcrição indisponível: '+msg.text.slice(0,250));setStatus('O áudio permanece salvo. Tente novamente no computador.');finish()}
    else if(msg.kind==='done'){changePhase('saving');setStatus('Salvando revisão neste dispositivo…');try{const words=msg.words??[];if(!words.length&&msg.text.trim())throw Error('A transcrição não retornou tempos verificáveis. Nenhum lance foi criado.')
      const r={scope,id:source.id,words,drafts:parseVoice(words),text:msg.text};await saveReview(r);if(mounted()&&job.current===token){setReview(r);setShowReport(false);setStatus('Transcrição pronta. Confira os lances indicados e adicione os que faltarem.')}}catch(e){if(mounted()&&job.current===token){setError(e instanceof Error?e.message:'Falha ao salvar revisão.');setStatus('O áudio permanece salvo. Tente novamente.')}}finally{finish()}}
   };w.onerror=()=>{if(phaseRef.current==='saving')return;if(mounted()&&job.current===token){setError('O motor de voz não conseguiu iniciar. Tente em um computador.');setStatus('Áudio salvo.')}finish()}
   w.postMessage({samples},[samples.buffer])
  }catch(e){if(mounted()&&job.current===token){setError(e instanceof Error?e.message:'Não foi possível transcrever.');setStatus('Áudio preservado.');changePhase(null);setMode('idle')}}finally{if(context)await context.close().catch(()=>{})}
 }
 function cancel(){if(phaseRef.current==='saving'||!phaseRef.current)return;job.current++;worker.current?.terminate();worker.current=null;changePhase(null);setStatus('Transcrição cancelada. Áudio preservado.');setMode('idle')}
 function persist(next:Review){setReview(next);setShowReport(false);setCombined(null);reviewWrite.current=reviewWrite.current.then(()=>saveReview(next)).catch(()=>{if(mounted())setError('Revisão não persistida. Exporte os dados antes de sair.')})}
 function update(d:Draft,patch:Partial<Draft>){if(!review)return;const next={...d,...patch};void persist({...review,drafts:review.drafts.map(x=>x.id===d.id?next:x)})}
 function addDraft(){if(!review)return;void persist({...review,drafts:[...review.drafts,{id:crypto.randomUUID(),time:audio.current?.currentTime??0,shirt:'',action:'',warning:'Lance adicionado manualmente',source:'Adicionado na revisão',status:'pending'}]})}
 async function combine(){
  setError('');try{await reviewWrite.current;const complete:Draft[]=[];const names:string[]=[]
   for(const id of included){const f=files.find(x=>x.id===id);const r=await getReview(scope,id);if(!f||!r||reportVoice(r.drafts,athletes).pending>0)throw Error('Revise todos os lances de cada gravação selecionada antes de consolidar.');names.push(f.name);complete.push(...r.drafts.map(d=>({...d,id:id+':'+d.id,source:f.name+' | '+d.source})))}
   if(!reportVoice(complete,athletes).confirmed)throw Error('Nenhum lance confirmado nas partes selecionadas.')
   setCombined({drafts:complete,sources:names});setShowReport(true)
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível consolidar.')}
 }
 const report=reportVoice(review?.drafts??[],athletes),output=reportVoice(combined?.drafts??review?.drafts??[],athletes),currentGame=games.find(g=>g.id===game)
 const busy=mode!=='idle'
 return <section className="voice-page content-section" aria-label="Scout por voz">
  <header className="voice-head"><button type="button" className="secondary-button" disabled={busy} onClick={onBack}><ArrowLeft size={16}/> Visão geral</button><span className="workspace-kicker">BETA · PÓS-JOGO</span></header>
  <h2>Scout por voz.</h2><p className="voice-subtitle">Grave o jogo. Revise os lances. Entregue o relatório.</p><div className="voice-card" role="note"><strong>Beta — use em paralelo ao scout oficial.</strong><p className="voice-tip">Gravações longas e celulares ainda estão em homologação. Faça um teste curto antes da partida, mantenha um gravador independente de backup e baixe cada trecho salvo. O relatório de voz não altera os dados oficiais.</p></div>
  <div className="voice-card"><label>Partida do calendário<select value={game} disabled={busy} onChange={e=>{setGame(e.target.value);setConsent(false)}}><option value="">Selecione uma partida</option>{games.map(g=><option value={g.id} key={g.id}>{g.date} · {g.title}</option>)}</select></label>
  {!games.length&&<p>Cadastre uma partida no Calendário MD para começar.</p>}
  {scope&&<><label className="voice-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> Tenho autorização para gravar e analisar este áudio. Arquivos permanecem neste dispositivo; não use aparelhos compartilhados.</label><p className="voice-tip">Prefira blocos curtos de 5 a 10 minutos nesta beta (limite de 30 minutos). Mantenha o Round1 aberto, a tela desbloqueada e um gravador de backup. A transcrição é feita depois do jogo.</p>
  <div className="voice-record"><div><span>{mode==='recording'?'● GRAVANDO':mode==='paused'?'PAUSADO':'GRAVADOR'}</span><strong>{timeLabel(seconds)}</strong></div><div className="voice-buttons">{mode==='recording'||mode==='paused'?<><button className="secondary-button" onClick={togglePause}>{mode==='paused'?<Play size={18}/>:<Pause size={18}/>} {mode==='paused'?'Retomar':'Pausar'}</button><button className="primary-button" onClick={stop}><Square size={18}/> Encerrar</button></>:<button className="primary-button" disabled={busy||!consent||!storageOK} onClick={()=>void start()}><Mic size={18}/> Gravar dentro do Round1</button>}</div></div>
  <label className="voice-import"><Upload size={18}/> Importar áudio existente <input aria-label="Importar áudio existente" type="file" accept="audio/*,.m4a,.webm,.mp3,.wav,.ogg" disabled={busy||!consent||!storageOK} onChange={e=>{const f=e.target.files?.[0];if(f)void importAudio(f);e.target.value=''}}/></label></>}
  {status&&<p role="status" className="voice-status">{status}</p>}{error&&<p role="alert" className="notice error">{error}</p>}
  </div>
  {scope&&files.length>0&&<div className="voice-card"><h3>Gravações desta partida</h3>{files.map(f=><div className="voice-file" key={f.id}><button className="secondary-button" disabled={busy} onClick={()=>void choose(f)}>{selected?.id===f.id?'✓ ':''}{f.name} · {(f.blob.size/1048576).toFixed(1)} MB {!f.complete?'· Parcial':''}</button><button className="secondary-button" onClick={()=>downloadBlob(f.name,f.blob)} aria-label={'Baixar '+f.name}><Download size={16}/></button><button className="secondary-button" disabled={busy} onClick={async()=>{if(window.confirm('Excluir esta gravação e sua revisão deste dispositivo?')){await reviewWrite.current;await deleteRecording(scope,f.id);setIncluded(old=>old.filter(id=>id!==f.id));setCombined(null);setShowReport(false);if(selected?.id===f.id){setSelected(null);setReview(null)}await refresh()}}} aria-label={'Excluir '+f.name}><X size={16}/></button></div>)}</div>}
  {selected&&<div className="voice-card"><h3>Ouvir e transcrever</h3><audio ref={audio} src={audioUrl} controls preload="metadata"/><p className="voice-tip">O primeiro uso baixa cerca de 250 MB de modelo, além do motor de voz. Recomendamos computador conectado à tomada para arquivos longos. O áudio não é enviado a um serviço externo.</p>
  {mode==='working'?<div className="voice-work" aria-label="Andamento da transcrição">
    <strong>{workingPhase?PHASE_LABEL[workingPhase]:'Preparando transcrição'}</strong>
    <progress aria-label={fileProgress===null?'Processamento sem percentual disponível':'Percentual do arquivo atual do modelo'} max={100} {...(fileProgress===null?{}:{value:fileProgress})}/>
    <p className="voice-tip">Tempo decorrido: <b aria-live="off">{timeLabel(elapsed)}</b> · {fileProgress!==null?`${fileProgress}% do arquivo atual do modelo.`:'Este passo não informa percentual ou previsão de conclusão.'} Mantenha a tela aberta.</p>
    <button className="secondary-button" disabled={workingPhase==='saving'} onClick={cancel}>{workingPhase==='saving'?'Finalizando revisão local…':'Cancelar sem apagar o áudio'}</button>
   </div>:<button className="primary-button" disabled={busy||!consent||!!review||!storageOK} onClick={()=>void process()}><FileText size={17}/> Transcrever e identificar lances</button>}</div>}
  {review&&<div className="voice-card"><h3>Revisão do scout</h3><p>{report.confirmed} confirmados · {report.pending} pendentes · {report.discarded} descartados</p><p className="voice-tip">O tempo é aproximado, no trecho da gravação, não no cronômetro do jogo. Confirme somente ações da sua equipe. Camisas duplicadas no elenco exigem correção. Camisas não cadastradas aparecem sem nome no relatório.</p>
  <div className="voice-buttons"><button className="secondary-button" onClick={addDraft}>+ Lance manual</button><button className="secondary-button" onClick={()=>setFilter(filter==='pending'?'all':'pending')}>{filter==='pending'?'Mostrar todos':'Somente pendentes'}</button><button className="secondary-button" onClick={()=>downloadBlob('round1-revisao-voz.csv',new Blob([voiceReviewCsv(review.drafts,athletes)],{type:'text/csv;charset=utf-8'}))}><Download size={16}/> Exportar revisão (todos os lances)</button></div><p className="voice-tip">A revisão exportada inclui pendentes, confirmados e descartados; pode conter o texto do áudio. Guarde-a com segurança. Não é o relatório oficial.</p>
  <details><summary>Transcrição automática (pode conter erros)</summary><p className="voice-transcript">{review.text}</p></details>
  <datalist id="voice-roster">{athletes.filter(a=>a.number.trim()).map(a=><option key={a.id} value={a.number}>{a.name}</option>)}</datalist><div className="voice-rows">{review.drafts.filter(d=>filter==='all'||d.status==='pending').map(d=><article className="voice-row" key={d.id}><button className="secondary-button voice-time" onClick={()=>{if(audio.current){audio.current.currentTime=Math.max(0,d.time-2);void audio.current.play().catch(()=>{})}}}><Play size={14}/> {timeLabel(d.time)}</button><div className="voice-row-text"><strong>{d.status==='confirmed'?'CONFIRMADO':d.status==='discarded'?'DESCARTADO':'PENDENTE'}</strong><p>{d.source}</p>{d.warning&&<small>{d.warning}</small>}</div><label>Camisa<input type="text" inputMode="numeric" maxLength={2} pattern="[0-9]{1,2}" value={d.shirt} list="voice-roster" onChange={e=>update(d,{shirt:e.target.value.replace(/[^0-9]/g,''),status:'pending'})}/></label><label>Ação<select value={d.action} onChange={e=>update(d,{action:e.target.value as Draft['action'],status:'pending'})}><option value="">Selecionar</option>{voiceActions.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label><div className="voice-buttons"><button className="primary-button" disabled={!isReviewable(d,athletes)||d.status==='confirmed'} onClick={()=>update(d,{status:'confirmed'})}><Check size={14}/> Confirmar</button><button className="secondary-button" disabled={d.status==='discarded'} onClick={()=>update(d,{status:'discarded'})}>Descartar</button></div></article>)}</div>
  <button className="primary-button" disabled={report.pending>0||report.confirmed===0} onClick={()=>{setCombined(null);setShowReport(true)}}>Gerar relatório dos lances confirmados</button></div>}
  {files.length>1&&<div className="voice-card"><h3>Consolidar a partida</h3><p>Selecione as gravações revisadas, sem sobreposição; o relatório soma apenas lances confirmados.</p>{files.map(f=><label className="voice-consent" key={f.id}><input type="checkbox" checked={included.includes(f.id)} disabled={busy} onChange={e=>{setIncluded(old=>e.target.checked?[...old,f.id]:old.filter(id=>id!==f.id));setNonOverlap(false);setShowReport(false);setCombined(null)}}/>{f.name}</label>)}<label className="voice-consent"><input type="checkbox" checked={nonOverlap} disabled={busy} onChange={e=>setNonOverlap(e.target.checked)}/> Confirmei que as partes selecionadas não repetem o mesmo trecho do jogo.</label><button className="primary-button" disabled={busy||!nonOverlap||included.length<2} onClick={()=>void combine()}>Gerar relatório consolidado</button></div>}
  {showReport&&output.pending===0&&output.confirmed>0&&(review||combined)&&<div className="voice-card voice-print"><span className="workspace-kicker">ROUND1 · RELATÓRIO DE ÁUDIO</span><h2>{currentGame?.title}</h2><p>{clubName} · {category} · {currentGame?.date}</p><p>Base: {output.confirmed} ações revisadas. {output.discarded} descartadas. {combined?'Relatório consolidado de '+combined.sources.length+' partes. ':''}Cobertura não aferida; não representa scout oficial nem placar.</p><div className="voice-totals"><div><small>Passes certos</small><b>{output.totals.pass_ok}</b></div><div><small>Precisão de passes</small><b>{output.passAccuracy===null?'—':output.passAccuracy.toFixed(1)+'%'}</b></div><div><small>Interceptações</small><b>{output.totals.interception}</b></div></div>
  <h3>Resumo coletivo</h3><div className="voice-summary">{voiceActions.map(([id,label])=><span key={id}>{label}: <b>{output.totals[id]}</b></span>)}</div><h3>Por atleta</h3><div className="table-wrap"><table className="perf-table"><thead><tr><th>Atleta</th>{voiceActions.map(([id,label])=><th key={id}>{label}</th>)}</tr></thead><tbody>{output.players.map(p=><tr key={p.number}><td>{p.number} · {p.name}</td>{voiceActions.map(([id])=><td key={id}>{p.counts[id]}</td>)}</tr>)}</tbody></table></div>
  <div className="voice-buttons voice-no-print"><button className="primary-button" onClick={()=>window.print()}>Imprimir / salvar PDF</button><button className="secondary-button" onClick={()=>downloadBlob('round1-scout-voz.csv',new Blob([voiceCsv(combined?.drafts??review?.drafts??[],athletes,combined?.sources)],{type:'text/csv;charset=utf-8'}))}>Baixar CSV dos lances</button></div></div>}
 </section>
}
