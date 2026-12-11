import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import type { DatabaseAdapter, DbResult } from './adapter.js';

function translate(sql: string, params: unknown[]): { sql: string; params: unknown[] } {
  const order: number[] = [];
  const translated = sql.replace(/\$(\d+)/g, (_m, n) => { order.push(Number(n) - 1); return '?'; });
  return { sql: translated, params: order.length ? order.map(i => params[i]) : params };
}
export class SqliteAdapter implements DatabaseAdapter {
  readonly dialect = 'sqlite' as const;
  private db: any;
  constructor(path: string) { mkdirSync(dirname(path), { recursive: true }); this.db = new DatabaseSync(path); this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;'); }
  async exec(sql: string): Promise<void> { this.db.exec(sql); }
  async run(sql: string, params: unknown[] = []): Promise<DbResult> { const q = translate(sql, params); const r = this.db.prepare(q.sql).run(...q.params as never[]); return { changes: Number(r.changes), lastInsertId: r.lastInsertRowid.toString() }; }
  async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> { const q = translate(sql, params); return this.db.prepare(q.sql).get(...q.params as never[]) as T | undefined; }
  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> { const q = translate(sql, params); return this.db.prepare(q.sql).all(...q.params as never[]) as T[]; }
  async close(): Promise<void> { this.db.close(); }
}
