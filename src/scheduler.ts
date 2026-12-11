import { setTimeout as sleep } from 'node:timers/promises';
import { getContainer } from './container.js';
import { log } from './logging.js';
const c=await getContainer();
function due(r:any):boolean{const interval=Number(r.schedule_metadata?.interval_minutes||0);if(!r.enabled||!Number.isFinite(interval)||interval<1)return false;if(!r.last_run)return true;return Date.now()-new Date(r.last_run).getTime()>=interval*60_000;}
log('info','routine scheduler started');
while(true){try{for(const r of await c.routines.list()){if(due(r)){try{const result=await c.routines.run(r.id);for(const accountId of r.account_ids||[])await c.audit.write({toolAction:'routine_run_scheduled',accountId,success:true,callerClient:'scheduler',metadata:{routine_id:r.id}});log('info','routine executed',{routine_id:r.id,name:r.name,total_results:(result as any)?.result?.total_results});}catch(e:any){for(const accountId of r.account_ids||[])try{await c.audit.write({toolAction:'routine_run_scheduled',accountId,success:false,callerClient:'scheduler',metadata:{routine_id:r.id},errorCode:e?.code||'INTERNAL_ERROR'});}catch{}log('error','routine failed',{routine_id:r.id,error:e?.code||e?.message||'unknown'});}}}}catch(e:any){log('error','scheduler cycle failed',{error:e?.message||'unknown'});}await sleep(60_000);}
