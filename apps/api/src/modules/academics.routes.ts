/**
 * Academic structure module: academic years, terms, classes, streams,
 * subjects, class-subject links, teacher assignments and timetable slots.
 * Administrators configure everything; teachers/students get read views.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, parseBody, audit, asDate, parseIntParam } from '../utils/http.js';
import { SCHOOL_LEVELS, SUBJECT_CATALOGUE, allCatalogueSubjects } from '../data/sierraLeone.js';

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
  // Idempotent: the standard structure may already contain this class name.
  const existing = (await auth.q(`SELECT * FROM classes WHERE name = $1`, [body.name])).rows[0];
  if (existing) { res.json({ class: existing }); return; }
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
       next_class_id = $4 WHERE id = $5 RETURNING *`,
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

// ── Rooms ──────────────────────────────────────────────────────────────────
// PS/JSS rooms belong to a class (Room A, Room B). SSS rooms belong to a
// stream (Science/Commerce/Art), each stream with its own Room A and Room B.

const roomSelect = `
  SELECT r.id, r.class_id, r.stream_id, r.name, r.created_at,
         c.name AS class_name, c.level, st.name AS stream_name
  FROM rooms r JOIN classes c ON c.id = r.class_id
  LEFT JOIN streams st ON st.id = r.stream_id`;

router.get('/rooms', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const classId = req.query.classId ? String(req.query.classId) : null;
  const { rows } = await auth.q(
    `${roomSelect} WHERE ($1::uuid IS NULL OR r.class_id = $1)
     ORDER BY c.seq, st.name NULLS FIRST, r.name`, [classId],
  );
  res.json({ rooms: rows });
}));

router.post('/rooms', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    classId: z.string().uuid(),
    streamId: z.string().uuid().nullable().optional(),
    name: z.string().min(1).max(40),
  }), req.body);
  const cls = (await auth.q(`SELECT id FROM classes WHERE id = $1`, [body.classId])).rows[0];
  if (!cls) throw notFound('Class not found');
  if (body.streamId) {
    const st = (await auth.q(`SELECT id FROM streams WHERE id = $1 AND class_id = $2`, [body.streamId, body.classId])).rows[0];
    if (!st) throw bad('Stream does not belong to this class');
  }
  try {
    const { rows } = await auth.q(
      `INSERT INTO rooms (class_id, stream_id, name) VALUES ($1,$2,$3) RETURNING *`,
      [body.classId, body.streamId ?? null, body.name],
    );
    res.status(201).json({ room: rows[0] });
  } catch (e: any) {
    if (e.code === '23505') throw bad('A room with that name already exists here');
    throw e;
  }
}));

router.delete('/rooms/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const room = (await auth.q(`SELECT class_id, stream_id FROM rooms WHERE id = $1`, [req.params.id])).rows[0];
  if (!room) throw notFound('Room not found');
  const scope = room.stream_id
    ? await auth.q(`SELECT COUNT(*)::int AS n FROM rooms WHERE stream_id = $1`, [room.stream_id])
    : await auth.q(`SELECT COUNT(*)::int AS n FROM rooms WHERE class_id = $1 AND stream_id IS NULL`, [room.class_id]);
  if (scope.rows[0].n <= 2) throw bad('Every class and stream must keep at least two rooms');
  await auth.q(`DELETE FROM rooms WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

/** Ensure every PS/JSS class and every SSS stream has at least Room A and Room B. */
router.post('/rooms/seed', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`
    INSERT INTO streams (class_id, name)
    SELECT c.id, s.name FROM classes c
    CROSS JOIN (VALUES ('Science'), ('Commerce'), ('Art')) AS s(name)
    WHERE c.level = 'sss' ON CONFLICT (class_id, name) DO NOTHING`);
  const a = await auth.q(`
    INSERT INTO rooms (class_id, name)
    SELECT c.id, r.name FROM classes c CROSS JOIN (VALUES ('Room A'), ('Room B')) AS r(name)
    WHERE c.level IN ('primary','jss') ON CONFLICT DO NOTHING`);
  const b = await auth.q(`
    INSERT INTO rooms (class_id, stream_id, name)
    SELECT st.class_id, st.id, r.name FROM streams st
    JOIN classes c ON c.id = st.class_id AND c.level = 'sss'
    CROSS JOIN (VALUES ('Room A'), ('Room B')) AS r(name)
    WHERE st.name IN ('Science','Commerce','Art') ON CONFLICT DO NOTHING`);
  const created = (a.rowCount ?? 0) + (b.rowCount ?? 0);
  await audit(auth.q, auth.userId, 'rooms_seeded', 'room', null, { created }, req.ip);
  res.json({ created });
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

