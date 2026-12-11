import type { DatabaseAdapter } from '../db/adapter.js';
import type { AccountRecord, AccountPermissionRecord, PermissionMode, PermissionMap, AccountStatus } from '../types/domain.js';

type AccountRow = { id:string; email:string; alias:string; display_name:string; status:AccountStatus; scopes_json:string; created_at:string; updated_at:string; last_successful_api_call:string|null };
const mapAccount = (r: AccountRow): AccountRecord => ({ id:r.id, email:r.email, alias:r.alias, displayName:r.display_name, status:r.status, scopes:JSON.parse(r.scopes_json), createdAt:r.created_at, updatedAt:r.updated_at, lastSuccessfulApiCall:r.last_successful_api_call });
export class AccountRepository {
  constructor(private db: DatabaseAdapter) {}
  async count(): Promise<number> { return Number((await this.db.get<{c:number|string}>('SELECT COUNT(*) c FROM accounts'))?.c || 0); }
  async list(): Promise<AccountRecord[]> { return (await this.db.all<AccountRow>('SELECT * FROM accounts ORDER BY alias')).map(mapAccount); }
  async getById(id:string): Promise<AccountRecord|undefined> { const r=await this.db.get<AccountRow>('SELECT * FROM accounts WHERE id=$1',[id]); return r&&mapAccount(r); }
  async getByAlias(alias:string): Promise<AccountRecord|undefined> { const r=await this.db.get<AccountRow>('SELECT * FROM accounts WHERE lower(alias)=lower($1)',[alias]); return r&&mapAccount(r); }
  async getByEmail(email:string): Promise<AccountRecord|undefined> { const r=await this.db.get<AccountRow>('SELECT * FROM accounts WHERE lower(email)=lower($1)',[email]); return r&&mapAccount(r); }
  async upsert(a: AccountRecord, refreshTokenEnc: string, mode: PermissionMode): Promise<void> {
    await this.db.run(`INSERT INTO accounts(id,email,alias,display_name,status,scopes_json,created_at,updated_at,last_successful_api_call)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT(id) DO UPDATE SET email=$2,alias=$3,display_name=$4,status=$5,scopes_json=$6,updated_at=$8`,[a.id,a.email,a.alias,a.displayName,a.status,JSON.stringify(a.scopes),a.createdAt,a.updatedAt,a.lastSuccessfulApiCall]);
    await this.db.run(`INSERT INTO oauth_credentials(account_id,refresh_token_enc,token_type,scope,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(account_id) DO UPDATE SET refresh_token_enc=$2,scope=$4,updated_at=$6`,[a.id,refreshTokenEnc,'Bearer',a.scopes.join(' '),a.createdAt,a.updatedAt]);
    await this.db.run(`INSERT INTO account_permissions(account_id,mode,permissions_json,updated_at) VALUES($1,$2,$3,$4)
      ON CONFLICT(account_id) DO NOTHING`,[a.id,mode,'{}',a.updatedAt]);
  }
  async getEncryptedRefreshToken(accountId:string): Promise<string|undefined> { return (await this.db.get<{refresh_token_enc:string}>('SELECT refresh_token_enc FROM oauth_credentials WHERE account_id=$1',[accountId]))?.refresh_token_enc; }
  async updateRefreshToken(accountId:string, enc:string): Promise<void> { await this.db.run('UPDATE oauth_credentials SET refresh_token_enc=$2, updated_at=$3 WHERE account_id=$1',[accountId,enc,new Date().toISOString()]); }
  async setAlias(id:string, alias:string): Promise<void> { await this.db.run('UPDATE accounts SET alias=$2, updated_at=$3 WHERE id=$1',[id,alias,new Date().toISOString()]); }
  async setStatus(id:string,status:AccountStatus): Promise<void> { await this.db.run('UPDATE accounts SET status=$2, updated_at=$3 WHERE id=$1',[id,status,new Date().toISOString()]); }
  async touchSuccess(id:string): Promise<void> { const n=new Date().toISOString(); await this.db.run('UPDATE accounts SET last_successful_api_call=$2,updated_at=$2 WHERE id=$1',[id,n]); }
  async remove(id:string): Promise<void> { await this.db.run('DELETE FROM accounts WHERE id=$1',[id]); }
  async getPermissions(accountId:string): Promise<AccountPermissionRecord|undefined> { const r=await this.db.get<{account_id:string;mode:PermissionMode;permissions_json:string;updated_at:string}>('SELECT * FROM account_permissions WHERE account_id=$1',[accountId]); return r ? {accountId:r.account_id,mode:r.mode,permissions:JSON.parse(r.permissions_json) as PermissionMap,updatedAt:r.updated_at}:undefined; }
  async setPermissions(accountId:string, mode:PermissionMode, permissions:PermissionMap): Promise<void> { const n=new Date().toISOString(); await this.db.run(`INSERT INTO account_permissions(account_id,mode,permissions_json,updated_at) VALUES($1,$2,$3,$4) ON CONFLICT(account_id) DO UPDATE SET mode=$2,permissions_json=$3,updated_at=$4`,[accountId,mode,JSON.stringify(permissions),n]); }
  async storeOAuthState(row:{stateHash:string;alias:string;redirectUri:string;codeVerifierEnc:string;expiresAt:string;createdAt:string}): Promise<void> { await this.db.run('INSERT INTO oauth_states(state_hash,alias,redirect_uri,code_verifier_enc,expires_at,created_at) VALUES($1,$2,$3,$4,$5,$6)',[row.stateHash,row.alias,row.redirectUri,row.codeVerifierEnc,row.expiresAt,row.createdAt]); }
  async consumeOAuthState(stateHash:string): Promise<{alias:string;redirect_uri:string;code_verifier_enc:string;expires_at:string}|undefined> { const r=await this.db.get<{alias:string;redirect_uri:string;code_verifier_enc:string;expires_at:string}>('SELECT alias,redirect_uri,code_verifier_enc,expires_at FROM oauth_states WHERE state_hash=$1',[stateHash]); if(r) await this.db.run('DELETE FROM oauth_states WHERE state_hash=$1',[stateHash]); return r; }
  async purgeExpiredOAuthStates(): Promise<void> { await this.db.run('DELETE FROM oauth_states WHERE expires_at < $1',[new Date().toISOString()]); }
}
