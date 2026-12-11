import { getDatabase } from './db/index.js';
import { AccountRepository } from './accounts/repository.js';
import { AccountService } from './accounts/service.js';
import { LocalAesGcmTokenVault } from './crypto/token-vault.js';
import { OAuthService } from './auth/oauth-service.js';
import { PermissionEngine } from './permissions/engine.js';
import { GmailClientFactory } from './gmail/client-factory.js';
import { GmailService } from './gmail/service.js';
import { AuditService } from './audit/service.js';
import { RoutineService } from './routines/service.js';
let singleton:Awaited<ReturnType<typeof createContainer>>|undefined;
export async function createContainer(){const db=await getDatabase();const repo=new AccountRepository(db);const accounts=new AccountService(repo);const vault=new LocalAesGcmTokenVault();const oauth=new OAuthService(accounts,vault);const permissions=new PermissionEngine(repo);const clients=new GmailClientFactory(accounts,vault);const gmail=new GmailService(accounts,permissions,clients);const audit=new AuditService(db);const routines=new RoutineService(db,accounts,permissions,gmail);return{db,repo,accounts,vault,oauth,permissions,clients,gmail,audit,routines};}
export async function getContainer(){return singleton??=await createContainer();}
