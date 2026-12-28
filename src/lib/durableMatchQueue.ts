/** Per-user/per-match transactional outbox. No in-memory success or positional acknowledgement. */
import { classifyFailure, type QueueItem, type Sender, type FlushResult } from './matchQueue'

const DB = 'scouthouse-match-outbox-v2'
const STORE = 'outboxes'
const LEGACY = ['actionlog_match_queue_v1','actionlog_match_rejected_v1']
type Entry = { id: string; item: QueueItem }
export type DurableRejection = Entry & { reason: string; at: string }
type State<T> = { version: 1; revision: number; pending: Entry[]; receipts:Entry[]; rejected: DurableRejection[]; sealed: boolean; snapshot?: T }
const initial = <T>(): State<T> => ({version:1, revision:0,pending:[],receipts:[],rejected:[],sealed:false})
export class OutboxError extends Error {
  constructor(message: string) {super(message);this.name='OutboxError'}
}
let opening: Promise<IDBDatabase> | undefined
function db() {
  if (!opening) opening = new Promise<IDBDatabase>((resolve,reject)=>{
    if (!globalThis.indexedDB) return reject(new OutboxError('Armazenamento offline não disponível neste navegador.'))
    const req=indexedDB.open(DB,1)
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)}
    req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();opening=undefined};resolve(req.result)}
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>reject(new OutboxError('Feche outras abas do ScoutHouse e tente novamente.'))
  }).catch(e=>{opening=undefined;throw e})
  return opening
}
function validate<T>(value: unknown): State<T> {
  if(value===undefined) return initial()
  const s=value as State<T>
  const valid=(e:Entry)=>{
    if(!e||typeof e.id!=='string'||!e.item||typeof e.item!=='object')return false
    const op=e.item
    if(op.op==='event')return !!op.row&&typeof op.row.id==='string'
    if(op.op==='undo')return typeof op.id==='string'&&typeof op.deletedAt==='string'
    if(op.op==='match')return typeof op.id==='string'&&!!op.patch&&typeof op.patch==='object'
    if(op.op==='players')return Array.isArray(op.rows)&&op.rows.length>0&&op.rows.every(r=>typeof r.match_id==='string'&&typeof r.athlete_id==='string')
    return op.op==='players_delete'&&typeof op.matchId==='string'&&Array.isArray(op.athleteIds)&&op.athleteIds.every(id=>typeof id==='string')
  }
  if(!s||s.version!==1||!Number.isInteger(s.revision)||!Array.isArray(s.pending)||!Array.isArray(s.receipts)||!Array.isArray(s.rejected)||typeof s.sealed!=='boolean'||!s.pending.every(valid)||!s.receipts.every(valid)||!s.rejected.every(valid))
    throw new OutboxError('Fila local inválida. Os registros foram preservados; solicite recuperação antes de continuar.')
  const ids=[...s.pending,...s.receipts,...s.rejected].map(e=>e.id)
  if(new Set(ids).size!==ids.length)throw new OutboxError('Identificadores duplicados na fila local. Dados preservados para recuperação.')
  return s
}
function checkLegacy() {
  // No safe ownership can be inferred for old undo / structural operations.
  // Keep original bytes on disk; never silently migrate, overwrite or discard unknown operations.
  try {
    for(const k of LEGACY) {
      const raw=localStorage.getItem(k)
      if(raw!==null) {
        const list=JSON.parse(raw)
        if(!Array.isArray(list)||list.length) throw new Error('legacy')
      }
    }
  } catch {
    throw new OutboxError('Há uma fila antiga ou ilegível neste navegador. Preserve os registros e sincronize na versão anterior antes de migrar.')
  }
}

