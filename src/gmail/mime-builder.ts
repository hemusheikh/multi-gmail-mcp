import { randomBytes } from 'node:crypto';
import { base64UrlEncode, wrapBase64 } from './base64.js';
export interface OutgoingAttachment { filename:string; mime_type?:string; content_base64:string; content_id?:string; inline?:boolean; }
export interface MimeInput { from?:string; to:string[]; cc?:string[]; bcc?:string[]; subject:string; text_body?:string; html_body?:string; attachments?:OutgoingAttachment[]; in_reply_to?:string; references?:string[]; }
function encHeader(v:string):string{return /^[\x20-\x7E]*$/.test(v)?v:`=?UTF-8?B?${Buffer.from(v,'utf8').toString('base64')}?=`;}
function safeHeader(v:string):string{if(/[\r\n]/.test(v))throw new Error('Header injection rejected');return v.trim();}
function filenameParam(name:string):string{const clean=name.replace(/[\r\n"]/g,'_');return `filename*=UTF-8''${encodeURIComponent(clean)}`;}
function textPart(contentType:string,body:string):string{return [`Content-Type: ${contentType}; charset=UTF-8`,'Content-Transfer-Encoding: base64','',wrapBase64(Buffer.from(body,'utf8'))].join('\r\n');}
export function buildRawMime(input:MimeInput):string{
  const to=input.to.map(safeHeader); if(!to.length)throw new Error('At least one recipient is required'); const cc=(input.cc||[]).map(safeHeader),bcc=(input.bcc||[]).map(safeHeader);
  const h:string[]=[]; if(input.from)h.push(`From: ${safeHeader(input.from)}`);h.push(`To: ${to.join(', ')}`);if(cc.length)h.push(`Cc: ${cc.join(', ')}`);if(bcc.length)h.push(`Bcc: ${bcc.join(', ')}`);h.push(`Subject: ${encHeader(safeHeader(input.subject))}`,'MIME-Version: 1.0');if(input.in_reply_to)h.push(`In-Reply-To: ${safeHeader(input.in_reply_to)}`);if(input.references?.length)h.push(`References: ${input.references.map(safeHeader).join(' ')}`);
  const text=input.text_body||'';const html=input.html_body||'';const attachments=input.attachments||[];let body='';
  let content:string;
  if(text&&html){const alt=`alt_${randomBytes(12).toString('hex')}`; content=[`Content-Type: multipart/alternative; boundary="${alt}"`,'',`--${alt}`,textPart('text/plain',text),`--${alt}`,textPart('text/html',html),`--${alt}--`].join('\r\n');}
  else content=textPart(html?'text/html':'text/plain',html||text);
  if(attachments.length){const mixed=`mixed_${randomBytes(12).toString('hex')}`;const parts=[`Content-Type: multipart/mixed; boundary="${mixed}"`,'',`--${mixed}`,content];for(const a of attachments){const bytes=Buffer.from(a.content_base64,'base64');const mt=a.mime_type||'application/octet-stream';parts.push(`--${mixed}`,[`Content-Type: ${mt}; ${filenameParam(a.filename)}`,'Content-Transfer-Encoding: base64',`Content-Disposition: ${a.inline?'inline':'attachment'}; ${filenameParam(a.filename)}`,...(a.content_id?[`Content-ID: <${safeHeader(a.content_id)}>`]:[]),'',wrapBase64(bytes)].join('\r\n'));}parts.push(`--${mixed}--`);body=parts.join('\r\n');}
  else body=content;
  return base64UrlEncode(Buffer.from([...h,'',body].join('\r\n'),'utf8'));
}
