import { setTimeout as sleep } from 'node:timers/promises';
import { config } from '../config/index.js';
import { AppError, asAppError } from '../errors.js';
function statusOf(e:any):number|undefined { return e?.response?.status ?? e?.code; }
export async function withGoogleRetry<T>(fn:()=>Promise<T>, maxRetries=config.googleApiMaxRetries):Promise<T>{
  let last:unknown;
  for(let attempt=0;attempt<=maxRetries;attempt++){
    try{return await fn();}catch(e){ last=e; const status=statusOf(e); const retryable=status===429||status===408||(typeof status==='number'&&status>=500); if(!retryable||attempt===maxRetries) break; const base=Math.min(8000,250*2**attempt); await sleep(base+Math.floor(Math.random()*Math.max(1,base/2))); }
  }
  const mapped=asAppError(last); if(mapped.code==='GOOGLE_API_ERROR'&&statusOf(last)===429) throw new AppError('GOOGLE_RATE_LIMIT','Google API rate limit reached',true); throw mapped;
}
export async function mapLimit<T,R>(items:T[],limit:number,fn:(item:T,index:number)=>Promise<R>):Promise<R[]>{ if(items.length===0)return[]; const out=new Array<R>(items.length); let next=0; async function worker(){while(true){const i=next++;if(i>=items.length)return;out[i]=await fn(items[i]!,i);}} await Promise.all(Array.from({length:Math.min(limit,items.length)},()=>worker())); return out; }
