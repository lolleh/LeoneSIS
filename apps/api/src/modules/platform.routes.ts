/**
 * Platform administration module (super admin only).
 * School registration (with full database provisioning), school lifecycle
 * management, and the platform-level dashboard.
 */
import { Router, type RequestHandler } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { cq, central } from '../db/central.js';
import { registerSchool, seedDefaultSubjects } from '../db/provision.js';
import { tenantQuery } from '../db/tenant.js';
import { config } from '../config.js';
import { authenticate } from '../middleware/auth.js';
import { ah, bad, notFound, parseBody, audit } from '../utils/http.js';

export const PLATFORM_CODE = '__platform__';

/** Audit into the platform audit log (central DB). */
async function platformAudit(
  action: string, actorId: string | null, entity: string | null, entityId: string | null, details: unknown, ip?: string,
): Promise<void> {
  await cq(
    `INSERT INTO platform_audit_logs (actor_id, actor_type, action, entity, entity_id, details, ip)
     VALUES ($1, 'platform_admin', $2, $3, $4, $5, $6)`,
    [actorId, action, entity, entityId, details ? JSON.stringify(details) : null, ip ?? null],
  );
}

/** Sign a token for a platform (central-DB) administrator. */
export function signPlatformToken(userId: string, name: string): string {
  return jwt.sign(
    { sub: userId, role: 'admin', school: PLATFORM_CODE, name },
    config.auth.accessSecret,
    { expiresIn: config.auth.accessTtl, issuer: 'sis' } as jwt.SignOptions,
  );
}

const router = Router();

/** School crest upload at registration time (platform admin only). */
const schoolLogoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = path.join(config.uploads.dir, 'logos');
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const code = String((req.params as { code?: string }).code ?? 'school').toUpperCase();
      const ext = (path.extname(file.originalname) || '.png').toLowerCase().slice(0, 6);
      cb(null, `${code}${ext}`);
    },
  }),
  limits: { fileSize: config.uploads.maxImageBytes },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

/**
 * Platform admins authenticate against the CENTRAL database, not a school
 * database. Their tokens carry school = "__platform__", which the authenticate
 * middleware resolves specially.
 */
const requirePlatformAdmin: RequestHandler = (req, res, next) => {
  const auth = (req as any).auth;
  if (!auth) return next(new Error('unauthenticated'));
  if (auth.schoolCode !== PLATFORM_CODE) {
    return res.status(403).json({ error: 'Platform administrator access required' });
  }
  next();
};

// ── Platform admin login (username/password against central DB) ────────────
router.post('/login', ah(async (req, res) => {
  const body = parseBody(z.object({ username: z.string().min(1), password: z.string().min(1) }), req.body);
  const { rows } = await cq(
    `SELECT * FROM platform_users WHERE (username = $1 OR LOWER(email) = LOWER($1)) AND status = 'active' LIMIT 1`,
    [body.username.trim()],
  );
  const admin = rows[0];
  const ok = admin ? await bcrypt.compare(body.password, admin.password_hash) : false;
  if (!admin || !ok) return res.status(401).json({ error: 'Invalid platform credentials' });

  await platformAudit('platform_login', admin.id, 'platform_user', admin.id, null, req.ip);
  res.json({
    accessToken: signPlatformToken(admin.id, admin.full_name),
    user: { id: admin.id, username: admin.username, email: admin.email, role: 'super_admin', fullName: admin.full_name },
  });
}));

// Everything below requires an authenticated platform admin
router.use(authenticate, requirePlatformAdmin);

