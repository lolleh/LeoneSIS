/**
 * Shared HTTP helpers: async wrapper, typed errors, validation, auditing.
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { PoolClient } from 'pg';

/** Error with HTTP status attached. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Wrap async route handlers so rejections reach the error middleware. */
export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const bad = (msg: string): HttpError => new HttpError(400, msg);
export const notFound = (msg = 'Not found'): HttpError => new HttpError(404, msg);
export const forbidden = (msg = 'Forbidden'): HttpError => new HttpError(403, msg);
export const unauthorized = (msg = 'Authentication required'): HttpError => new HttpError(401, msg);

/** Parse body with a zod schema, throwing a 400 on failure. */
export function parseBody<T>(schema: { parse: (v: unknown) => T } | { safeParse: (v: unknown) => any }, body: unknown): T {
  if ('parse' in schema && typeof (schema as any).parse === 'function' && !(schema as any).safeParse) {
    return (schema as any).parse(body);
  }
  const r = (schema as any).safeParse(body);
  if (!r.success) {
    const issues = r.error?.issues?.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ') ?? 'invalid body';
    throw bad(issues);
  }
  return r.data as T;
}

export function parseIntParam(raw: unknown, name = 'limit', def: number, max = 500): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return def;
  return Math.min(Math.floor(n), max);
}

/** Write an audit record to the school database audit log. */
export async function audit(
  q: (sql: string, params?: unknown[]) => Promise<any>,
  userId: string | null,
  action: string,
  entity: string | null,
  entityId: string | null,
  details: unknown,
  ip?: string,
): Promise<void> {
  await q(
    `INSERT INTO audit_logs (user_id, action, entity, entity_id, details, ip)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [userId, action, entity, entityId, details ? JSON.stringify(details) : null, ip ?? null],
  );
}

/** Audit on a raw transaction client (PoolClient has .query). */
export async function auditClient(
  client: PoolClient,
  userId: string | null,
  action: string,
  entity: string | null,
  entityId: string | null,
  details: unknown,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (user_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)`,
    [userId, action, entity, entityId, details ? JSON.stringify(details) : null],
  );
}

/** Simple positive-int parser for date-ish strings; returns 'YYYY-MM-DD'. */
export function asDate(v: unknown): string | null {
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw bad(`Invalid date: ${v}`);
  return d.toISOString().slice(0, 10);
}
