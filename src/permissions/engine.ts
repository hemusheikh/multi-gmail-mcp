import { AppError } from '../errors.js';
import type { PermissionAction, PermissionMap, PermissionMode } from '../types/domain.js';
import { AccountRepository } from '../accounts/repository.js';

const ALL: PermissionAction[]=['read','search','attachment_read','mark','archive','trash','restore','permanent_delete','labels_read','labels_write','draft_read','draft_write','send','reply','forward','routine_read','routine_write','routine_run','audit_read'];
const modeDefaults:Record<PermissionMode,Record<PermissionAction,boolean>>={
  read_only:Object.fromEntries(ALL.map(x=>[x,['read','search','attachment_read','labels_read','draft_read','routine_read'].includes(x)])) as Record<PermissionAction,boolean>,
  assistant:Object.fromEntries(ALL.map(x=>[x,['read','search','attachment_read','labels_read','draft_read','draft_write','routine_read'].includes(x)])) as Record<PermissionAction,boolean>,
  supervised:Object.fromEntries(ALL.map(x=>[x,!['trash','restore','permanent_delete','routine_write','routine_run','audit_read'].includes(x)])) as Record<PermissionAction,boolean>,
  trusted:Object.fromEntries(ALL.map(x=>[x,x!=='permanent_delete'])) as Record<PermissionAction,boolean>
};
export function effectivePermissions(mode:PermissionMode,overrides:PermissionMap):Record<PermissionAction,boolean>{ return {...modeDefaults[mode],...overrides}; }
export class PermissionEngine {
  constructor(private repo:AccountRepository){}
  async assert(accountId:string,action:PermissionAction):Promise<void>{ const p=await this.repo.getPermissions(accountId); if(!p) throw new AppError('PERMISSION_DENIED','No permission policy is configured for this account.'); const eff=effectivePermissions(p.mode,p.permissions); if(!eff[action]) throw new AppError('PERMISSION_DENIED',`Operation '${action}' is not allowed for this account.`,false,{mode:p.mode}); }
}