// ── Platform dashboard ─────────────────────────────────────────────────────
router.get('/dashboard', ah(async (_req, res) => {
  const byStatus = await cq(`SELECT status, COUNT(*)::int AS count FROM schools GROUP BY status`);
  const totals = await cq(`SELECT COUNT(*)::int AS total_schools FROM schools`);
  // Aggregate per-school stats from each school database (safe cross-db via tenant pools)
  const { rows: schoolRows } = await cq(`SELECT db_name, status FROM schools`);
  let students = 0, teachers = 0;
  for (const s of schoolRows) {
    try {
      const st = await tenantQuery(s.db_name, `SELECT
        (SELECT COUNT(*) FROM students WHERE status='active')::int AS students,
        (SELECT COUNT(*) FROM users WHERE role='teacher' AND status='active')::int AS teachers`);
      students += st.rows[0].students;
      teachers += st.rows[0].teachers;
    } catch { /* unreachable school db; skip */ }
  }
  res.json({
    schoolsByStatus: Object.fromEntries(byStatus.rows.map((r: any) => [r.status, r.count])),
    totalSchools: totals.rows[0].total_schools,
    totalStudents: students,
    totalTeachers: teachers,
  });
}));

// ── School registration (provisions everything) ────────────────────────────
router.post('/schools', ah(async (req, res) => {
  const body = parseBody(z.object({
    name: z.string().min(3).max(120),
    registrationNo: z.string().max(60).optional(),
    schoolType: z.enum(['government', 'government_assisted', 'private', 'mission', 'community']).optional(),
    educationLevel: z.enum(['pre_primary', 'primary', 'jss', 'sss', 'jss_sss', 'combined']).optional(),
    address: z.string().max(240).optional(),
    chiefdom: z.string().max(120).optional(),
    district: z.string().max(120).optional(),
    region: z.enum(['western_area', 'northern', 'southern', 'eastern']).optional(),
    phone: z.string().max(30).optional(),
    email: z.string().email().optional(),
    headteacherName: z.string().max(120).optional(),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    seedSubjects: z.boolean().optional(),
    academicYear: z.object({
      name: z.string().min(3).max(20),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }).optional(),
    admin: z.object({
      username: z.string().min(4).max(40),
      password: z.string().min(8).max(72),
      fullName: z.string().min(3).max(120),
      email: z.string().email().optional(),
      phone: z.string().max(30).optional(),
    }),
  }), req.body);

  const result = await registerSchool(body);
  if (body.seedSubjects) await seedDefaultSubjects(result.dbName);

  const { rows: schoolRows } = await cq(`SELECT code, name, db_name, status, created_at FROM schools WHERE code = $1`, [result.code]);
  await platformAudit('school_registered', null, 'school', result.code, { name: body.name, db: result.dbName }, req.ip);

  res.status(201).json({
    message: `School "${body.name}" registered successfully with its own dedicated database.`,
    school: schoolRows[0],
    adminUsername: result.adminUsername,
  });
}));

// ── School list / detail ───────────────────────────────────────────────────
router.get('/schools', ah(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const status = String(req.query.status ?? '').trim();
  const { rows } = await cq(
    `SELECT id, code, name, school_type, education_level, district, region, phone, email, status, db_name,
            primary_color, secondary_color, logo_path, created_at
     FROM schools
     WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR code ILIKE '%' || $1 || '%')
       AND ($2 = '' OR status = $2)
     ORDER BY created_at DESC LIMIT 200`,
    [q, status],
  );
  res.json({ schools: rows });
}));

router.get('/schools/:code', ah(async (req, res) => {
  const { rows } = await cq(`SELECT * FROM schools WHERE code = $1`, [req.params.code]);
  const school = rows[0];
  if (!school) throw notFound('School not found');
  // Live stats from the school database
  let stats: any = { students: null, teachers: null, parents: null, classes: null };
  try {
    const s = await tenantQuery(school.db_name, `SELECT
        (SELECT COUNT(*) FROM students WHERE status='active')::int AS students,
        (SELECT COUNT(*) FROM users WHERE role='teacher' AND status='active')::int AS teachers,
        (SELECT COUNT(*) FROM guardians)::int AS parents,
        (SELECT COUNT(*) FROM classes)::int AS classes`);
    stats = s.rows[0];
  } catch { /* unreachable db */ }
  res.json({ school, stats });
}));

