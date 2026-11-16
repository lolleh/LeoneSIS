/**
 * User account management (school administrators).
 * Create/manage teachers, admins, and account activation states.
 * Student/parent user accounts are created in students/parents modules.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { config } from '../config.js';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, parseBody, audit, parseIntParam } from '../utils/http.js';

const router = Router();
router.use(authenticate, requireRole('admin'));

const TEACHER_SCHEMA = z.object({
  username: z.string().min(4).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'letters, digits, dot, dash, underscore only'),
  password: z.string().min(8).max(72),
  fullName: z.string().min(3).max(120),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  role: z.enum(['teacher', 'admin']).default('teacher'),
});

router.get('/', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const q = String(req.query.q ?? '').trim();
  const role = String(req.query.role ?? '').trim();
  const status = String(req.query.status ?? '').trim();
  const limit = parseIntParam(req.query.limit, 'limit', 100, 500);
  const { rows } = await auth.q(
    `SELECT id, username, email, phone, role, full_name, status, last_login_at, created_at
     FROM users
     WHERE ($1 = '' OR username ILIKE '%' || $1 || '%' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
       AND ($2 = '' OR role::text = $2) AND ($3 = '' OR status::text = $3)
     ORDER BY created_at DESC LIMIT $4`,
    [q, role, status, limit],
  );
  res.json({ users: rows });
}));

router.get('/teachers', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const q = String(req.query.q ?? '').trim();
  const { rows } = await auth.q(
    `SELECT id, username, email, phone, full_name, status FROM users
     WHERE role = 'teacher' AND status = 'active'
       AND ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR username ILIKE '%' || $1 || '%')
     ORDER BY full_name`,
    [q],
  );
  res.json({ teachers: rows });
}));

router.post('/', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(TEACHER_SCHEMA, req.body);
  // Only admins create admins; fine since route is admin-only already.
  const hash = await bcrypt.hash(body.password, config.auth.bcryptRounds);
  try {
    const { rows } = await auth.q(
      `INSERT INTO users (username, email, phone, password_hash, role, full_name)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, username, email, phone, role, full_name, status, created_at`,
      [body.username, body.email ?? null, body.phone ?? null, hash, body.role, body.fullName],
    );
    await audit(auth.q, auth.userId, 'user_created', 'user', rows[0].id, { role: body.role, username: body.username }, req.ip);
    res.status(201).json({ user: rows[0] });
  } catch (e: any) {
    if (e.code === '23505') throw bad('Username or email already exists in this school');
    throw e;
  }
}));

router.patch('/:id', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    fullName: z.string().min(3).max(120).optional(),
    email: z.string().email().optional(),
    phone: z.string().max(30).optional(),
    status: z.enum(['active', 'inactive', 'suspended']).optional(),
    password: z.string().min(8).max(72).optional(),
  }), req.body);
  const hash = body.password ? await bcrypt.hash(body.password, config.auth.bcryptRounds) : null;
  const { rows } = await auth.q(
    `UPDATE users SET
       full_name = COALESCE($1, full_name),
       email = COALESCE($2, email),
       phone = COALESCE($3, phone),
       status = COALESCE($4, status),
       password_hash = COALESCE($5, password_hash),
       must_change_password = CASE WHEN $5 IS NOT NULL THEN true ELSE must_change_password END,
       updated_at = now()
     WHERE id = $6
     RETURNING id, username, email, phone, role, full_name, status`,
    [body.fullName ?? null, body.email ?? null, body.phone ?? null, body.status ?? null, hash, req.params.id],
  );
  if (!rows[0]) throw notFound('User not found');
  // Session revocation: a password change kills all existing refresh sessions
  // and any lingering notifications-relevant tokens for that user.
  if (body.password || body.status === 'suspended') {
    await auth.q(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [req.params.id]);
  }
  await audit(auth.q, auth.userId, body.password ? 'user_password_reset' : 'user_updated', 'user', req.params.id,
    { fields: Object.keys(body).filter((k) => k !== 'password') }, req.ip);
  res.json({ user: rows[0] });
}));

router.delete('/:id', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  if (req.params.id === auth.userId) throw bad('You cannot delete your own account');
  const { rows } = await auth.q(`DELETE FROM users WHERE id = $1 RETURNING id, username`, [req.params.id]);
  if (!rows[0]) throw notFound('User not found');
  await audit(auth.q, auth.userId, 'user_deleted', 'user', req.params.id, { username: rows[0].username }, req.ip);
  res.json({ ok: true });
}));

// ── Audit log view (admin) ─────────────────────────────────────────────────
router.get('/audit-logs', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const limit = parseIntParam(req.query.limit, 'limit', 200, 500);
  const { rows } = await auth.q(
    `SELECT a.*, u.username FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.created_at DESC LIMIT $1`, [limit],
  );
  res.json({ logs: rows });
}));

export default router;
