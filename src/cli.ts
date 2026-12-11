import http from 'node:http';
import { spawn } from 'node:child_process';
import { config } from './config/index.js';
import { getContainer } from './container.js';
import { AppError } from './errors.js';
import type { PermissionMode } from './types/domain.js';

let c!: Awaited<ReturnType<typeof getContainer>>;
const [cmd,...args]=process.argv.slice(2);
function sel(v:string){if(!v)throw new Error('Account selector required. Use alias or id:<uuid>.');return v.startsWith('id:')?{account_id:v.slice(3)}:{account_alias:v};}
function openBrowser(url:string){const [bin,argv]=process.platform==='darwin'?['open',[url]]:process.platform==='win32'?['cmd',['/c','start','',url]]:['xdg-open',[url]];spawn(bin,argv,{stdio:'ignore',detached:true}).unref();}
async function localOAuth(alias:string,reconnect=false){const redirect=new URL(config.googleRedirectUri);if(!['127.0.0.1','localhost'].includes(redirect.hostname))throw new Error('CLI OAuth requires GOOGLE_REDIRECT_URI to use localhost/127.0.0.1. Use the HTTP admin OAuth flow for remote redirects.');const pending=reconnect?await c.oauth.reconnect(sel(alias)):await c.oauth.begin(alias);const server=http.createServer(async(req:any,res:any)=>{try{const u=new URL(req.url||'/',config.googleRedirectUri);if(u.pathname!==redirect.pathname){res.writeHead(404);return res.end('Not found');}const result=await c.oauth.complete(u.searchParams.get('state')||'',u.searchParams.get('code')||'');const dup=result.alreadyConnected&&!reconnect;const note=dup?`<p style="color:#b00"><b>Already connected.</b> This mailbox was already linked as "${result.alias}"${result.requestedAlias&&result.requestedAlias!==result.alias?`, so the requested alias "${result.requestedAlias}" was NOT applied`:''}. No new account was added. Pick a different Gmail account, or use account:rename.</p>`:'';res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(`<h2>${dup?'Already connected':'Connected'}</h2><p>${result.alias} → ${result.email}</p>${note}<p>You can close this tab.</p>`);await c.audit.write({toolAction:reconnect?'account_reconnect':'account_connect',accountId:result.accountId,success:true,callerClient:'cli',metadata:{alreadyConnected:result.alreadyConnected,requestedAlias:result.requestedAlias,alias:result.alias}});process.stderr.write(dup?`Already connected: ${result.email} is already linked as "${result.alias}". Requested alias "${result.requestedAlias}" was not applied and no new account was added.\n`:`Connected: ${result.alias} → ${result.email}\n`);setTimeout(()=>server.close(()=>process.exit(0)),100);}catch(e:any){res.writeHead(400,{'content-type':'text/plain; charset=utf-8'});res.end(`Authorization failed: ${e.message}`);process.stderr.write(`Authorization failed: ${e.message}\n`);setTimeout(()=>server.close(()=>process.exit(1)),100);}});server.listen(Number(redirect.port||80),redirect.hostname,()=>{process.stderr.write(`Authorize this Gmail account in your browser.\n${pending.authorizationUrl}\n`);openBrowser(pending.authorizationUrl);});}

async function main():Promise<void>{
c=await getContainer();
if(cmd==='account:add')await localOAuth(args[0]||'',false);
else if(cmd==='account:reconnect')await localOAuth(args[0]||'',true);
else if(cmd==='account:list')console.log(JSON.stringify({accounts:await c.accounts.list()},null,2));
else if(cmd==='account:rename'){const account=await c.accounts.rename(sel(args[0]||''),args[1]||'');await c.audit.write({toolAction:'account_rename',accountId:account.id,success:true,callerClient:'cli',metadata:{alias:account.alias}});console.log(JSON.stringify({account},null,2));}
else if(cmd==='account:disable'){const account=await c.accounts.setEnabled(sel(args[0]||''),false);await c.audit.write({toolAction:'account_disable',accountId:account.id,success:true,callerClient:'cli'});console.log(JSON.stringify({account},null,2));}
else if(cmd==='account:enable'){const account=await c.accounts.setEnabled(sel(args[0]||''),true);await c.audit.write({toolAction:'account_enable',accountId:account.id,success:true,callerClient:'cli'});console.log(JSON.stringify({account},null,2));}
else if(cmd==='account:remove'){const removed=await c.accounts.remove(sel(args[0]||''));await c.audit.write({toolAction:'account_remove',accountId:removed.accountId,success:true,callerClient:'cli'});console.log(JSON.stringify(removed,null,2));}
else if(cmd==='account:permissions'){const mode=args[1] as PermissionMode;if(!['read_only','assistant','supervised','trusted'].includes(mode))throw new Error('Mode must be read_only|assistant|supervised|trusted');const overrides=args[2]?JSON.parse(args[2]):{};const target=sel(args[0]||'');const permission=await c.accounts.setPermissions(target,mode,overrides);const account=await c.accounts.resolveIncludingDisabled(target);await c.audit.write({toolAction:'account_permissions_update',accountId:account.id,success:true,callerClient:'cli',metadata:{mode,overrides}});console.log(JSON.stringify({permission},null,2));}
else if(cmd==='routine:run')console.log(JSON.stringify(await c.routines.run(args[0]||''),null,2));
else throw new Error('Commands: account:add [alias], account:list, account:rename <alias|id:uuid> <newAlias>, account:disable <account>, account:enable <account>, account:reconnect <account>, account:remove <account>, account:permissions <account> <mode> [jsonOverrides], routine:run <uuid>');
}

main().catch((e:unknown)=>{
  const message=e instanceof AppError?`${e.code}: ${e.message}`:e instanceof Error?e.message:String(e);
  process.stderr.write(`Error: ${message}\n`);
  process.exit(1);
});
