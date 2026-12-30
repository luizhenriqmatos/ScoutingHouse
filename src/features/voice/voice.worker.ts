import {pipeline,env} from '@huggingface/transformers'
import type {Word} from './model'
env.allowLocalModels=false
env.allowRemoteModels=true
// Only the pinned public model is downloaded; waveform stays inside this worker.
if(env.backends.onnx.wasm){
 env.backends.onnx.wasm.numThreads=1
 env.backends.onnx.wasm.wasmPaths={
  mjs:new URL('../../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs',import.meta.url).href,
  wasm:new URL('../../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm',import.meta.url).href
 }
}
const ctx=self as unknown as {onmessage:(e:MessageEvent<{kind?:'prepare';samples?:Float32Array;live?:boolean}>)=>void;postMessage:(data:unknown)=>void}
function load(){
 ctx.postMessage({kind:'status',text:'Preparando modelo de voz (primeiro uso exige internet)…'})
 return pipeline('automatic-speech-recognition','onnx-community/whisper-small',{
  revision:'36050c46d777d46dc4b5f43f6d90574fc38f8732',device:'wasm',dtype:'q8',
  progress_callback:(p)=>{if(p.status==='progress')ctx.postMessage({kind:'status',text:'Baixando modelo: '+Math.round(p.progress)+'% do arquivo atual'})}
 })
}
let model:ReturnType<typeof load>|null=null
let busy=false
ctx.onmessage=async ({data})=>{
 if(busy)return
 busy=true
 try{
  const asr=await (model??=load())
  if(data.kind==='prepare'){ctx.postMessage({kind:'ready'});return}
  if(!data.samples)return
  ctx.postMessage({kind:'status',text:'Transcrevendo gravação neste dispositivo…'})
  const output=await asr(data.samples,{language:'portuguese',task:'transcribe',return_timestamps:true,chunk_length_s:25,stride_length_s:4})
  const o=Array.isArray(output)?output[0]:output
  const words:Word[]=(o?.chunks??[]).filter(c=>typeof c.timestamp[0]==='number').map(c=>({start:c.timestamp[0]!,end:typeof c.timestamp[1]==='number'?c.timestamp[1]:data.samples!.length/16000,text:c.text}))
  ctx.postMessage({kind:'done',words,text:o?.text??''})
  if(!data.live){await asr.dispose();model=null}
 }catch(e){model=null;ctx.postMessage({kind:'error',text:e instanceof Error?e.message:String(e)})}
 finally{busy=false}
}