// ── Sierra Leone reference structure & subject catalogue ──────────────────
const LEVEL_ENUM = z.enum(['primary', 'jss', 'sss']);

/** Canonical 6+3+3 class structure and the starter subject catalogue. */
router.get('/reference', ah(async (_req, res) => {
  res.json({
    levels: SCHOOL_LEVELS.map((l) => ({
      ...l,
      classCount: l.classes.length,
      subjectCount: SUBJECT_CATALOGUE[l.value].length,
    })),
    subjects: SUBJECT_CATALOGUE,
    defaultRooms: ['Room A', 'Room B'],
    streamsByLevel: { primary: [], jss: [], sss: ['Science', 'Commerce', 'Art'] },
  });
}));

/**
 * Create any missing standard classes (PS Class 1–6, JSS 1–3, SSS 1–3) and
 * wire the promotion chain. Idempotent — existing classes are never renamed.
 */
router.post('/classes/seed', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ levels: z.array(LEVEL_ENUM).optional() }), req.body ?? {});
  const levels = body.levels ?? SCHOOL_LEVELS.map((l) => l.value);

  const ids = new Map<string, string>();
  for (const row of (await auth.q(`SELECT id, name FROM classes`)).rows) {
    ids.set(String(row.name).trim().toLowerCase(), row.id);
  }

  let created = 0;
  for (const level of levels) {
    const def = SCHOOL_LEVELS.find((l) => l.value === level)!;
    for (const [i, name] of def.classes.entries()) {
      const key = name.toLowerCase();
      if (ids.has(key)) continue;
      const ins = await auth.q(
        `INSERT INTO classes (name, level, seq) VALUES ($1,$2,$3)
         ON CONFLICT (name) DO NOTHING RETURNING id`, [name, level, i + 1],
      );
      if (ins.rows[0]) { ids.set(key, ins.rows[0].id); created += 1; }
    }
    for (let i = 0; i < def.classes.length - 1; i += 1) {
      const from = ids.get(def.classes[i].toLowerCase());
      const to = ids.get(def.classes[i + 1].toLowerCase());
      if (!from || !to) continue;
      await auth.q(`UPDATE classes SET next_class_id = $1 WHERE id = $2 AND next_class_id IS DISTINCT FROM $1`, [to, from]);
    }
  }

  await audit(auth.q, auth.userId, 'class_structure_seeded', 'class', null, { levels, created }, req.ip);
  res.json({ created, levels });
}));

/**
 * Add the catalogue subjects that the school does not have yet, and (unless
 * told otherwise) attach each level's subjects to that level's classes.
 * Idempotent — matching on subject code never duplicates an existing subject.
 */
router.post('/subjects/seed', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    levels: z.array(LEVEL_ENUM).optional(),
    linkClasses: z.boolean().optional(),
  }), req.body ?? {});
  const levels = body.levels ?? SCHOOL_LEVELS.map((l) => l.value);

  let added = 0;
  const subjectIds = new Map<string, string>();
  for (const s of allCatalogueSubjects()) {
    let id: string | undefined = (await auth.q(`SELECT id FROM subjects WHERE code = $1`, [s.code])).rows[0]?.id;
    if (!id) {
      const ins = await auth.q(
        `INSERT INTO subjects (code, name) VALUES ($1,$2) ON CONFLICT (code) DO NOTHING RETURNING id`,
        [s.code, s.name],
      );
      if (ins.rows[0]) { id = ins.rows[0].id; added += 1; }
      else id = (await auth.q(`SELECT id FROM subjects WHERE code = $1`, [s.code])).rows[0]?.id;
    }
    if (id) subjectIds.set(s.code, id);
  }

  let linked = 0;
  if (body.linkClasses !== false) {
    for (const level of levels) {
      const classes = (await auth.q(`SELECT id FROM classes WHERE level = $1`, [level])).rows;
      for (const cls of classes) {
        for (const s of SUBJECT_CATALOGUE[level]) {
          const sid = subjectIds.get(s.code);
          if (!sid) continue;
          const r = await auth.q(
            `INSERT INTO class_subjects (class_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
            [cls.id, sid],
          );
          linked += r.rowCount ?? 0;
        }
      }
    }
  }

  await audit(auth.q, auth.userId, 'subject_catalogue_seeded', 'subject', null, { levels, added, linked }, req.ip);
  res.json({ added, linked, levels });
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
