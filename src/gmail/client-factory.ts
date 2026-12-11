import { google } from 'googleapis';
import { config } from '../config/index.js';
import { AppError, asAppError } from '../errors.js';
import type { TokenVault } from '../crypto/token-vault.js';
import type { AccountRecord } from '../types/domain.js';
import { AccountService } from '../accounts/service.js';

export class GmailClientFactory {
  constructor(private accounts:AccountService,private vault:TokenVault){}
  async forAccount(account:AccountRecord):Promise<any>{
    const enc=await this.accounts.repo.getEncryptedRefreshToken(account.id); if(!enc)throw new AppError('AUTH_REQUIRED','OAuth credential is missing.');
    const client=new google.auth.OAuth2(config.googleClientId,config.googleClientSecret,config.googleRedirectUri); client.setCredentials({refresh_token:this.vault.decrypt(enc)});
    client.on('tokens',(tokens:any)=>{if(tokens.refresh_token)this.accounts.repo.updateRefreshToken(account.id,this.vault.encrypt(tokens.refresh_token)).catch(()=>{});});
    return google.gmail({version:'v1',auth:client});
  }
  async markFailure(account:AccountRecord,e:unknown):Promise<never>{ const err=asAppError(e); if(err.code==='TOKEN_REVOKED'||err.code==='AUTH_REQUIRED')await this.accounts.repo.setStatus(account.id,'reconnect_required'); throw err; }
}