// ── School crest upload (used during registration) ─────────────────────────
router.post('/schools/:code/logo', schoolLogoUpload.single('logo'), ah(async (req, res) => {
  if (!req.file) throw bad('Attach an image file named "logo"');
  const { rows } = await cq(`SELECT id FROM schools WHERE code = $1`, [req.params.code]);
  if (!rows.length) throw notFound('School not found');
  const logoPath = `logos/${req.file.filename}`;
  await cq(`UPDATE schools SET logo_path = $1, updated_at = now() WHERE id = $2`, [logoPath, rows[0].id]);
  await platformAudit('school_logo_uploaded', null, 'school', req.params.code, { logoPath }, req.ip);
  res.json({ ok: true, logoPath });
}));

// ── Edit a school's details ─────────────────────────────────────────────────
router.patch('/schools/:code', ah(async (req, res) => {
  const body = parseBody(z.object({
    name: z.string().min(3).max(120).optional(),
    registrationNo: z.string().max(60).nullable().optional(),
    schoolType: z.enum(['government', 'government_assisted', 'private', 'mission', 'community']).optional(),
    educationLevel: z.enum(['pre_primary', 'primary', 'jss', 'sss', 'jss_sss', 'combined']).optional(),
    address: z.string().max(240).nullable().optional(),
    chiefdom: z.string().max(120).nullable().optional(),
    district: z.string().max(120).nullable().optional(),
    region: z.enum(['western_area', 'northern', 'southern', 'eastern']).nullable().optional(),
    phone: z.string().max(30).nullable().optional(),
    email: z.string().email().nullable().optional(),
    headteacherName: z.string().max(120).nullable().optional(),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    notes: z.string().max(500).nullable().optional(),
  }), req.body);
  const { rows: existing } = await cq(`SELECT * FROM schools WHERE code = $1`, [req.params.code]);
  if (!existing[0]) throw notFound('School not found');

  const fields: Record<string, string> = {
    name: 'name', registrationNo: 'registration_no', schoolType: 'school_type',
    educationLevel: 'education_level', address: 'address', chiefdom: 'chiefdom',
    district: 'district', region: 'region', phone: 'phone', email: 'email',
    headteacherName: 'headteacher_name', primaryColor: 'primary_color',
    secondaryColor: 'secondary_color', notes: 'notes',
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(fields)) {
    if (body[key as keyof typeof body] !== undefined) {
      values.push(body[key as keyof typeof body] ?? null);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (!sets.length) throw new Error('No fields to update');
  values.push(existing[0].id);
  const { rows } = await cq(
    `UPDATE schools SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
    values,
  );
  await platformAudit('school_updated', null, 'school', req.params.code, { fields: sets }, req.ip);
  res.json({ school: rows[0] });
}));

// ── All students enrolled in one school (read from its tenant database) ────
router.get('/schools/:code/students', ah(async (req, res) => {
  const { rows: schoolRows } = await cq(`SELECT db_name FROM schools WHERE code = $1`, [req.params.code]);
  const school = schoolRows[0];
  if (!school) throw notFound('School not found');
  const q = String(req.query.q ?? '').trim();
  const limit = Math.min(Number(req.query.limit ?? 500) || 500, 1000);
  const { rows } = await tenantQuery(school.db_name,
    `SELECT s.id, s.admission_no, s.first_name, s.middle_name, s.last_name, s.gender,
            s.date_of_birth, s.status, s.admission_date, s.phone,
            c.name AS class_name, c.level AS class_level, st.name AS stream_name, rm.name AS room_name,
            u.username AS portal_username
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN streams st ON st.id = s.stream_id
     LEFT JOIN rooms rm ON rm.id = s.room_id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE ($1 = '' OR s.first_name ILIKE '%' || $1 || '%' OR s.last_name ILIKE '%' || $1 || '%'
            OR s.admission_no ILIKE '%' || $1 || '%')
     ORDER BY c.seq, s.last_name, s.first_name LIMIT $2`,
    [q, limit],
  );
  res.json({ students: rows });
}));

// ── Any user in a school (all roles), for platform-admin password resets ───
router.get('/schools/:code/users', ah(async (req, res) => {
  const { rows: schoolRows } = await cq(`SELECT db_name FROM schools WHERE code = $1`, [req.params.code]);
  const school = schoolRows[0];
  if (!school) throw notFound('School not found');
  const q = String(req.query.q ?? '').trim();
  const role = String(req.query.role ?? '').trim();
  const limit = Math.min(Number(req.query.limit ?? 500) || 500, 1000);
  const { rows } = await tenantQuery(school.db_name,
    `SELECT id, username, full_name, email, phone, role, status, last_login_at, created_at
     FROM users
     WHERE ($1 = '' OR username ILIKE '%' || $1 || '%' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
       AND ($2 = '' OR role::text = $2)
     ORDER BY role, full_name LIMIT $3`,
    [q, role, limit],
  );
  res.json({ users: rows });
}));

router.patch('/schools/:code/users/:userId/password', ah(async (req, res) => {
  const body = parseBody(z.object({ password: z.string().min(8).max(72) }), req.body);
  const { rows: schoolRows } = await cq(`SELECT db_name, name FROM schools WHERE code = $1`, [req.params.code]);
  const school = schoolRows[0];
  if (!school) throw notFound('School not found');
  const { rows: userRows } = await tenantQuery(school.db_name,
    `SELECT id, username, full_name, role FROM users WHERE id = $1`, [req.params.userId],
  );
  const user = userRows[0];
  if (!user) throw notFound('User not found in this school');

  const hash = await bcrypt.hash(body.password, config.auth.bcryptRounds);
  await tenantQuery(school.db_name,
    `UPDATE users SET password_hash = $1, must_change_password = true, updated_at = now() WHERE id = $2`,
    [hash, req.params.userId],
  );
  // Kill any existing sessions for this user.
  await tenantQuery(school.db_name,
    `UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [req.params.userId],
  );
  await platformAudit('user_password_reset', null, 'user', req.params.userId,
    { school: req.params.code, username: user.username, role: user.role }, req.ip);
  res.json({ ok: true, message: `Password reset for ${user.full_name ?? user.username} (${user.role}).` });
}));

// ── Lifecycle: suspend / reactivate / deactivate ───────────────────────────
router.patch('/schools/:code/status', ah(async (req, res) => {
  const body = parseBody(z.object({ status: z.enum(['active', 'suspended', 'inactive']), notes: z.string().max(500).optional() }), req.body);
  const { rows } = await cq(`SELECT id, name FROM schools WHERE code = $1`, [req.params.code]);
  const school = rows[0];
  if (!school) throw notFound('School not found');
  await cq(`UPDATE schools SET status = $1, notes = COALESCE($2, notes), updated_at = now() WHERE id = $3`, [body.status, body.notes ?? null, school.id]);
  await platformAudit(`school_${body.status}`, null, 'school', req.params.code, { notes: body.notes }, req.ip);
  res.json({ ok: true, message: `School ${school.name} is now ${body.status}.` });
}));

// ── Subscriptions (SaaS billing lifecycle) ─────────────────────────────────
router.get('/schools/:code/subscription', ah(async (req, res) => {
  const { rows: schoolRows } = await cq(`SELECT id, code, name FROM schools WHERE code = $1`, [req.params.code]);
  const school = schoolRows[0];
  if (!school) throw notFound('School not found');
  const { rows } = await cq(
    `SELECT sub.id, sub.status, sub.starts_on, sub.ends_on, p.name AS plan_name,
            p.price_monthly, p.currency, p.max_students, p.max_users
     FROM school_subscriptions sub
     LEFT JOIN subscription_plans p ON p.id = sub.plan_id
     WHERE sub.school_id = $1 ORDER BY sub.created_at DESC LIMIT 1`,
    [school.id],
  );
  const { rows: plans } = await cq(
    `SELECT id, name, max_students, max_users, price_monthly, currency FROM subscription_plans WHERE is_active ORDER BY price_monthly`,
  );
  res.json({ subscription: rows[0] ?? null, plans });
}));

router.patch('/schools/:code/subscription', ah(async (req, res) => {
  const body = parseBody(z.object({
    status: z.enum(['trial', 'active', 'expired']),
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    planId: z.string().uuid().nullable().optional(),
  }), req.body);
  const { rows: schoolRows } = await cq(`SELECT id, name FROM schools WHERE code = $1`, [req.params.code]);
  const school = schoolRows[0];
  if (!school) throw notFound('School not found');
  await cq(
    `INSERT INTO school_subscriptions (school_id, plan_id, status, starts_on, ends_on)
     VALUES ($1, $2, $3, CURRENT_DATE, $4)`,
    [school.id, body.planId ?? null, body.status, body.endsOn ?? null],
  );
  await platformAudit(`subscription_${body.status}`, null, 'school', req.params.code,
    { endsOn: body.endsOn ?? null }, req.ip);
  res.json({ ok: true, message: `Subscription for ${school.name} set to ${body.status}.` });
}));

// ── Subscription plans ─────────────────────────────────────────────────────
router.post('/plans', ah(async (req, res) => {
  const body = parseBody(z.object({
    name: z.string().min(2).max(60),
    maxStudents: z.number().int().positive().nullable().optional(),
    maxUsers: z.number().int().positive().nullable().optional(),
    priceMonthly: z.number().nonnegative().nullable().optional(),
    currency: z.string().max(8).default('SLE'),
  }), req.body);
  const { rows } = await cq(
    `INSERT INTO subscription_plans (name, max_students, max_users, price_monthly, currency)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [body.name, body.maxStudents ?? null, body.maxUsers ?? null, body.priceMonthly ?? null, body.currency],
  );
  res.status(201).json({ plan: rows[0] });
}));

// ── Platform audit log ─────────────────────────────────────────────────────
router.get('/audit-logs', ah(async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 100) || 100, 500);
  const { rows } = await cq(`SELECT * FROM platform_audit_logs ORDER BY created_at DESC LIMIT $1`, [limit]);
  res.json({ logs: rows });
}));

// ── Platform admin login (username/password against central DB) ────────────
export async function ensureBootstrapPlatformAdmin(): Promise<void> {
  const username = 'platform_admin';
  const { rows } = await cq(`SELECT id FROM platform_users WHERE username = $1`, [username]);
  if (rows.length) return;
  const password = process.env.PLATFORM_ADMIN_PASSWORD ?? crypto.randomBytes(6).toString('hex') + 'Aa1!';
  const hash = await bcrypt.hash(password, config.auth.bcryptRounds);
  await cq(
    `INSERT INTO platform_users (username, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,'super_admin')`,
    [username, 'admin@platform.sl', hash, 'Platform Administrator'],
  );
  console.log(`[platform] bootstrap admin created — username: platform_admin password: ${password}`);
}

/** Vamba Lolleh is a platform administrator as well as a school admin. */
export async function ensureVambaPlatformAdmin(): Promise<void> {
  const hash = await bcrypt.hash('password', config.auth.bcryptRounds);
  const { rows } = await cq(`SELECT id FROM platform_users WHERE username = $1`, ['vlolleh']);
  if (rows.length) {
    await cq(
      `UPDATE platform_users SET password_hash = $1, full_name = $2, role = 'super_admin', status = 'active', updated_at = now()
       WHERE id = $3`,
      [hash, 'Vamba Lolleh', rows[0].id],
    );
    return;
  }
  await cq(
    `INSERT INTO platform_users (username, email, password_hash, full_name, role, status)
     VALUES ($1,$2,$3,$4,'super_admin','active')`,
    ['vlolleh', 'vlolleh@leonesis.sl', hash, 'Vamba Lolleh'],
  );
  console.log('[platform] platform admin ready — username: vlolleh password: password');
}

export default router;
