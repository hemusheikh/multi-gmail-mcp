import { config } from '../config/index.js';
import type { DatabaseAdapter, DbResult } from './adapter.js';
export class PostgresAdapter implements DatabaseAdapter {
  readonly dialect = 'postgres' as const;
  private poolPromise: Promise<any>;
  constructor(url: string) { this.poolPromise = import('pg').then(({ default: pg }) => new pg.Pool({ connectionString: url, ssl: config.databaseSsl ? { rejectUnauthorized: false } : false })); }
  private async pool(): Promise<any> { return this.poolPromise; }
  async exec(sql: string): Promise<void> { await (await this.pool()).query(sql); }
  async run(sql: string, params: unknown[] = []): Promise<DbResult> { const r = await (await this.pool()).query(sql, params); return { changes: r.rowCount || 0 }; }
  async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> { const r = await (await this.pool()).query(sql, params); return r.rows[0] as T | undefined; }
  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> { const r = await (await this.pool()).query(sql, params); return r.rows as T[]; }
  async close(): Promise<void> { await (await this.pool()).end(); }
}
