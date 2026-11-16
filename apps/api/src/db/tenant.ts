/**
 * Tenant database pool manager.
 *
 * One PostgreSQL database per school. Pools are created lazily and cached by
 * database name. On first use after boot, pending migrations are applied so
 * newly deployed schema versions propagate to every school database.
 */
import { Pool } from 'pg';
import { config } from '../config.js';
import { applyMigrations } from './central.js';

export type TenantQueryFn = <T = any>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number | null }>;

interface TenantEntry {
  pool: Pool;
  query: TenantQueryFn;
  migrated: boolean;
}

const tenants = new Map<string, TenantEntry>();

function buildEntry(dbName: string): TenantEntry {
  const pool = new Pool({
    connectionString: `postgres://${encodeURIComponent(config.db.user)}:${encodeURIComponent(config.db.password)}@${config.db.host}:${config.db.port}/${dbName}`,
    max: 8,
    application_name: `sis:${dbName}`,
  });
  const query: TenantQueryFn = (sql, params = []) => pool.query(sql, params as any[]) as unknown as Promise<{ rows: any[]; rowCount: number | null }>;
  return { pool, query, migrated: false };
}

/** Check + apply pending school migrations once per pool per process. */
async function ensureMigrated(entry: TenantEntry, dbName: string): Promise<void> {
  if (entry.migrated) return;
  const client = await entry.pool.connect();
  try {
    const ran = await applyMigrations(client, 'school');
    if (ran.length) console.log(`[db] ${dbName}: applied migrations ${ran.join(', ')}`);
  } finally {
    client.release();
    entry.migrated = true;
  }
}

/**
 * Get (or lazily create) the connection pool for a school database.
 * Only databases that were validated by the tenant middleware should reach
 * this function — the db name is derived from the central `schools` table,
 * never from untrusted input.
 */
export async function tenantPool(dbName: string): Promise<TenantEntry> {
  let entry = tenants.get(dbName);
  if (!entry) {
    entry = buildEntry(dbName);
    tenants.set(dbName, entry);
  }
  await ensureMigrated(entry, dbName);
  return entry;
}

/** Run a query on a school database. */
export async function tenantQuery(dbName: string, sql: string, params: unknown[] = []) {
  const entry = await tenantPool(dbName);
  return entry.query(sql, params);
}

/** Transaction helper: cb receives a client with BEGIN/COMMIT/ROLLBACK managed. */
export async function withTenantTx<T>(dbName: string, cb: (client: any) => Promise<T>): Promise<T> {
  const entry = await tenantPool(dbName);
  const client = await entry.pool.connect();
  try {
    await client.query('BEGIN');
    const out = await cb(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Close all tenant pools (for tests / graceful shutdown). */
export async function closeAllTenants(): Promise<void> {
  await Promise.all([...tenants.values()].map((t) => t.pool.end()));
  tenants.clear();
}
