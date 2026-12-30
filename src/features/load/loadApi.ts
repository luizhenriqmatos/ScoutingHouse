import { supabase } from '../../lib/supabase'
import { createClient,type SupabaseClient } from '@supabase/supabase-js'
import { publicSupabaseConfig } from '../../lib/supabase'
import { fetchAll } from '../../lib/paging'
import type { LoadEntry,LoadSession,LoadStatus,PainReport,MonitoringReport } from './loadMetrics'
const need=()=>{if(!supabase)throw new Error('Conecte o clube para usar a carga.');return supabase}
const fail=(error: {message:string}|null)=>{if(error)throw new Error(error.message)}
export async function loadWeek(team:string,category:string,from:string,to:string) {
  const db=need()
  const sessions=await fetchAll<LoadSession>('sessões de carga',async(a,b)=>{
    const {data,error,count}=await db.from('training_load_sessions').select('id,event_id,event_date,event_title,event_type,md_tag,closed_at',{count:'exact'}).eq('team_id',team).eq('category',category).gte('event_date',from).lte('event_date',to).order('id').range(a,b)
    fail(error);return {rows:(data??[]) as LoadSession[],total:count}
  })
  const entries:LoadEntry[]=[]
  for(const s of sessions){
    entries.push(...await fetchAll<LoadEntry>('respostas de carga',async(a,b)=>{
      const {data,error,count}=await db.from('training_load_entries').select('id,session_id,athlete_id,athlete_name,status,pse,minutes,load_ua,responded_at,updated_at',{count:'exact'}).eq('session_id',s.id).order('id').range(a,b)
      fail(error);return {rows:(data??[]) as LoadEntry[],total:count}
    }))
  }
  return {sessions,entries}
}
export async function openLoad(team:string,event:string,athletes:string[]){const{data,error}=await need().rpc('open_training_load',{p_team:team,p_event:event,p_athletes:athletes});fail(error);return data as string}
export async function issueLink(entry:string,hours=48){const{data,error}=await need().rpc('issue_training_load_link',{p_entry:entry,p_hours:hours});fail(error);if(typeof data!=='string')throw new Error('Link não retornado.');return data}
export async function correctLoad(entry:string,status:LoadStatus,pse:number|null,minutes:number|null,reason:string){const{error}=await need().rpc('correct_training_load',{p_entry:entry,p_status:status,p_pse:pse,p_minutes:minutes,p_reason:reason});fail(error)}
export async function closeLoad(session:string){const{error}=await need().rpc('close_training_load',{p_session:session});fail(error)}
export type PublicForm={event_title:string;event_date:string;event_type:'Treino'|'Jogo';md_tag:string}
// Anonymous client isolated from coach session: no staff bearer or persisted auth on athlete links.
let publicClient:SupabaseClient|undefined
function guest(){if(!publicSupabaseConfig.url||!publicSupabaseConfig.key)throw new Error('Servidor de carga não configurado.');if(!publicClient)publicClient=createClient(publicSupabaseConfig.url,publicSupabaseConfig.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'scouthouse-load-public'}});return publicClient}
export async function fetchForm(token:string){if(!/^[a-f0-9]{64}$/.test(token))return null;const {data,error}=await guest().rpc('read_training_load_form_v2',{p_token:token});fail(error);return data as PublicForm|null}
export async function sendForm(token:string,pse:number,pain:PainReport){const{data,error}=await guest().rpc('submit_training_load_form_v2',{p_token:token,p_pse:pse,p_reported:pain.reported,p_regions:pain.regions,p_intensity:pain.intensity,p_notes:pain.notes.trim()});fail(error);return data===true}
export async function setLoadMinutes(entry:string,minutes:number){const{error}=await need().rpc('set_training_load_minutes',{p_entry:entry,p_minutes:minutes});fail(error)}
export async function readMonitoring(entry:string){const{data,error}=await need().rpc('read_training_load_monitoring',{p_entry:entry});fail(error);return data as MonitoringReport|null}
export async function loadAudit(session:string){
  const{data,error}=await need().from('training_load_audit').select('id,entry_id,action,reason,before_state,after_state,occurred_at').eq('session_id',session).order('occurred_at',{ascending:false}).limit(100);fail(error);return(data??[]) as Array<{id:number;entry_id:string|null;action:string;reason:string|null;before_state:unknown;after_state:unknown;occurred_at:string}>
}
