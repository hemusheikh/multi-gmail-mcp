import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PermissionMode } from '../types/domain.js';

// A relative DATABASE_URL must resolve against the installation, never against the
// current working directory: an MCP client spawns the server from its own cwd (often "/"),
// where "./data/gmail-mcp.db" became "/data/gmail-mcp.db" and startup failed with EACCES/ENOENT.
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const resolveFromPackage = (p: string) => isAbsolute(p) ? p : resolve(packageRoot, p);

const env = process.env;
const bool = (name: string, fallback = false) => env[name] == null || env[name] === '' ? fallback : /^(1|true|yes|on)$/i.test(env[name]!);
const int = (name: string, fallback: number, min: number, max: number) => {
  const n = Number(env[name]); return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const modes = new Set<PermissionMode>(['read_only', 'assistant', 'supervised', 'trusted']);
const defaultMode = modes.has(env.DEFAULT_PERMISSION_MODE as PermissionMode) ? env.DEFAULT_PERMISSION_MODE as PermissionMode : 'assistant';
const databaseUrl = env.DATABASE_URL || 'sqlite:./data/gmail-mcp.db';

export const GMAIL_MODIFY_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
export const GMAIL_FULL_SCOPE = 'https://mail.google.com/';

export const config = {
  googleClientId: env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: env.GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri: env.GOOGLE_REDIRECT_URI || 'http://127.0.0.1:53682/oauth2/callback',
  tokenEncryptionKey: env.TOKEN_ENCRYPTION_KEY || '',
  databaseUrl,
  databaseSsl: bool('DATABASE_SSL', false),
  maxAccounts: int('MAX_ACCOUNTS', 10, 1, 100),
  defaultPermissionMode: defaultMode,
  permanentDeleteEnabled: bool('PERMANENT_DELETE_ENABLED', false),
  gmailOauthScopeMode: env.GMAIL_OAUTH_SCOPE_MODE === 'full' ? 'full' as const : 'modify' as const,
  httpApiEnabled: bool('HTTP_API_ENABLED', false),
  httpApiAuthSecret: env.HTTP_API_AUTH_SECRET || '',
  adminApiAuthSecret: env.ADMIN_API_AUTH_SECRET || env.HTTP_API_AUTH_SECRET || '',
  host: env.HOST || '127.0.0.1',
  port: int('PORT', 8787, 1, 65535),
  publicBaseUrl: (env.PUBLIC_BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, ''),
  maxBodyChars: int('MAX_BODY_CHARS', 120000, 1000, 2_000_000),
  maxAttachmentBytes: int('MAX_ATTACHMENT_BYTES', 26_214_400, 1024, 50_000_000),
  maxHttpBodyBytes: int('MAX_HTTP_BODY_BYTES', 1_048_576, 1024, 20_000_000),
  gmailApiTimeoutMs: int('GMAIL_API_TIMEOUT_MS', 20_000, 1000, 120_000),
  googleApiMaxRetries: int('GOOGLE_API_MAX_RETRIES', 4, 0, 8),
  debug: bool('DEBUG', false),
  packageRoot,
  sqlitePath: databaseUrl.startsWith('sqlite:') ? resolveFromPackage(databaseUrl.slice('sqlite:'.length) || './data/gmail-mcp.db') : ''
};

export function validateCryptoConfig(): void {
  const key = Buffer.from(config.tokenEncryptionKey, 'base64');
  if (key.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY must be exactly 32 random bytes encoded as base64. Run: npm run key:generate');
}

export function validateGoogleConfig(): void {
  const missing = [!config.googleClientId && 'GOOGLE_CLIENT_ID', !config.googleClientSecret && 'GOOGLE_CLIENT_SECRET'].filter(Boolean);
  if (missing.length) throw new Error(`Missing Google OAuth configuration: ${missing.join(', ')}`);
}

export function validateHttpConfig(): void {
  if (config.httpApiEnabled && config.httpApiAuthSecret.length < 24) throw new Error('HTTP_API_AUTH_SECRET must be at least 24 characters when HTTP_API_ENABLED=true');
  if (config.httpApiEnabled && config.adminApiAuthSecret.length < 24) throw new Error('ADMIN_API_AUTH_SECRET must be at least 24 characters when HTTP_API_ENABLED=true');
  if (config.httpApiEnabled && config.adminApiAuthSecret === config.httpApiAuthSecret) throw new Error('ADMIN_API_AUTH_SECRET must be different from HTTP_API_AUTH_SECRET.');
}
