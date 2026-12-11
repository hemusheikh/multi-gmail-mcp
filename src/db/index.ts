import { config } from '../config/index.js';
import type { DatabaseAdapter } from './adapter.js';
import { SqliteAdapter } from './sqlite.js';
import { PostgresAdapter } from './postgres.js';
import { migrate } from './migrations.js';
let singleton: DatabaseAdapter | undefined;
export async function getDatabase(): Promise<DatabaseAdapter> {
  if (!singleton) { singleton = config.databaseUrl.startsWith('postgresql://') || config.databaseUrl.startsWith('postgres://') ? new PostgresAdapter(config.databaseUrl) : new SqliteAdapter(config.sqlitePath); await migrate(singleton); }
  return singleton;
}
export async function closeDatabase(): Promise<void> { if (singleton) { await singleton.close(); singleton = undefined; } }
