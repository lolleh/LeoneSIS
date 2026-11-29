/**
 * Central platform database access + migration runner.
 */
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, dbUrl } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

export const central = new Pool({
  connectionString: dbUrl(config.db.centralDb),
  max: 10,
});

/** Read ordered .sql migration files from a directory. */
function readMigrations(subdir: string): { name: string; sql: string }[] {
  const dir = path.join(MIGRATIONS_DIR, subdir);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ name: f, sql: readFileSync(path.join(dir, f), 'utf8') }));
}

/**
 * Apply all pending migrations inside a transaction on the given client,
 * recording versions in `_migrations`.
 */
export async function applyMigrations(client: PoolClient, subdir: string): Promise<string[]> {
  await client.query('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const { rows } = await client.query<{ name: string }>('SELECT name FROM _migrations');
  const applied = new Set(rows.map((r) => r.name));
  const files = readMigrations(subdir);
  const ran: string[] = [];
  for (const f of files) {
    if (applied.has(f.name)) continue;
    await client.query('BEGIN');
    try {
      await client.query(f.sql);
      await client.query('INSERT INTO _migrations (name) VALUES ($1)', [f.name]);
      await client.query('COMMIT');
      ran.push(f.name);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${f.name} failed: ${(err as Error).message}`);
    }
  }
  return ran;
}

/** Ensure the central database exists and is migrated. */
export async function initCentral(): Promise<void> {
  // The central DB itself is created by docker-compose POSTGRES_DB / init script.
  const client = await central.connect();
  try {
    const ran = await applyMigrations(client, 'central');
    if (ran.length) console.log(`[db] central migrations applied: ${ran.join(', ')}`);
  } finally {
    client.release();
  }
}

/** Convenience: parameterized query on central DB. */
export function cq<T extends QueryResultRow = any>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
  return central.query<T>(sql, params as any[]);
}
