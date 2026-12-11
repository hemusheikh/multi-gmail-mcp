import { createHash, randomBytes } from 'node:crypto';
import { google } from 'googleapis';
import { config, GMAIL_FULL_SCOPE, GMAIL_MODIFY_SCOPE, validateGoogleConfig } from '../config/index.js';
import { AppError, asAppError } from '../errors.js';
import type { TokenVault } from '../crypto/token-vault.js';
import { AccountService } from '../accounts/service.js';

const hashState = (state:string) => createHash('sha256').update(state).digest('hex');
export class OAuthService {
  constructor(private accounts:AccountService, private vault:TokenVault){}
  private client(redirectUri=config.googleRedirectUri):any { validateGoogleConfig(); return new google.auth.OAuth2(config.googleClientId,config.googleClientSecret,redirectUri); }
  requestedScopes():string[]{ return [config.gmailOauthScopeMode==='full'?GMAIL_FULL_SCOPE:GMAIL_MODIFY_SCOPE]; }
  async begin(alias='', allowExisting=false):Promise<{authorizationUrl:string;expiresAt:string}>{
    if(!allowExisting && await this.accounts.repo.count()>=config.maxAccounts) throw new AppError('ACCOUNT_LIMIT_REACHED',`MAX_ACCOUNTS limit (${config.maxAccounts}) reached.`);
    await this.accounts.repo.purgeExpiredOAuthStates();
    const client=this.client(); const state=randomBytes(32).toString('base64url'); const pkce=await client.generateCodeVerifierAsync();
    const createdAt=new Date().toISOString(); const expiresAt=new Date(Date.now()+10*60_000).toISOString();
    await this.accounts.repo.storeOAuthState({stateHash:hashState(state),alias,redirectUri:config.googleRedirectUri,codeVerifierEnc:this.vault.encrypt(pkce.codeVerifier),expiresAt,createdAt});
    const authorizationUrl=client.generateAuthUrl({access_type:'offline',prompt:'consent select_account',include_granted_scopes:true,scope:this.requestedScopes(),state,code_challenge:pkce.codeChallenge,code_challenge_method:'S256'});
    return {authorizationUrl,expiresAt};
  }
  async complete(state:string,code:string):Promise<{accountId:string;alias:string;email:string;scopes:string[];alreadyConnected:boolean;requestedAlias:string}>{
    if(!state||!code) throw new AppError('OAUTH_STATE_INVALID','Missing OAuth state or authorization code.');
    const pending=await this.accounts.repo.consumeOAuthState(hashState(state));
    if(!pending||new Date(pending.expires_at).getTime()<Date.now()) throw new AppError('OAUTH_STATE_INVALID','OAuth state is invalid, expired, or already used.');
    const client=this.client(pending.redirect_uri);
    try {
      const {tokens}=await client.getToken({code,codeVerifier:this.vault.decrypt(pending.code_verifier_enc)});
      if(!tokens.refresh_token) throw new AppError('AUTH_REQUIRED','Google did not return a refresh token. Revoke the app grant and reconnect with consent.');
      client.setCredentials(tokens);
      const gmail=google.gmail({version:'v1',auth:client}); const profile=await gmail.users.getProfile({userId:'me'});
      const email=String(profile.data.emailAddress||'').trim(); if(!email) throw new AppError('AUTH_REQUIRED','Could not read Gmail account email address.');
      const scopes=String(tokens.scope||this.requestedScopes().join(' ')).split(/\s+/).filter(Boolean);
      const displayName=email.split('@')[0]||email;
      const alreadyConnected=Boolean(await this.accounts.repo.getByEmail(email));
      const record=await this.accounts.createRecord({email,alias:pending.alias,displayName,scopes,refreshTokenEnc:this.vault.encrypt(tokens.refresh_token)});
      return {accountId:record.id,alias:record.alias,email:record.email,scopes:record.scopes,alreadyConnected,requestedAlias:pending.alias||record.alias};
    } catch(e){ throw asAppError(e); }
  }
  async reconnect(selector:{account_id?:string;account_alias?:string}):Promise<{authorizationUrl:string;expiresAt:string}>{ const a=await this.accounts.resolveIncludingDisabled(selector); return this.begin(a.alias,true); }
}
