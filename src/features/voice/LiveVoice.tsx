import {useEffect,useRef,useState} from 'react'
import {Check,Mic,Square,X} from 'lucide-react'
import {PLAYER_ACTIONS,formatClock,type PlayerAction} from '../../lib/match'
import {inferLiveVoice,canConfirmLiveVoice,type VoiceCapture,type VoiceStamp,type LiveVoiceDraft} from './liveVoiceModel'
import './liveVoice.css'

type Props={
 capture:()=>VoiceCapture|null
 current:VoiceStamp|null
 eligible:string[]
 canRecord:boolean
 onConfirm:(action:PlayerAction,athleteId:string,cap:VoiceCapture)=>Promise<boolean>
}
type Stage='off'|'preparing'|'ready'|'permission'|'recording'|'working'|'review'
const LIMIT_MS=12000

/** Live short audio is held in memory only. Neither audio nor transcript enters the match outbox. */
export function LiveVoice(props:Props){
 const latest=useRef(props);latest.current=props
 const [stage,setStage]=useState<Stage>('off')
 const stageRef=useRef<Stage>('off')
 const change=(s:Stage)=>{stageRef.current=s;setStage(s)}
 const worker=useRef<Worker|null>(null),recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null)
 const token=useRef(0),mounted=useRef(false),timer=useRef<number|null>(null),timeout=useRef<number|null>(null)
 const captured=useRef<VoiceCapture|null>(null)
 const [consent,setConsent]=useState(false),[expanded,setExpanded]=useState(false)
 const [status,setStatus]=useState(''),[error,setError]=useState(''),[transcript,setTranscript]=useState('')
 const [draft,setDraft]=useState<LiveVoiceDraft|null>(null),[currentCapture,setCurrentCapture]=useState<VoiceCapture|null>(null)
 const [confirming,setConfirming]=useState(false),[attempted,setAttempted]=useState(false),lock=useRef(false)
 const [saved,setSaved]=useState('')
 const reviewActions=useRef<HTMLDivElement|null>(null)
 useEffect(()=>{if(stage==='review')reviewActions.current?.scrollIntoView({block:'nearest',inline:'nearest'})},[stage])
 const mediaAvailable=typeof window!=='undefined'&&!!navigator.mediaDevices?.getUserMedia&&!!window.MediaRecorder&&!!window.AudioContext&&!!window.Worker
 function cleanupMedia(){
  if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null}
  const rec=recorder.current;recorder.current=null
  if(rec&&rec.state!=='inactive'){rec.onstop=null;rec.ondataavailable=null;try{rec.stop()}catch{/* no-op */}}
  stream.current?.getTracks().forEach(t=>{t.onended=null;t.stop()});stream.current=null
 }
 function cleanupWorker(){if(timeout.current!==null){window.clearTimeout(timeout.current);timeout.current=null}worker.current?.terminate();worker.current=null}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;token.current++;cleanupMedia();cleanupWorker()}},[])
 useEffect(()=>{const hidden=()=>{if(document.visibilityState==='hidden'&&['permission','recording'].includes(stageRef.current))fail('Gravação cancelada ao sair da tela. Nenhum lance foi registrado.',true)};document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden)},[])
 useEffect(()=>{if(['permission','recording','working','review'].includes(stage)){const protect=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',protect);return()=>window.removeEventListener('beforeunload',protect)}},[stage])
 function fail(message:string,keepWorker=false){
  token.current++;cleanupMedia();if(!keepWorker)cleanupWorker()
  captured.current=null;setCurrentCapture(null);setDraft(null);setTranscript('')
  setStatus('');setError(message);change(worker.current?'ready':'off')
 }
 function prepare(){
  if(!consent||!mediaAvailable||stageRef.current!=='off')return
  setError('');setSaved('');change('preparing');setStatus('Preparando voz neste aparelho…')
  try{
   const w=new Worker(new URL('./voice.worker.ts',import.meta.url),{type:'module'});worker.current=w
   w.onmessage=({data}:MessageEvent<{kind:string;text?:string}>)=>{
    if(!mounted.current||worker.current!==w)return
    if(data.kind==='status')setStatus(data.text??'')
    else if(data.kind==='ready'&&stageRef.current==='preparing'){if(timeout.current!==null)window.clearTimeout(timeout.current);timeout.current=null;change('ready');setStatus('Voz pronta neste aparelho.')}
    else if(data.kind==='error')fail('Não foi possível preparar ou reconhecer a voz. Tente novamente ou continue pelo registro manual.')
    else if(data.kind==='done'&&stageRef.current==='working'){
     if(timeout.current!==null)window.clearTimeout(timeout.current);timeout.current=null
     const cap=captured.current;const text=(data.text??'').trim()
     if(!cap||!text){fail('Nenhuma fala reconhecida. Tente novamente ou use o registro manual.',true);return}
     setTranscript(text.slice(0,500));setDraft(inferLiveVoice(text,cap));setCurrentCapture(cap);setStatus('');change('review')
    }
   }
   w.onerror=()=>{if(mounted.current&&worker.current===w)fail('Motor de voz indisponível. Continue pelo registro manual.')}
   timeout.current=window.setTimeout(()=>fail('O modelo demorou demais para preparar. Tente com boa internet; o scout manual segue disponível.'),180000)
   w.postMessage({kind:'prepare'})
  }catch{fail('Este aparelho não conseguiu iniciar o motor de voz.')}
 }
 async function start(){
  if(stageRef.current!=='ready'||!worker.current||!latest.current.canRecord||!latest.current.capture())return
  const job=++token.current
  setError('');setSaved('');setAttempted(false);setStatus('Aguardando acesso ao microfone…');change('permission')
  try{
   const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false})
   if(!mounted.current||token.current!==job){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media
   const cap=latest.current.capture()
   if(!cap||!latest.current.canRecord){fail('O jogo não está disponível para registro de voz.',true);return}
   captured.current=cap
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t))
   const rec=new MediaRecorder(media,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:64000});recorder.current=rec
   const parts:Blob[]=[]
   rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
   rec.onerror=()=>{if(mounted.current&&token.current===job)fail('Falha na gravação. Nenhum lance foi registrado.',true)}
   media.getTracks().forEach(t=>t.onended=()=>{if(mounted.current&&token.current===job)fail('Microfone interrompido. Nenhum lance foi registrado.',true)})
   rec.onstop=async()=>{
    cleanupMedia()
    if(!mounted.current||token.current!==job)return
    setStatus('Reconhecendo comando neste aparelho…');change('working')
    let ctx:AudioContext|undefined
    try{
     const blob=new Blob(parts,{type:rec.mimeType||parts[0]?.type})
     if(!blob.size)throw Error('Gravação vazia')
     ctx=new AudioContext({sampleRate:16000})
     const buffer=await ctx.decodeAudioData(await blob.arrayBuffer())
     if(!mounted.current||token.current!==job)return
     if(buffer.sampleRate!==16000||buffer.duration>15||buffer.duration<0.12)throw Error('Duração ou formato inválido')
     const samples=new Float32Array(buffer.length)
     for(let c=0;c<buffer.numberOfChannels;c++){
      const channel=buffer.getChannelData(c)
      for(let i=0;i<samples.length;i++)samples[i]!+=channel[i]!/buffer.numberOfChannels
     }
     if(!worker.current)throw Error('Motor indisponível')
     timeout.current=window.setTimeout(()=>fail('O reconhecimento demorou demais. Nenhum lance foi registrado.'),45000)
     worker.current.postMessage({samples,live:true},[samples.buffer])
    }catch{if(mounted.current&&token.current===job)fail('Não foi possível ler este áudio curto. Tente novamente ou registre manualmente.',true)}
    finally{await ctx?.close().catch(()=>{})}
   }
   rec.start()
   change('recording');setStatus('Gravando · fale uma ação por vez (até 12 s).')
   timer.current=window.setTimeout(()=>{if(rec.state!=='inactive')rec.stop()},LIMIT_MS)
  }catch{if(mounted.current&&token.current===job)fail('Microfone indisponível ou sem permissão. Continue pelo registro manual.',true)}
 }
 function stop(){if(stageRef.current==='recording'&&recorder.current?.state==='recording'){change('working');recorder.current.stop();setStatus('Reconhecendo comando neste aparelho…')}}
 function cancel(){
  if(lock.current)return
  const kill=stageRef.current==='preparing'||stageRef.current==='working'
  token.current++;cleanupMedia();if(kill)cleanupWorker()
  captured.current=null;setCurrentCapture(null);setDraft(null);setTranscript('');setError('')
  setStatus('Cancelado. Nenhum lance de voz registrado.');change(worker.current?'ready':'off')
 }
 async function confirm(){
  if(lock.current||!draft||!currentCapture||!latest.current.canRecord||!canConfirmLiveVoice(currentCapture,latest.current.current,latest.current.eligible,draft))return
  lock.current=true;setConfirming(true);setAttempted(true);setError('')
  const chosen=draft
  try{
   const ok=await latest.current.onConfirm(chosen.action as PlayerAction,chosen.athleteId,currentCapture)
   if(!mounted.current)return
   if(ok){
    const name=currentCapture.roster.find(p=>p.athleteId===chosen.athleteId)?.athleteName
    const action=PLAYER_ACTIONS.find(a=>a.kind===chosen.action)?.label
    setSaved(action+' · '+name+' — confirmado no aparelho')
    captured.current=null;setCurrentCapture(null);setDraft(null);setTranscript('');setStatus('');change('ready')
   }else setError('Registro não confirmado. Confira as pendências antes de tentar novamente.')
  }catch{if(mounted.current)setError('Registro não confirmado. Confira a sincronização.')}
  finally{lock.current=false;if(mounted.current)setConfirming(false)}
 }
 const isReady=stage==='ready'
 const allowed=!!draft&&!!currentCapture&&props.canRecord&&canConfirmLiveVoice(currentCapture,props.current,props.eligible,draft)
 return <section className="live-voice" aria-label="Registro por voz ao vivo">
  <div className="live-voice-head">
   <div><h3><Mic size={17}/> Scout por voz <small>Beta</small></h3><p>{stage==='off'?'Uma fala, um lance.':stage==='ready'?'Fale o atleta e a ação.':stage==='review'?'Confira antes de registrar.':stage==='recording'?'Microfone ligado neste aparelho.':'Registro manual continua disponível.'}</p></div>
   {stage==='off'&&!expanded?<button className="secondary-button" onClick={()=>setExpanded(true)} type="button" aria-expanded={false}>Ativar voz</button>:isReady?<button type="button" className="primary-button live-voice-record" disabled={!props.canRecord||!props.current} onClick={()=>void start()}><Mic size={18}/> Gravar lance</button>:stage==='recording'?<button className="primary-button live-voice-stop" type="button" onClick={stop}><Square size={16}/> Parar e reconhecer</button>:null}
  </div>
  {stage==='off'&&expanded&&<div className="live-voice-setup"><p>Use o microfone por até 12 segundos. Primeiro uso: cerca de 250 MB de modelo, com internet. O áudio é processado neste aparelho e descartado; confirme cada lance. Teste antes de ir a campo.</p><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Tenho autorização para gravar e analisar a voz.</label>{!mediaAvailable&&<p role="alert">Este navegador não oferece gravação local compatível.</p>}<button className="primary-button" disabled={!consent||!mediaAvailable} type="button" onClick={prepare}>Preparar voz</button><button className="secondary-button" type="button" onClick={()=>setExpanded(false)}>Ocultar</button></div>}
  {isReady&&<div className="live-voice-example-row"><p className="live-voice-example">Ex.: “Léo Jardim, passe certo” ou “camisa 8, passe certo”. Use o nome cadastrado ou uma camisa única. Fale após “Gravando”. {!props.current&&'Aguarde o período do jogo.'}</p><button className="link-button" type="button" onClick={()=>{cleanupWorker();setStatus('');setError('');setExpanded(false);change('off')}}>Desativar voz</button></div>}
  {['preparing','permission','recording','working'].includes(stage)&&<div className="live-voice-state"><span role="status">{status}</span><button type="button" className="secondary-button" onClick={cancel}><X size={15}/> Cancelar</button></div>}
  {stage==='review'&&draft&&currentCapture&&<div className="live-voice-review">
   <p className="live-voice-transcript"><small>Reconhecido · {currentCapture.stamp.period}ºT · {formatClock(currentCapture.stamp.clockSeconds)} (início do áudio)</small><strong>{transcript}</strong></p>
   {draft.notice&&<p role="status" className="live-voice-warn">{draft.notice}</p>}
   <div className="live-voice-fields">
    <label>Atleta<select aria-label="Atleta do lance por voz" value={draft.athleteId} disabled={confirming||attempted} onChange={e=>setDraft({...draft,athleteId:e.target.value})}><option value="">Selecione o atleta</option>{currentCapture.roster.filter(p=>currentCapture.eligibleIds.includes(p.athleteId)).map(p=><option key={p.athleteId} value={p.athleteId} disabled={!props.eligible.includes(p.athleteId)}>{p.number||'—'} · {p.athleteName}</option>)}</select></label>
    <label>Ação<select aria-label="Ação do lance por voz" value={draft.action} disabled={confirming||attempted} onChange={e=>setDraft({...draft,action:e.target.value as PlayerAction|''})}><option value="">Selecione a ação</option>{PLAYER_ACTIONS.map(a=><option value={a.kind} key={a.kind}>{a.label}</option>)}</select></label>
   </div>
   {!allowed&&draft.action&&draft.athleteId&&<p className="live-voice-warn">O atleta ou contexto do jogo mudou; não é possível registrar este rascunho. Descarte e confira o painel.</p>}
   <div className="live-voice-review-actions" ref={reviewActions}><button className="primary-button" disabled={!allowed||confirming} type="button" onClick={()=>void confirm()}><Check size={18}/> {confirming?'Salvando…':'Confirmar lance'}</button><button className="secondary-button" disabled={confirming} onClick={cancel} type="button">Descartar rascunho</button></div>
  </div>}
  {stage!=='preparing'&&stage!=='permission'&&stage!=='recording'&&stage!=='working'&&status&&<p role="status" className="live-voice-message">{status}</p>}
  {error&&<p className="live-voice-error" role="alert">{error}</p>}{saved&&<p className="live-voice-saved" role="status"><Check size={15}/>{saved}</p>}
 </section>
}
