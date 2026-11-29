/**
 * Authentication module: login (school-scoped), token refresh, logout,
 * forgot/reset password, session info.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import path from 'node:path';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { cq } from '../db/central.js';
import { tenantQuery, withTenantTx } from '../db/tenant.js';
import {
  signAccessToken, signRefreshToken, verifyToken, authenticate, type AuthedRequest, type JwtPayload,
} from '../middleware/auth.js';
import { config } from '../config.js';
import { ah, bad, unauthorized, forbidden, parseBody, audit } from '../utils/http.js';

export const authLimiter = rateLimit({
  windowMs: 60_000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait a minute and try again.' },
});

const router = Router();

// ── Public: list active schools for the login page selector ─────────────────
router.get('/schools', ah(async (_req, res) => {
  const { rows } = await cq(
    `SELECT code, name, logo_path, primary_color, secondary_color, education_level, district
     FROM schools WHERE status = 'active' ORDER BY name`,
  );
  res.json({ schools: rows });
}));

// ── Public: platform branding for the login page ───────────────────────────
router.get('/branding', ah(async (_req, res) => {
  res.json({ name: config.platform.name, tagline: config.platform.tagline });
}));

// ── Public: school logo image (referenced from the central registry) ───────
router.get('/logo/:code', ah(async (req, res) => {
  const { rows } = await cq(`SELECT logo_path FROM schools WHERE code = $1`, [req.params.code.toUpperCase()]);
  const logoPath: string | null = rows[0]?.logo_path ?? null;
  if (!logoPath) return res.status(404).json({ error: 'No logo' });
  // logo_path is server-generated ("logos/<code>.<ext>"); basename prevents traversal.
  const file = path.join(config.uploads.dir, 'logos', path.basename(logoPath));
  res.sendFile(file, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'No logo' });
  });
}));

// ── Login ───────────────────────────────────────────────────────────────────
router.post('/login', authLimiter, ah(async (req, res) => {
  const body = parseBody(
    z.object({
      school: z.string().min(2),
      identifier: z.string().min(1),
      password: z.string().min(1),
      remember: z.boolean().optional(),
    }),
    req.body,
  );

  // 1. Resolve the school from the central registry (server-side tenant anchor)
  const { rows: schoolRows } = await cq(
    `SELECT id, code, name, db_name, status, logo_path, primary_color, secondary_color FROM schools
     WHERE LOWER(code) = LOWER($1) OR LOWER(name) = LOWER($1) LIMIT 1`,
    [body.school.trim()],
  );
  const school = schoolRows[0];
  if (!school) throw bad('Unknown school. Check the school selection.');
  if (school.status !== 'active') throw forbidden(`This school is currently ${school.status}. Contact platform support.`);

  // 2. Authenticate the user against THAT school's database.
  //    Identifier may be username, email, or (students) admission number.
  const identifier = body.identifier.trim();
  const { rows: userRows } = await tenantQuery(
    school.db_name,
    `SELECT u.* FROM users u
     WHERE u.status = 'active' AND (u.username = $1 OR LOWER(u.email) = LOWER($1)
       OR (u.role = 'student' AND u.id IN (SELECT user_id FROM students WHERE admission_no = $1)))
     LIMIT 1`,
    [identifier],
  );
  const user = userRows[0];
  const hashOk = user ? await bcrypt.compare(body.password, user.password_hash) : false;
  if (!user || !hashOk) {
    // Uniform error: do not leak which half failed
    throw unauthorized('Invalid credentials for the selected school');
  }

  // 3. Issue school-scoped tokens
  await tenantQuery(school.db_name, `UPDATE users SET last_login_at = now() WHERE id = $1`, [user.id]);
  const jti = crypto.randomUUID();
  const payload: JwtPayload = { sub: user.id, role: user.role, school: school.code, name: user.full_name };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken({ ...payload, jti });
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const expiresAt = new Date(Date.now() + config.auth.refreshTtlDays * 86_400_000);
  await tenantQuery(
    school.db_name,
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)`,
    [user.id, tokenHash, expiresAt],
  );

  await audit(
    (sql, p) => tenantQuery(school.db_name, sql, p),
    user.id, 'login', 'user', user.id, { role: user.role }, req.ip,
  );

  // Refresh token as httpOnly cookie (and also in body for API clients)
  res.cookie(config.auth.refreshCookie, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    maxAge: config.auth.refreshTtlDays * 86_400_000,
    path: '/api/auth',
  });
  res.json({
    accessToken,
    refreshToken,
    user: { id: user.id, username: user.username, email: user.email, role: user.role, fullName: user.full_name, mustChangePassword: user.must_change_password },
    school: { code: school.code, name: school.name, logoPath: school.logo_path, primaryColor: school.primary_color, secondaryColor: school.secondary_color },
  });
}));

// ── Refresh ────────────────────────────────────────────────────────────────
router.post('/refresh', ah(async (req, res) => {
  const token = (req.cookies?.[config.auth.refreshCookie] as string) || req.body?.refreshToken;
  if (!token) throw unauthorized('No refresh token');
  let payload: JwtPayload & { jti: string };
  try {
    payload = verifyToken(token, config.auth.refreshSecret);
  } catch {
    throw unauthorized('Session expired. Please sign in again.');
  }

  const { rows: schoolRows } = await cq(`SELECT db_name, status FROM schools WHERE code = $1`, [payload.school]);
  const school = schoolRows[0];
  if (!school || school.status !== 'active') throw forbidden('School unavailable');

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const { rows: tokRows } = await tenantQuery(
    school.db_name,
    `SELECT t.id, t.expires_at, u.id AS user_id, u.role, u.full_name, u.status AS user_status
     FROM refresh_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND t.expires_at > now()`,
    [tokenHash],
  );
  const tok = tokRows[0];
  if (!tok || tok.user_status !== 'active') throw unauthorized('Session expired. Please sign in again.');

  // Rotate
  await tenantQuery(school.db_name, `UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1`, [tok.id]);
  const newJti = crypto.randomUUID();
  const nextPayload: JwtPayload = { sub: tok.user_id, role: tok.role, school: payload.school, name: tok.full_name };
  const accessToken = signAccessToken(nextPayload);
  const refreshToken = signRefreshToken({ ...nextPayload, jti: newJti });
  const newHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await tenantQuery(
    school.db_name,
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)`,
    [tok.user_id, newHash, new Date(Date.now() + config.auth.refreshTtlDays * 86_400_000)],
  );

  res.cookie(config.auth.refreshCookie, refreshToken, {
    httpOnly: true, sameSite: 'lax', secure: config.isProd,
    maxAge: config.auth.refreshTtlDays * 86_400_000, path: '/api/auth',
  });
  res.json({ accessToken, refreshToken });
}));

// ── Logout ─────────────────────────────────────────────────────────────────
router.post('/logout', authenticate, ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [auth.userId]);
  res.clearCookie(config.auth.refreshCookie, { path: '/api/auth' });
  res.json({ ok: true });
}));

// ── Session info ───────────────────────────────────────────────────────────
router.get('/me', authenticate, ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const extra: Record<string, any> = {};
  if (auth.role === 'student') {
    const { rows } = await auth.q(
      `SELECT s.id, s.admission_no, s.class_id, s.photo_path, s.first_name, s.last_name FROM students s WHERE s.user_id = $1`,
      [auth.userId],
    );
    extra.student = rows[0] ?? null;
  } else if (auth.role === 'parent') {
    const { rows } = await auth.q(`SELECT id FROM guardians WHERE user_id = $1`, [auth.userId]);
    extra.guardian = rows[0] ?? null;
  }
  res.json({
    user: auth.user,
    role: auth.role,
    school: { code: auth.school.code, name: auth.school.name, logoPath: auth.school.logo_path, primaryColor: auth.school.primary_color, secondaryColor: auth.school.secondary_color, educationLevel: auth.school.education_level },
    ...extra,
  });
}));

// ── Forgot / reset password ────────────────────────────────────────────────
// No email provider is configured in this environment yet, so the reset token
// is returned directly (development) and the workflow is documented for
// swapping in SMTP/SMS later.
router.post('/forgot-password', authLimiter, ah(async (req, res) => {
  const body = parseBody(z.object({ school: z.string(), identifier: z.string() }), req.body);
  const { rows: schoolRows } = await cq(`SELECT code, db_name, status FROM schools WHERE LOWER(code) = LOWER($1) LIMIT 1`, [body.school.trim()]);
  const school = schoolRows[0];
  // Always return ok to avoid account enumeration
  if (!school || school.status !== 'active') return res.json({ ok: true, message: 'If the account exists, a reset code has been issued.' });

  const identifier = body.identifier.trim();
  const { rows: userRows } = await tenantQuery(
    school.db_name,
    `SELECT u.id FROM users u
     WHERE u.status = 'active' AND (u.username = $1 OR LOWER(u.email) = LOWER($1)
       OR (u.role = 'student' AND u.id IN (SELECT user_id FROM students WHERE admission_no = $1))) LIMIT 1`,
    [identifier],
  );
  if (!userRows[0]) return res.json({ ok: true, message: 'If the account exists, a reset code has been issued.' });

  const token = crypto.randomBytes(4).toString('hex').toUpperCase(); // 8-char code
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await tenantQuery(
    school.db_name,
    `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '30 minutes')`,
    [userRows[0].id, tokenHash],
  );
  await audit((sql, p) => tenantQuery(school.db_name, sql, p), userRows[0].id, 'password_reset_requested', 'user', userRows[0].id, null, req.ip);

  // TODO(production): send via SMS/email provider. Dev: return code in response.
  res.json({ ok: true, message: 'If the account exists, a reset code has been issued.', resetCode: config.isProd ? undefined : token });
}));

router.post('/reset-password', authLimiter, ah(async (req, res) => {
  const body = parseBody(z.object({
    school: z.string(), identifier: z.string(), code: z.string().min(4), newPassword: z.string().min(8),
  }), req.body);
  const { rows: schoolRows } = await cq(`SELECT db_name, status FROM schools WHERE LOWER(code) = LOWER($1) LIMIT 1`, [body.school.trim()]);
  const school = schoolRows[0];
  if (!school || school.status !== 'active') throw bad('Invalid request');

  const tokenHash = crypto.createHash('sha256').update(body.code.trim()).digest('hex');
  const { rows: prRows } = await tenantQuery(
    school.db_name,
    `SELECT r.id, r.user_id FROM password_resets r
     JOIN users u ON u.id = r.user_id AND u.status = 'active'
     WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now()
       AND (u.username = $2 OR LOWER(u.email) = LOWER($2)
         OR (u.role = 'student' AND u.id IN (SELECT user_id FROM students WHERE admission_no = $2)))
     ORDER BY r.created_at DESC LIMIT 1`,
    [tokenHash, body.identifier.trim()],
  );
  const pr = prRows[0];
  if (!pr) throw bad('Invalid or expired reset code');

  const hash = await bcrypt.hash(body.newPassword, config.auth.bcryptRounds);
  await withTenantTx(school.db_name, async (client) => {
    await client.query(`UPDATE users SET password_hash = $1, must_change_password = false, updated_at = now() WHERE id = $2`, [hash, pr.user_id]);
    await client.query(`UPDATE password_resets SET used_at = now() WHERE id = $1`, [pr.id]);
    await client.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [pr.user_id]);
    await client.query(`INSERT INTO audit_logs (user_id, action, entity, entity_id) VALUES ($1,'password_reset','user',$1)`, [pr.user_id]);
  });
  res.json({ ok: true, message: 'Password updated. You can now sign in.' });
}));

export default router;
