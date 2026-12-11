import type { DatabaseAdapter } from './adapter.js';
const common = [
`CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, alias TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL, scopes_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_successful_api_call TEXT
)`,
`CREATE TABLE IF NOT EXISTS oauth_credentials (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, refresh_token_enc TEXT NOT NULL,
  token_type TEXT, scope TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
)`,
`CREATE TABLE IF NOT EXISTS account_permissions (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, mode TEXT NOT NULL, permissions_json TEXT NOT NULL, updated_at TEXT NOT NULL
)`,
`CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY, alias TEXT NOT NULL, redirect_uri TEXT NOT NULL, code_verifier_enc TEXT NOT NULL,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL
)`,
`CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, enabled INTEGER NOT NULL,
  search_rules_json TEXT NOT NULL, priority_rules_json TEXT NOT NULL, allowed_actions_json TEXT NOT NULL,
  output_instructions TEXT NOT NULL, schedule_metadata_json TEXT NOT NULL, last_run TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
)`,
`CREATE TABLE IF NOT EXISTS routine_accounts (
  routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  PRIMARY KEY(routine_id, account_id)
)`,
`CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, tool_action TEXT NOT NULL, account_id TEXT,
  target_message_id TEXT, target_thread_id TEXT, success INTEGER NOT NULL, caller_client TEXT,
  reason_context TEXT, metadata_json TEXT NOT NULL, error_code TEXT
)`,
`CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp)`,
`CREATE INDEX IF NOT EXISTS idx_audit_account ON audit_logs(account_id, timestamp)`
];
export async function migrate(db: DatabaseAdapter): Promise<void> { for (const sql of common) await db.exec(sql); }
