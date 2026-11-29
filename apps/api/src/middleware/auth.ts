/**
 * Authentication middleware.
 *
 * Security model:
 *  - Access tokens are school-scoped JWTs; the school code is bound at login.
 *  - On every request the school row is re-loaded from the central DB so a
 *    suspended/inactive school is cut off immediately, and the tenant database
 *    name comes from the central registry — NEVER from client input.
 *  - The user's existence/role/status is re-checked against the school DB so
 *    deactivation takes effect instantly.
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { cq } from '../db/central.js';
import { tenantQuery } from '../db/tenant.js';
import { unauthorized, forbidden } from '../utils/http.js';

export interface JwtPayload {
  sub: string;       // user id in school db
  role: 'admin' | 'teacher' | 'student' | 'parent';
  school: string;    // school code
  name: string;
}

export interface AuthedRequest extends Request {
  auth: {
    userId: string;
    role: JwtPayload['role'];
    schoolCode: string;
    dbName: string;
    schoolId: string;
    user: {
      id: string; full_name: string; fullName: string; role: string; username: string; email: string | null; photo?: string | null;
    };
    school: {
      code: string; name: string; logo_path: string | null; primary_color: string; secondary_color: string;
      status: string; education_level: string;
    };
    q: <T = any>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number | null }>;
  };
}

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, config.auth.accessSecret, { expiresIn: config.auth.accessTtl, issuer: 'sis' } as jwt.SignOptions);
}

export function signRefreshToken(payload: JwtPayload & { jti: string }): string {
  return jwt.sign(payload, config.auth.refreshSecret, { expiresIn: `${config.auth.refreshTtlDays}d`, issuer: 'sis' });
}

export function verifyToken<T = any>(token: string, secret: string): T {
  return jwt.verify(token, secret, { issuer: 'sis' }) as T;
}

/** Require a valid access token bound to an active school + active user. */
export const authenticate: RequestHandler = async (req, res, next) => {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw unauthorized();

    let payload: JwtPayload;
    try {
      payload = verifyToken<JwtPayload>(token, config.auth.accessSecret);
    } catch {
      throw unauthorized('Invalid or expired session');
    }

    // Resolve school from central registry (tenant isolation anchor).
    if (payload.school === '__platform__') {
      // Platform administrators: authenticated against the central DB only
      const { rows: platformRows } = await cq(`SELECT id, username, email, full_name, role, status FROM platform_users WHERE id = $1`, [payload.sub]);
      const puser = platformRows[0];
      if (!puser || puser.status !== 'active') throw unauthorized('Account unavailable');
      (req as AuthedRequest).auth = {
        userId: puser.id,
        role: 'admin',
        schoolCode: '__platform__',
        dbName: '',
        schoolId: '',
        user: { id: puser.id, full_name: puser.full_name, fullName: puser.full_name, role: puser.role, username: puser.username, email: puser.email },
        school: { code: '__platform__', name: 'Platform Administration', logo_path: null, primary_color: '#0f172a', secondary_color: '#0ea5e9', status: 'active', education_level: 'combined' },
        q: (sql, params = []) => cq(sql, params) as any,
      };
      return next();
    }
    const { rows: schoolRows } = await cq(
      `SELECT s.id, s.code, s.name, s.db_name, s.status, s.logo_path, s.primary_color, s.secondary_color,
              s.education_level, sub.status AS sub_status, sub.ends_on AS sub_ends_on
       FROM schools s
       LEFT JOIN LATERAL (
         SELECT status, ends_on FROM school_subscriptions
         WHERE school_id = s.id ORDER BY created_at DESC LIMIT 1
       ) sub ON true
       WHERE s.code = $1`,
      [payload.school],
    );
    const school = schoolRows[0];
    if (!school) throw unauthorized('School not found');
    if (school.status !== 'active') throw forbidden(`Your school account is currently ${school.status}. Contact platform support.`);
    // SaaS subscription enforcement: an expired subscription blocks access.
    if (school.sub_status === 'expired') {
      throw forbidden('Your school subscription has expired. Contact platform support to renew.');
    }

    // Re-verify the user against the tenant DB (status changes apply instantly).
    const { rows: userRows } = await tenantQuery(school.db_name, `SELECT id, username, email, role, full_name, status FROM users WHERE id = $1`, [payload.sub]);
    const user = userRows[0];
    if (!user) throw unauthorized('Account not found');
    if (user.status !== 'active') throw forbidden('Your account has been deactivated');

    (req as AuthedRequest).auth = {
      userId: user.id,
      role: user.role,
      schoolCode: school.code,
      dbName: school.db_name,
      schoolId: school.id,
      // Normalise camelCase for the frontend while keeping the raw row fields.
      user: { ...user, fullName: user.full_name },
      school,
      q: (sql, params = []) => tenantQuery(school.db_name, sql, params) as any,
    };
    next();
  } catch (err) {
    next(err);
  }
};

/** Role gate. Roles are hierarchical: admin > teacher > student/parent. */
export function requireRole(...roles: Array<'admin' | 'teacher' | 'student' | 'parent'>): RequestHandler {
  return (req, res, next) => {
    const auth = (req as AuthedRequest).auth;
    if (!auth) return next(unauthorized());
    if (auth.role === 'admin' || roles.includes(auth.role)) return next();
    next(forbidden(`Requires role: ${roles.join(' or ')}`));
  };
}
