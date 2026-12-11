import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { config, validateHttpConfig } from '../config/index.js';
import { getContainer } from '../container.js';
import { buildMcpServer } from '../mcp/server.js';
import { executeTool } from '../mcp/tool-registry.js';
import { publicError } from '../errors.js';
import type { PermissionMode } from '../types/domain.js';

function constantEq(a:string,b:string){const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb);}
function bearer(req:any){const h=String(req.headers.authorization||'');return h.startsWith('Bearer ')?h.slice(7):'';}
function authorized(req:any,secret:string){return Boolean(secret)&&constantEq(bearer(req),secret);}
function json(res:any,status:number,data:unknown){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data));}
function html(res:any,status:number,body:string){res.writeHead(status,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body);}
async function readJson(req:any):Promise<unknown>{return new Promise((resolve,reject)=>{let size=0;const chunks:Buffer[]=[];req.on('data',(c:Buffer)=>{size+=c.length;if(size>config.maxHttpBodyBytes){reject(new Error('request body too large'));req.destroy();return;}chunks.push(c);});req.on('end',()=>{try{resolve(chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):{});}catch(e){reject(e);}});req.on('error',reject);});}
function selector(value:string){return value.startsWith('id:')?{account_id:value.slice(3)}:{account_alias:value};}
function safeDisposition(name:string){return String(name||'attachment.bin').replace(/[\r\n"]/g,'_').slice(0,180);}

validateHttpConfig();
if(!config.httpApiEnabled)throw new Error('HTTP_API_ENABLED must be true to start the HTTP/MCP server.');
const container=await getContainer();
const mcpNode=toNodeHandler(createMcpHandler(()=>buildMcpServer('mcp-http')));
const publicUrl=new URL(config.publicBaseUrl);const expectedHost=publicUrl.host;const expectedOrigin=publicUrl.origin;

const server=http.createServer(async(req:any,res:any)=>{
  try{
    const host=String(req.headers.host||'');if(host&&host!==expectedHost&&!/^localhost(?::\d+)?$/.test(host)&&!/^127\.0\.0\.1(?::\d+)?$/.test(host))return json(res,400,{error:{code:'INVALID_QUERY',message:'Host header rejected'}});const origin=String(req.headers.origin||'');if(origin&&origin!==expectedOrigin&&!/^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin))return json(res,403,{error:{code:'PERMISSION_DENIED',message:'Origin rejected'}});
    const url=new URL(req.url||'/',config.publicBaseUrl);
    if(url.pathname==='/health'){const db=await container.db.get<{ok:number}>('SELECT 1 ok');return json(res,200,{ok:Boolean(db?.ok),service:'multi-gmail-mcp',database:true,mcp:true,oauthConfigured:Boolean(config.googleClientId&&config.googleClientSecret),httpAuthConfigured:Boolean(config.httpApiAuthSecret)});}
    if(url.pathname==='/oauth2/callback'){
      const err=url.searchParams.get('error');if(err)return html(res,400,`<h2>Google authorization failed</h2><p>${err.replace(/[<>]/g,'')}</p>`);
      const result=await container.oauth.complete(url.searchParams.get('state')||'',url.searchParams.get('code')||'');await container.audit.write({toolAction:'account_connect',accountId:result.accountId,success:true,callerClient:'oauth-http'});return html(res,200,`<h2>Connected</h2><p>${result.alias} → ${result.email}</p><p>You can close this tab.</p>`);
    }
    if(url.pathname==='/auth/start'){
      if(!authorized(req,config.adminApiAuthSecret))return json(res,401,{error:{code:'PERMISSION_DENIED',message:'Admin bearer token required.'}});const pending=await container.oauth.begin(url.searchParams.get('alias')||'');res.writeHead(302,{location:pending.authorizationUrl,'cache-control':'no-store'});return res.end();
    }
    if(url.pathname==='/admin/accounts'&&req.method==='GET'){
      if(!authorized(req,config.adminApiAuthSecret))return json(res,401,{error:{code:'PERMISSION_DENIED',message:'Admin bearer token required.'}});return json(res,200,{accounts:await container.accounts.list()});
    }
    const admin=url.pathname.match(/^\/admin\/accounts\/([^/]+)\/(rename|enable|disable|remove|permissions|reconnect)$/);
    if(admin){if(!authorized(req,config.adminApiAuthSecret))return json(res,401,{error:{code:'PERMISSION_DENIED',message:'Admin bearer token required.'}});const target=decodeURIComponent(admin[1]!);const action=admin[2]!;const sel=selector(target);const body=(req.method==='POST'||req.method==='PUT')?await readJson(req) as any:{};if(action==='rename'){const account=await container.accounts.rename(sel,String(body.alias||''));await container.audit.write({toolAction:'account_rename',accountId:account.id,success:true,callerClient:'http-admin',metadata:{alias:account.alias}});return json(res,200,{account});}if(action==='enable'){const account=await container.accounts.setEnabled(sel,true);await container.audit.write({toolAction:'account_enable',accountId:account.id,success:true,callerClient:'http-admin'});return json(res,200,{account});}if(action==='disable'){const account=await container.accounts.setEnabled(sel,false);await container.audit.write({toolAction:'account_disable',accountId:account.id,success:true,callerClient:'http-admin'});return json(res,200,{account});}if(action==='remove'){const removed=await container.accounts.remove(sel);await container.audit.write({toolAction:'account_remove',accountId:removed.accountId,success:true,callerClient:'http-admin'});return json(res,200,removed);}if(action==='permissions'){if(req.method==='GET')return json(res,200,{permission:await container.accounts.getPermissions(sel)});const permission=await container.accounts.setPermissions(sel,body.mode as PermissionMode,body.permissions||{});const account=await container.accounts.resolveIncludingDisabled(sel);await container.audit.write({toolAction:'account_permissions_update',accountId:account.id,success:true,callerClient:'http-admin',metadata:{mode:body.mode,overrides:body.permissions||{}}});return json(res,200,{permission});}if(action==='reconnect'){const account=await container.accounts.resolveIncludingDisabled(sel);const pending=await container.oauth.reconnect(sel);await container.audit.write({toolAction:'account_reconnect_start',accountId:account.id,success:true,callerClient:'http-admin'});return json(res,200,pending);}}
    if(url.pathname.startsWith('/api/tools/')&&req.method==='POST'){
      if(!authorized(req,config.httpApiAuthSecret))return json(res,401,{error:{code:'PERMISSION_DENIED',message:'HTTP API bearer token required.'}});const name=decodeURIComponent(url.pathname.slice('/api/tools/'.length));const result=await executeTool(name,await readJson(req),'http-json');return json(res,result.ok?200:400,result);
    }
    if(url.pathname==='/api/attachments/download'&&req.method==='GET'){
      if(!authorized(req,config.httpApiAuthSecret))return json(res,401,{error:{code:'PERMISSION_DENIED',message:'HTTP API bearer token required.'}});const sel=url.searchParams.get('account_id')?{account_id:url.searchParams.get('account_id')!}:{account_alias:url.searchParams.get('account_alias')||''};const called=await executeTool('email_get_attachment',{...sel,message_id:url.searchParams.get('message_id')||'',attachment_id:url.searchParams.get('attachment_id')||'',include_content_base64:true},'http-download');if(!called.ok)return json(res,400,called);const data:any=called.data;const bytes=Buffer.from(data.content_base64,'base64');res.writeHead(200,{'content-type':data.mimeType||'application/octet-stream','content-length':String(bytes.length),'content-disposition':`attachment; filename="${safeDisposition(data.filename)}"`,'cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(bytes);
    }
    if(url.pathname==='/mcp'){
      if(!authorized(req,config.httpApiAuthSecret))return json(res,401,{error:{code:'PERMISSION_DENIED',message:'MCP bearer token required.'}});return mcpNode(req,res);
    }
    return json(res,404,{error:{code:'INVALID_QUERY',message:'Not found'}});
  }catch(e){return json(res,500,{error:publicError(e)});}
});
server.requestTimeout=30_000;server.headersTimeout=15_000;server.keepAliveTimeout=5_000;
server.listen(config.port,config.host,()=>process.stderr.write(`multi-gmail-mcp HTTP listening on ${config.host}:${config.port}\n`));
