/**
 * Academic structure module: academic years, terms, classes, streams,
 * subjects, class-subject links, teacher assignments and timetable slots.
 * Administrators configure everything; teachers/students get read views.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, parseBody, audit, asDate, parseIntParam } from '../utils/http.js';

const router = Router();
router.use(authenticate);

// ── Academic years ─────────────────────────────────────────────────────────
const yearSchema = z.object({
  name: z.string().min(3).max(20),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

router.get('/academic-years', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT * FROM academic_years ORDER BY start_date DESC`);
  res.json({ academicYears: rows });
}));

router.post('/academic-years', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(yearSchema, req.body);
  const { rows } = await auth.q(
    `INSERT INTO academic_years (name, start_date, end_date) VALUES ($1,$2,$3) RETURNING *`,
    [body.name, body.startDate, body.endDate],
  );
  await audit(auth.q, auth.userId, 'academic_year_created', 'academic_year', rows[0].id, body, req.ip);
  res.status(201).json({ academicYear: rows[0] });
}));

router.patch('/academic-years/:id/current', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`UPDATE academic_years SET is_current = (id = $1)`, [req.params.id]);
  res.json({ ok: true });
}));

// ── Terms ──────────────────────────────────────────────────────────────────
const termSchema = z.object({
  academicYearId: z.string().uuid(),
  name: z.string().min(2).max(40),
  seq: z.number().int().min(1).max(4),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

router.get('/terms', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const yearId = req.query.yearId ? String(req.query.yearId) : null;
  const { rows } = await auth.q(
    `SELECT t.*, y.name AS year_name FROM terms t JOIN academic_years y ON y.id = t.academic_year_id
     WHERE ($1::uuid IS NULL OR t.academic_year_id = $1) ORDER BY y.start_date DESC, t.seq`,
    [yearId],
  );
  res.json({ terms: rows });
}));

router.post('/terms', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(termSchema, req.body);
  const { rows } = await auth.q(
    `INSERT INTO terms (academic_year_id, name, seq, start_date, end_date) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [body.academicYearId, body.name, body.seq, body.startDate, body.endDate],
  );
  await audit(auth.q, auth.userId, 'term_created', 'term', rows[0].id, body, req.ip);
  res.status(201).json({ term: rows[0] });
}));

router.patch('/terms/:id/current', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT academic_year_id FROM terms WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw notFound('Term not found');
  await auth.q(`UPDATE terms SET is_current = false WHERE academic_year_id = $1`, [rows[0].academic_year_id]);
  await auth.q(`UPDATE terms SET is_current = true WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

// ── Classes & streams ──────────────────────────────────────────────────────
const classSchema = z.object({
  name: z.string().min(1).max(60),
  level: z.enum(['pre_primary', 'primary', 'jss', 'sss']),
  seq: z.number().int().min(0).optional(),
});

router.get('/classes', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`
    SELECT c.*, c.seq, c.next_class_id, nc.name AS next_class_name,
      (SELECT COUNT(*)::int FROM students s WHERE s.class_id = c.id AND s.status='active') AS student_count,
      (SELECT COALESCE(json_agg(json_build_object('id', st.id, 'name', st.name)) FILTER (WHERE st.id IS NOT NULL), '[]')
         FROM streams st WHERE st.class_id = c.id) AS streams
    FROM classes c LEFT JOIN classes nc ON nc.id = c.next_class_id
    ORDER BY c.seq, c.name`);
  res.json({ classes: rows });
}));

router.post('/classes', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(classSchema, req.body);
  const { rows } = await auth.q(
    `INSERT INTO classes (name, level, seq) VALUES ($1,$2,$3) RETURNING *`,
    [body.name, body.level, body.seq ?? 0],
  );
  await audit(auth.q, auth.userId, 'class_created', 'class', rows[0].id, body, req.ip);
  res.status(201).json({ class: rows[0] });
}));

router.patch('/classes/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    name: z.string().min(1).max(60).optional(),
    level: z.enum(['pre_primary', 'primary', 'jss', 'sss']).optional(),
    seq: z.number().int().min(0).optional(),
    nextClassId: z.string().uuid().nullable().optional(),
  }), req.body);
  const { rows } = await auth.q(
    `UPDATE classes SET
       name = COALESCE($1, name), level = COALESCE($2, level), seq = COALESCE($3, seq),
       next_class_id = $4, updated_at = now() WHERE id = $5 RETURNING *`,
    [body.name ?? null, body.level ?? null, body.seq ?? null,
     body.nextClassId === undefined ? undefined : body.nextClassId, req.params.id],
  );
  if (!rows[0]) throw notFound('Class not found');
  res.json({ class: rows[0] });
}));

router.post('/classes/:id/streams', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ name: z.string().min(1).max(30) }), req.body);
  const { rows } = await auth.q(
    `INSERT INTO streams (class_id, name) VALUES ($1,$2) RETURNING *`, [req.params.id, body.name],
  );
  res.status(201).json({ stream: rows[0] });
}));

// ── Subjects ───────────────────────────────────────────────────────────────
router.get('/subjects', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT * FROM subjects ORDER BY name`);
  res.json({ subjects: rows });
}));

router.post('/subjects', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ code: z.string().max(12).optional(), name: z.string().min(2).max(80) }), req.body);
  const { rows } = await auth.q(
    `INSERT INTO subjects (code, name) VALUES ($1,$2) RETURNING *`, [body.code ?? null, body.name],
  );
  await audit(auth.q, auth.userId, 'subject_created', 'subject', rows[0].id, body, req.ip);
  res.status(201).json({ subject: rows[0] });
}));

// ── Class-subject links ────────────────────────────────────────────────────
router.get('/class-subjects', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const classId = req.query.classId ? String(req.query.classId) : null;
  const { rows } = await auth.q(
    `SELECT cs.id, cs.class_id, cs.subject_id, s.name AS subject_name, s.code AS subject_code
     FROM class_subjects cs JOIN subjects s ON s.id = cs.subject_id
     WHERE ($1::uuid IS NULL OR cs.class_id = $1) ORDER BY s.name`,
    [classId],
  );
  res.json({ classSubjects: rows });
}));

router.post('/class-subjects', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ classId: z.string().uuid(), subjectId: z.string().uuid() }), req.body);
  const { rows } = await auth.q(
    `INSERT INTO class_subjects (class_id, subject_id) VALUES ($1,$2)
     ON CONFLICT (class_id, subject_id) DO NOTHING RETURNING *`,
    [body.classId, body.subjectId],
  );
  res.status(201).json({ classSubject: rows[0] ?? null });
}));

router.delete('/class-subjects/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`DELETE FROM class_subjects WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

// ── Teacher assignments ────────────────────────────────────────────────────
const assignSchema = z.object({
  teacherId: z.string().uuid(),
  classId: z.string().uuid(),
  subjectId: z.string().uuid().nullable().optional(),
  academicYearId: z.string().uuid().nullable().optional(),
  isClassTeacher: z.boolean().optional(),
});

router.get('/assignments', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  // Teachers see only their own assignments; admins see all.
  const filterTeacher = auth.role === 'teacher' ? auth.userId : (req.query.teacherId ? String(req.query.teacherId) : null);
  const yearId = req.query.yearId ? String(req.query.yearId) : null;
  const { rows } = await auth.q(
    `SELECT ta.*, u.full_name AS teacher_name, c.name AS class_name, s.name AS subject_name, y.name AS year_name
     FROM teacher_assignments ta
     JOIN users u ON u.id = ta.teacher_id
     JOIN classes c ON c.id = ta.class_id
     LEFT JOIN subjects s ON s.id = ta.subject_id
     LEFT JOIN academic_years y ON y.id = ta.academic_year_id
     WHERE ($1::uuid IS NULL OR ta.teacher_id = $1)
       AND ($2::uuid IS NULL OR ta.academic_year_id = $2 OR ta.academic_year_id IS NULL)
     ORDER BY c.seq, s.name`,
    [filterTeacher, yearId],
  );
  res.json({ assignments: rows });
}));

router.post('/assignments', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(assignSchema, req.body);
  const { rows: t } = await auth.q(`SELECT 1 FROM users WHERE id = $1 AND role = 'teacher'`, [body.teacherId]);
  if (!t[0]) throw bad('User is not a teacher');
  const { rows } = await auth.q(
    `INSERT INTO teacher_assignments (teacher_id, class_id, subject_id, academic_year_id, is_class_teacher)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (teacher_id, class_id, subject_id, academic_year_id)
     DO UPDATE SET is_class_teacher = EXCLUDED.is_class_teacher
     RETURNING *`,
    [body.teacherId, body.classId, body.subjectId ?? null, body.academicYearId ?? null, body.isClassTeacher ?? false],
  );
  await audit(auth.q, auth.userId, 'teacher_assigned', 'teacher_assignment', rows[0].id, body, req.ip);
  res.status(201).json({ assignment: rows[0] });
}));

router.delete('/assignments/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`DELETE FROM teacher_assignments WHERE id = $1`, [req.params.id]);
  await audit(auth.q, auth.userId, 'teacher_unassigned', 'teacher_assignment', req.params.id, null, req.ip);
  res.json({ ok: true });
}));

/** Helper shared with other modules: classes a teacher is assigned to. */
export async function teacherClassFilter(auth: AuthedRequest['auth']): Promise<string[] | null> {
  if (auth.role !== 'teacher') return null; // admins/students handled separately
  const { rows } = await auth.q(`SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = $1`, [auth.userId]);
  return rows.map((r: any) => r.class_id);
}

export default router;