export function createDurableMatchQueue<T>(scope: string) {
  let state=initial<T>()
  let ready=false
  let fault=''
  let flushing: Promise<FlushResult>|null=null
  let notify: (()=>void)|undefined
  let channel:BroadcastChannel|null=null
  function accept(s:State<T>) {if(s.revision>=state.revision)state=s;ready=true;fault='';return state}
  function transact<R>(change?: (s:State<T>)=>R):Promise<{state:State<T>;result:R|undefined}> {
    return db().then(database=>new Promise((resolve,reject)=>{
      const tx=change?database.transaction(STORE,'readwrite',{durability:'strict'}):database.transaction(STORE,'readonly')
      const store=tx.objectStore(STORE),r=store.get(scope)
      let next:State<T>,result:R|undefined, failure:unknown
      r.onsuccess=()=>{
        try {
          next=validate<T>(r.result)
          if(change){result=change(next);next.revision++;store.put(next,scope)}
        }catch(e){failure=e;tx.abort()}
      }
      tx.oncomplete=()=>resolve({state:next!,result})
      tx.onerror=()=>reject(failure??tx.error??new OutboxError('Falha na gravação local.'))
      tx.onabort=()=>reject(failure??tx.error??new OutboxError('Registro local não confirmado.'))
    }))
  }
  async function refresh() {
    try {checkLegacy();return accept((await transact()).state)}
    catch(e){fault=e instanceof Error?e.message:'Armazenamento offline indisponível.';throw new OutboxError(fault)}
  }
  async function mutate<R>(fn:(s:State<T>)=>R) {
    try {
      checkLegacy()
      const result=await transact(fn)
      accept(result.state)
      channel?.postMessage('changed')
      notify?.()
      return result.result as R
    } catch(e) {fault=e instanceof Error?e.message:'Registro local não confirmado.';throw new OutboxError(fault)}
  }
  async function enqueue(items:QueueItem[]) {
    if(!items.length)return
    const entries=items.map(item=>({id:crypto.randomUUID(),item}))
    await mutate(s=>{
      if(s.sealed)throw new OutboxError('Observador confirmou a sincronização. Retome o registro antes de lançar novos eventos.')
      s.pending.push(...entries)
    })
  }
  async function flush(send:Sender):Promise<FlushResult>{
    if(flushing)return flushing
    flushing=(async()=>{
      const outcome:FlushResult={sent:0,rejected:0,failed:''}
      // Web Locks coordinates tabs in this origin. Unsupported clients fail closed, not unsafe.
      if(!navigator.locks){outcome.failed='Navegador sem suporte a envio seguro entre abas.';fault=outcome.failed;return outcome}
      try {
        await navigator.locks.request('scout-outbox:'+scope,{ifAvailable:true},async lock=>{
          if(!lock){await refresh();return}
          let single=false
          for(;;){
            const {pending}=await refresh()
            if(!pending.length)break
            let count=1
            if(pending[0].item.op==='event'&&!single)
              while(count<pending.length&&count<100&&pending[count].item.op==='event')count++
            const batch=pending.slice(0,count)
            let failure
            try{failure=await send(batch.map(e=>e.item))}
            catch(e){failure={status:0,message:e instanceof Error?e.message:String(e)}}
            if(failure&&classifyFailure(failure)==='transient'){outcome.failed=failure.message;break}
            if(failure&&count>1){single=true;continue}
            const ids=new Set(batch.map(e=>e.id))
            const reason=failure?.message
            await mutate(s=>{
              const exact=s.pending.filter(e=>ids.has(e.id))
              if(reason)for(const e of exact)s.rejected.push({...e,reason,at:new Date().toISOString()})
              else s.receipts.push(...exact)
              s.pending=s.pending.filter(e=>!ids.has(e.id))
            })
            if(reason){outcome.rejected+=count;outcome.failed=reason}else outcome.sent+=count
          }
        })
      }catch(e){outcome.failed=e instanceof Error?e.message:String(e)}
      return outcome
    })().finally(()=>{flushing=null})
    return flushing
  }
  async function retry(id:string) {await mutate(s=>{
    if(s.sealed)throw new OutboxError('Retome o registro antes de reenviar.')
    const e=s.rejected.find(r=>r.id===id)
    if(e){s.pending.push({id:e.id,item:e.item});s.rejected=s.rejected.filter(r=>r.id!==id)}
  })}
  async function discard(id:string){await mutate(s=>{s.rejected=s.rejected.filter(r=>r.id!==id)})}
  async function seal(){await mutate(s=>{
    if(s.pending.length||s.rejected.length)throw new OutboxError('Há lances pendentes ou recusados neste aparelho.')
    s.sealed=true
  })}
  async function unseal(){await mutate(s=>{s.sealed=false})}
  return {
    refresh,enqueue,flush,retry,discard,seal,unseal,
    saveSnapshot:(snapshot:T,observedReceiptIds:string[]=[])=>mutate(s=>{s.snapshot=snapshot;const ids=new Set(observedReceiptIds);s.receipts=s.receipts.filter(e=>!ids.has(e.id))}),
    current:()=>state,ready:()=>ready,fault:()=>fault,
    subscribe:(onChange:()=>void)=>{notify=onChange;channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('scouthouse-outbox-'+scope):null;if(channel)channel.onmessage=()=>{void refresh().then(()=>notify?.()).catch(()=>notify?.())};return()=>{channel?.close();channel=null;notify=undefined}}
  }
}
