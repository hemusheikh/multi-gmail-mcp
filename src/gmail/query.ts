import { AppError } from '../errors.js';
export interface StructuredSearchFilters {
  from?:string; to?:string; recipient?:string; subject_contains?:string; text?:string; after?:string; before?:string;
  label?:string; is_unread?:boolean; is_starred?:boolean; has_attachment?:boolean; include_trash?:boolean; in?:'anywhere'|'trash'|'sent'|'inbox'|'drafts';
}
function quote(v:string):string { const clean=v.replace(/[\r\n]/g,' ').trim(); return /\s|[(){}]/.test(clean)?`"${clean.replace(/"/g,'\\"')}"`:clean; }
function dateValue(v:string):string { if(!/^\d{4}-\d{2}-\d{2}$/.test(v)&&!/^\d{4}\/\d{2}\/\d{2}$/.test(v)) throw new AppError('INVALID_QUERY',`Invalid Gmail search date: ${v}`); return v.replace(/-/g,'/'); }
export function buildGmailQuery(rawQuery='',f:StructuredSearchFilters={}):string {
  if(/[\r\n\0]/.test(rawQuery)) throw new AppError('INVALID_QUERY','Gmail query contains invalid control characters.');
  const parts:string[]=[]; if(rawQuery.trim())parts.push(rawQuery.trim());
  if(f.from)parts.push(`from:${quote(f.from)}`); if(f.to||f.recipient)parts.push(`to:${quote(f.to||f.recipient!)}`);
  if(f.subject_contains)parts.push(`subject:${quote(f.subject_contains)}`); if(f.text)parts.push(quote(f.text));
  if(f.after)parts.push(`after:${dateValue(f.after)}`); if(f.before)parts.push(`before:${dateValue(f.before)}`); if(f.label)parts.push(`label:${quote(f.label)}`);
  if(f.is_unread!==undefined)parts.push(f.is_unread?'is:unread':'is:read'); if(f.is_starred!==undefined)parts.push(f.is_starred?'is:starred':'-is:starred');
  if(f.has_attachment!==undefined)parts.push(f.has_attachment?'has:attachment':'-has:attachment'); if(f.in)parts.push(`in:${f.in}`); else if(f.include_trash)parts.push('in:anywhere');
  return parts.join(' ').trim();
}
