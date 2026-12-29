import type {Draft,Word} from './model'
type Part={scope:string;id:string;seq:number;blob:Blob;name:string;mime:string;done?:boolean}
export type Recording={id:string;name:string;mime:string;blob:Blob;complete:boolean}
export type Review={scope:string;id:string;words:Word[];drafts:Draft[];text:string}
const dbName='round1-voice-preview-v1'
function open():Promise<IDBDatabase>{return new Promise((ok,no)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>{const db=r.result;const parts=db.createObjectStore('parts',{keyPath:['scope','id','seq']});parts.createIndex('scope','scope');db.createObjectStore('reviews',{keyPath:['scope','id']})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function tx<T>(store:string,mode:IDBTransactionMode,run:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{const db=await open();return new Promise((ok,no)=>{try{const t=db.transaction(store,mode),r=run(t.objectStore(store));let value:T;r.onsuccess=()=>{value=r.result};t.oncomplete=()=>{db.close();ok(value)};t.onabort=t.onerror=()=>{db.close();no(t.error??r.error??new Error('Armazenamento indisponível'))}}catch(e){db.close();no(e)}})}
export async function savePart(p:Part){await tx('parts','readwrite',s=>s.add(p))}
export async function recordings(scope:string):Promise<Recording[]>{
 const parts=await tx<Part[]>('parts','readonly',s=>s.index('scope').getAll(scope))
 const grouped=new Map<string,Part[]>();for(const p of parts){const group=grouped.get(p.id)??[];group.push(p);grouped.set(p.id,group)}
 return [...grouped].map(([id,group])=>{const m=group[0]!;return {id,name:m.name,mime:m.mime,blob:new Blob(group.filter(x=>x.seq>=0).sort((a,b)=>a.seq-b.seq).map(x=>x.blob),{type:m.mime}),complete:group.some(x=>x.done)}}).filter(x=>x.blob.size>0).reverse()
}
export async function deleteRecording(scope:string,id:string){await tx('parts','readwrite',s=>s.delete(IDBKeyRange.bound([scope,id,-1],[scope,id,Number.MAX_SAFE_INTEGER])));await tx('reviews','readwrite',s=>s.delete([scope,id]))}
export async function saveReview(review:Review){await tx('reviews','readwrite',s=>s.put(review))}
export function getReview(scope:string,id:string):Promise<Review|undefined>{return tx('reviews','readonly',s=>s.get([scope,id]))}
