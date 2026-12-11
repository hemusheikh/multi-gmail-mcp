import { McpServer } from '@modelcontextprotocol/server';
import { buildToolRegistry, executeTool } from './tool-registry.js';
export async function buildMcpServer(callerClient='mcp'):Promise<any>{
  const server=new McpServer({name:'multi-gmail-mcp',version:'2.0.0'}); const registry=await buildToolRegistry();
  for(const def of registry.values())server.registerTool(def.name,{description:def.description,inputSchema:def.schema,annotations:{readOnlyHint:Boolean(def.readOnly),destructiveHint:Boolean(def.destructive),openWorldHint:true}},async(args:any)=>{const result=await executeTool(def.name,args,callerClient);const payload=(result.ok?result.data:{error:result.error}) as Record<string,unknown>;const content=[{type:'text' as const,text:JSON.stringify(payload)}];return result.ok?{content,structuredContent:payload}:{content,isError:true};});
  return server;
}
