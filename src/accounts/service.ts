import { randomUUID } from 'node:crypto';
import { AppError } from '../errors.js';
import { config } from '../config/index.js';
import type { AccountRecord, AccountSelector, MultiAccountSelector, PermissionMap, PermissionMode } from '../types/domain.js';
import { AccountRepository } from './repository.js';

const ALIAS_RE = /^[a-z0-9][a-z0-9._-]{0,62}$/i;
export class AccountService {
  constructor(public readonly repo: AccountRepository) {}
  async list(): Promise<AccountRecord[]> { return this.repo.list(); }
  async resolve(sel: AccountSelector): Promise<AccountRecord> {
    const hasId=Boolean(sel.account_id), hasAlias=Boolean(sel.account_alias);
    if (hasId === hasAlias) throw new AppError('VALIDATION_ERROR','Exactly one of account_id or account_alias is required.');
    const a = hasId ? await this.repo.getById(sel.account_id!) : await this.repo.getByAlias(sel.account_alias!);
    if (!a) throw new AppError('ACCOUNT_NOT_FOUND','Gmail account not found.');
    if (a.status === 'disabled') throw new AppError('ACCOUNT_DISABLED',`Account ${a.alias} is disabled.`);
    if (a.status === 'reconnect_required') throw new AppError('AUTH_REQUIRED',`Account ${a.alias} must be reconnected.`);
    return a;
  }
  async resolveMany(sel: MultiAccountSelector): Promise<AccountRecord[]> {
    const modes = Number(Boolean(sel.all_accounts)) + Number(Boolean(sel.account_ids?.length)) + Number(Boolean(sel.account_aliases?.length));
    if (modes !== 1) throw new AppError('VALIDATION_ERROR','Choose exactly one: account_ids[], account_aliases[], or all_accounts=true.');
    const list = sel.all_accounts ? await this.list() : sel.account_ids ? await Promise.all(sel.account_ids.map(id=>this.resolve({account_id:id}))) : await Promise.all(sel.account_aliases!.map(alias=>this.resolve({account_alias:alias})));
    const unique = [...new Map(list.map(a=>[a.id,a])).values()]; return unique;
  }

  async selectManyRaw(sel: MultiAccountSelector): Promise<{accounts: AccountRecord[]; failures: Array<{account_id?: string; account_alias?: string; error: {code:string;message:string;retryable:boolean}}>}> {
    const modes = Number(Boolean(sel.all_accounts)) + Number(Boolean(sel.account_ids?.length)) + Number(Boolean(sel.account_aliases?.length));
    if (modes !== 1) throw new AppError('VALIDATION_ERROR','Choose exactly one: account_ids[], account_aliases[], or all_accounts=true.');
    if (sel.all_accounts) return { accounts: await this.list(), failures: [] };
    const accounts: AccountRecord[] = []; const failures: Array<{account_id?:string;account_alias?:string;error:{code:string;message:string;retryable:boolean}}> = [];
    if (sel.account_ids) for (const id of sel.account_ids) { const a=await this.repo.getById(id); if(a) accounts.push(a); else failures.push({account_id:id,error:{code:'ACCOUNT_NOT_FOUND',message:'Gmail account not found.',retryable:false}}); }
    if (sel.account_aliases) for (const alias of sel.account_aliases) { const a=await this.repo.getByAlias(alias); if(a) accounts.push(a); else failures.push({account_alias:alias,error:{code:'ACCOUNT_NOT_FOUND',message:'Gmail account not found.',retryable:false}}); }
    return { accounts:[...new Map(accounts.map(a=>[a.id,a])).values()], failures };
  }

  async createRecord(input:{email:string;alias:string;displayName:string;scopes:string[];refreshTokenEnc:string;existingId?:string}): Promise<AccountRecord> {
    const count=await this.repo.count(); const existing=await this.repo.getByEmail(input.email);
    if (!existing && count >= config.maxAccounts) throw new AppError('ACCOUNT_LIMIT_REACHED',`MAX_ACCOUNTS limit (${config.maxAccounts}) reached.`);
    // An already-connected mailbox keeps its alias. Re-authorising with a different alias
    // used to silently rename the existing account, so the previous alias disappeared and
    // the operator believed a new account had been added. Renaming is account:rename only.
    const alias = (existing?.alias || input.alias || input.email.split('@')[0] || 'account').toLowerCase();
    if (!ALIAS_RE.test(alias)) throw new AppError('VALIDATION_ERROR','Alias must be 1-63 characters: letters, digits, dot, underscore or hyphen.');
    const aliasOwner=await this.repo.getByAlias(alias); if(aliasOwner && aliasOwner.id!==existing?.id) throw new AppError('VALIDATION_ERROR',`Alias already exists: ${alias}`);
    const n=new Date().toISOString(); const record:AccountRecord={id:existing?.id||input.existingId||randomUUID(),email:input.email,alias,displayName:input.displayName,status:'active',scopes:input.scopes,createdAt:existing?.createdAt||n,updatedAt:n,lastSuccessfulApiCall:existing?.lastSuccessfulApiCall||null};
    await this.repo.upsert(record,input.refreshTokenEnc,config.defaultPermissionMode); return record;
  }
  async rename(sel:AccountSelector, alias:string):Promise<AccountRecord>{ if(!ALIAS_RE.test(alias)) throw new AppError('VALIDATION_ERROR','Invalid alias.'); const a=await this.resolve(sel); const other=await this.repo.getByAlias(alias); if(other&&other.id!==a.id) throw new AppError('VALIDATION_ERROR','Alias already in use.'); await this.repo.setAlias(a.id,alias.toLowerCase()); return (await this.repo.getById(a.id))!; }
  async setEnabled(sel:AccountSelector,enabled:boolean):Promise<AccountRecord>{ const a=await this.resolveIncludingDisabled(sel); await this.repo.setStatus(a.id,enabled?'active':'disabled'); return (await this.repo.getById(a.id))!; }
  async resolveIncludingDisabled(sel:AccountSelector):Promise<AccountRecord>{ const a=sel.account_id?await this.repo.getById(sel.account_id):sel.account_alias?await this.repo.getByAlias(sel.account_alias):undefined; if(!a) throw new AppError('ACCOUNT_NOT_FOUND','Gmail account not found.'); return a; }
  async remove(sel:AccountSelector):Promise<{removed:true;accountId:string;email:string}>{ const a=await this.resolveIncludingDisabled(sel); await this.repo.remove(a.id); return {removed:true,accountId:a.id,email:a.email}; }
  async getPermissions(sel:AccountSelector){ const a=await this.resolveIncludingDisabled(sel); return this.repo.getPermissions(a.id); }
  async setPermissions(sel:AccountSelector,mode:PermissionMode,permissions:PermissionMap){ const modes:PermissionMode[]=['read_only','assistant','supervised','trusted']; if(!modes.includes(mode)) throw new AppError('VALIDATION_ERROR','Invalid permission mode.'); const allowed=new Set(['read','search','attachment_read','mark','archive','trash','restore','permanent_delete','labels_read','labels_write','draft_read','draft_write','send','reply','forward','routine_read','routine_write','routine_run','audit_read']); for(const [k,v] of Object.entries(permissions)){if(!allowed.has(k)||typeof v!=='boolean')throw new AppError('VALIDATION_ERROR',`Invalid permission override: ${k}`);} const a=await this.resolveIncludingDisabled(sel); await this.repo.setPermissions(a.id,mode,permissions); return this.repo.getPermissions(a.id); }
}
