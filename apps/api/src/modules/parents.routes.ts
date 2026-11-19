/**
 * Parent/guardian management. Guardians can be linked to multiple children.
 * Portal accounts allow parents to monitor their children securely — the
 * parent→child relationship is enforced on every request.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, parseBody, audit, parseIntParam } from '../utils/http.js';

const router = Router();
router.use(authenticate);

// ── List guardians ─────────────────────────────────────────────────────────
router.get('/', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const q = String(req.query.q ?? '').trim();
  const limit = parseIntParam(req.query.limit, 'limit', 100, 500);
  const { rows } = await auth.q(
    `SELECT g.*, u.username, u.status AS account_status,
       (SELECT COALESCE(json_agg(json_build_object('id', s.id, 'name', s.first_name || ' ' || s.last_name, 'admission_no', s.admission_no)), '[]')
          FROM guardian_students gs JOIN students s ON s.id = gs.student_id WHERE gs.guardian_id = g.id) AS children
     FROM guardians g LEFT JOIN users u ON u.id = g.user_id
     WHERE ($1 = '' OR g.first_name ILIKE '%' || $1 || '%' OR g.last_name ILIKE '%' || $1 || '%' OR g.phone ILIKE '%' || $1 || '%')
     ORDER BY g.first_name, g.last_name LIMIT $2`,
    [q, limit],
  );
  res.json({ guardians: rows });
}));

// ── Create guardian (+ optional portal account) ────────────────────────────
const guardianSchema = z.object({
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  address: z.string().max(240).optional(),
  occupation: z.string().max(80).optional(),
  createAccount: z.boolean().optional(),
  username: z.string().min(4).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'letters, digits, dot, dash, underscore only').optional(),
  password: z.string().min(8).max(72).optional(),
  studentIds: z.array(z.string().uuid()).max(20).optional(),
  relationships: z.record(z.string()).optional(), // studentId -> relationship
});

router.post('/', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(guardianSchema, req.body);
  let userId: string | null = null;
  let credentials: { username: string; password: string } | null = null;
  if (body.createAccount) {
    if (body.username && !body.password) throw bad('Enter a password for the parent account');
    if (body.username) {
      const taken = (await auth.q(`SELECT 1 FROM users WHERE username = $1`, [body.username])).rows[0];
      if (taken) throw bad('That username is already taken in this school');
    }
    const base = body.firstName.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12) || 'parent';
    const username = body.username ?? `${base}.${crypto.randomBytes(2).toString('hex')}`;
    const password = body.password ?? `Par@${crypto.randomBytes(3).toString('hex')}`;
    const hash = await bcrypt.hash(password, config.auth.bcryptRounds);
    const { rows } = await auth.q(
      `INSERT INTO users (username, email, phone, password_hash, role, full_name) VALUES ($1,$2,$3,$4,'parent',$5) RETURNING id`,
      [username, body.email ?? null, body.phone ?? null, hash, `${body.firstName} ${body.lastName}`],
    );
    userId = rows[0].id;
    credentials = { username, password };
  }
  const { rows } = await auth.q(
    `INSERT INTO guardians (user_id, first_name, last_name, phone, email, address, occupation)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [userId, body.firstName, body.lastName, body.phone ?? null, body.email ?? null, body.address ?? null, body.occupation ?? null],
  );
  const guardian = rows[0];
  for (const sid of body.studentIds ?? []) {
    const rel = body.relationships?.[sid] ?? 'guardian';
    await auth.q(
      `INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,$3)
       ON CONFLICT (guardian_id, student_id) DO NOTHING`,
      [guardian.id, sid, rel],
    );
  }
  await audit(auth.q, auth.userId, 'guardian_created', 'guardian', guardian.id, { children: body.studentIds?.length ?? 0 }, req.ip);
  res.status(201).json({ guardian, credentials });
}));

// ── Update guardian ────────────────────────────────────────────────────────
router.patch('/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    firstName: z.string().min(1).max(60).optional(),
    lastName: z.string().min(1).max(60).optional(),
    phone: z.string().max(30).optional(),
    email: z.string().email().optional(),
    address: z.string().max(240).optional(),
    occupation: z.string().max(80).optional(),
  }), req.body);
  const { rows } = await auth.q(
    `UPDATE guardians SET first_name = COALESCE($1, first_name), last_name = COALESCE($2, last_name),
       phone = COALESCE($3, phone), email = COALESCE($4, email), address = COALESCE($5, address),
       occupation = COALESCE($6, occupation), updated_at = now()
     WHERE id = $7 RETURNING *`,
    [body.firstName ?? null, body.lastName ?? null, body.phone ?? null, body.email ?? null,
     body.address ?? null, body.occupation ?? null, req.params.id],
  );
  if (!rows[0]) throw notFound('Guardian not found');
  res.json({ guardian: rows[0] });
}));

// ── Portal account for an existing guardian ────────────────────────────────
router.post('/:id/account', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows: g } = await auth.q(`SELECT * FROM guardians WHERE id = $1`, [req.params.id]);
  const guardian = g[0];
  if (!guardian) throw notFound('Guardian not found');
  if (guardian.user_id) throw bad('This guardian already has a portal account');
  const base = guardian.first_name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12) || 'parent';
  const username = `${base}.${crypto.randomBytes(2).toString('hex')}`;
  const password = `Par@${crypto.randomBytes(3).toString('hex')}`;
  const hash = await bcrypt.hash(password, config.auth.bcryptRounds);
  const { rows: u } = await auth.q(
    `INSERT INTO users (username, email, phone, password_hash, role, full_name) VALUES ($1,$2,$3,$4,'parent',$5) RETURNING id`,
    [username, guardian.email, guardian.phone, hash, `${guardian.first_name} ${guardian.last_name}`],
  );
  await auth.q(`UPDATE guardians SET user_id = $1 WHERE id = $2`, [u[0].id, guardian.id]);
  await audit(auth.q, auth.userId, 'guardian_account_created', 'guardian', guardian.id, null, req.ip);
  res.status(201).json({ credentials: { username, password } });
}));

// ── Parent's own children (parent role) ────────────────────────────────────
router.get('/children', requireRole('parent'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(
    `SELECT s.id, s.admission_no, s.first_name, s.middle_name, s.last_name, s.gender, s.photo_path,
            s.status, c.name AS class_name, st.name AS stream_name, gs.relationship
     FROM guardians g
     JOIN guardian_students gs ON gs.guardian_id = g.id
     JOIN students s ON s.id = gs.student_id
     LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN streams st ON st.id = s.stream_id
     WHERE g.user_id = $1 AND s.status = 'active'
     ORDER BY s.first_name`,
    [auth.userId],
  );
  res.json({ children: rows });
}));

export default router;
