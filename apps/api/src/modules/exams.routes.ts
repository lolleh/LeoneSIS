/**
 * Examination & grade management.
 * Admins configure assessment categories (type, max marks, weight), grade
 * boundaries, review/approve submitted results and publish them.
 * Teachers enter scores (draft -> submit). Students/parents only see
 * published results. Includes report cards with teacher/head comments.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, forbidden, parseBody, audit } from '../utils/http.js';
import { withTenantTx } from '../db/tenant.js';

const router = Router();
router.use(authenticate);

// ── Assessment definitions (configure per term) ────────────────────────────
const defSchema = z.object({
  termId: z.string().uuid(),
  name: z.string().min(2).max(60),
  type: z.enum(['test', 'ca', 'assignment', 'midterm', 'exam', 'mock', 'external']),
  maxMarks: z.number().positive().max(1000),
  weight: z.number().min(0).max(100),
  subjectId: z.string().uuid().nullable().optional(),
  classId: z.string().uuid().nullable().optional(),
});

router.get('/definitions', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const termId = req.query.termId ? String(req.query.termId) : null;
  const { rows } = await auth.q(
    `SELECT d.*, s.name AS subject_name, c.name AS class_name
     FROM assessment_definitions d
     LEFT JOIN subjects s ON s.id = d.subject_id
     LEFT JOIN classes c ON c.id = d.class_id
     WHERE ($1::uuid IS NULL OR d.term_id = $1)
     ORDER BY d.created_at DESC`,
    [termId],
  );
  res.json({ definitions: rows });
}));

router.post('/definitions', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(defSchema, req.body);
  const { rows } = await auth.q(
    `INSERT INTO assessment_definitions (term_id, name, type, max_marks, weight, subject_id, class_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [body.termId, body.name, body.type, body.maxMarks, body.weight, body.subjectId ?? null, body.classId ?? null, auth.userId],
  );
  await audit(auth.q, auth.userId, 'assessment_defined', 'assessment_definition', rows[0].id, body, req.ip);
  res.status(201).json({ definition: rows[0] });
}));

router.delete('/definitions/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`DELETE FROM assessment_definitions WHERE id = $1`, [req.params.id]);
  await audit(auth.q, auth.userId, 'assessment_deleted', 'assessment_definition', req.params.id, null, req.ip);
  res.json({ ok: true });
}));

// ── Grade boundaries (grading scale) ───────────────────────────────────────
router.get('/grade-boundaries', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT * FROM grade_boundaries ORDER BY seq`);
  res.json({ boundaries: rows });
}));

router.put('/grade-boundaries', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    boundaries: z.array(z.object({
      grade: z.string().min(1).max(4),
      minPct: z.number().min(0).max(100),
      maxPct: z.number().min(0).max(100),
      points: z.number().int().min(0).max(9).optional(),
      remark: z.string().max(60).optional(),
    })).max(12),
  }), req.body);
  await withTenantTx(auth.dbName, async (client) => {
    await client.query(`DELETE FROM grade_boundaries`);
    for (const [i, b] of body.boundaries.entries()) {
      await client.query(
        `INSERT INTO grade_boundaries (grade, min_pct, max_pct, points, remark, seq) VALUES ($1,$2,$3,$4,$5,$6)`,
        [b.grade, b.minPct, b.maxPct, b.points ?? null, b.remark ?? null, i + 1],
      );
    }
  });
  await audit(auth.q, auth.userId, 'grading_scale_updated', 'grade_boundary', null, { count: body.boundaries.length }, req.ip);
  res.json({ ok: true });
}));

// ── Result entry sheet ─────────────────────────────────────────────────────
router.get('/sheets/:assessmentId', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows: defs } = await auth.q(
    `SELECT d.*, t.name AS term_name FROM assessment_definitions d JOIN terms t ON t.id = d.term_id WHERE d.id = $1`,
    [req.params.assessmentId],
  );
  const def = defs[0];
  if (!def) throw notFound('Assessment not found');

  let classId: string | null = def.class_id;
  if (auth.role === 'teacher') {
    // teacher must be assigned to the class (or subject school-wide)
    const { rows: a } = await auth.q(
      `SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2
       AND (subject_id IS NULL OR subject_id = $3)`,
      [auth.userId, def.class_id, def.subject_id],
    );
    if (!a[0]) throw forbidden('Not your class/subject');
  }

  const students = await auth.q(
    `SELECT s.id, s.admission_no, s.first_name, s.last_name
     FROM students s WHERE s.class_id = $1 AND s.status = 'active' ORDER BY s.last_name`,
    [classId],
  );
  const results = await auth.q(
    `SELECT student_id, score, status, comment FROM results WHERE assessment_id = $1`,
    [def.id],
  );
  const rmap = Object.fromEntries(results.rows.map((r: any) => [r.student_id, r]));
  res.json({
    definition: { ...def, term_name: defs[0].term_name },
    students: students.rows.map((s: any) => ({ ...s, result: rmap[s.id] ?? null })),
  });
}));

// ── Enter scores (draft or submit) ────────────────────────────────────────
const entrySchema = z.object({
  assessmentId: z.string().uuid(),
  scores: z.array(z.object({
    studentId: z.string().uuid(),
    score: z.number().min(0).max(1000).nullable(),
    comment: z.string().max(240).optional(),
  })).min(1).max(200),
  action: z.enum(['draft', 'submit']).default('draft'),
});

router.post('/entries', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(entrySchema, req.body);
  const { rows: defs } = await auth.q(
    `SELECT id, class_id, subject_id, max_marks FROM assessment_definitions WHERE id = $1`,
    [body.assessmentId],
  );
  const def = defs[0];
  if (!def) throw notFound('Assessment not found');
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(
      `SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2 AND (subject_id IS NULL OR subject_id = $3)`,
      [auth.userId, def.class_id, def.subject_id],
    );
    if (!a[0]) throw forbidden('Not your class/subject');
  }
  for (const s of body.scores) {
    if (s.score !== null && s.score > Number(def.max_marks)) {
      throw bad(`Score ${s.score} exceeds max marks ${def.max_marks}`);
    }
  }

  const status = body.action === 'submit' ? 'submitted' : 'draft';
  await withTenantTx(auth.dbName, async (client) => {
    for (const s of body.scores) {
      await client.query(
        `INSERT INTO results (assessment_id, student_id, score, status, comment, entered_by, submitted_at)
         VALUES ($1,$2,$3,$4::result_status,$5,$6,CASE WHEN $4::text = 'submitted' THEN now() ELSE NULL END)
         ON CONFLICT (assessment_id, student_id) DO UPDATE SET
           score = EXCLUDED.score, comment = EXCLUDED.comment, status = EXCLUDED.status,
           entered_by = EXCLUDED.entered_by, submitted_at = EXCLUDED.submitted_at, updated_at = now()`,
        [body.assessmentId, s.studentId, s.score, status, s.comment ?? null, auth.userId],
      );
    }
  });
  await audit(auth.q, auth.userId, `results_${body.action}`, 'assessment_definition', body.assessmentId,
    { scores: body.scores.length }, req.ip);
  res.status(201).json({ ok: true, status });
}));

// ── Admin: pending submissions / approve / publish ────────────────────────
router.get('/pending', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(
    `SELECT d.id, d.name, d.type, d.max_marks, d.weight, s.name AS subject_name, c.name AS class_name,
            t.name AS term_name, COUNT(r.id) FILTER (WHERE r.status='submitted')::int AS pending_count,
            COUNT(r.id)::int AS total_entries, MIN(r.submitted_at) AS submitted_at
     FROM assessment_definitions d
     LEFT JOIN subjects s ON s.id = d.subject_id
     LEFT JOIN classes c ON c.id = d.class_id
     LEFT JOIN terms t ON t.id = d.term_id
     LEFT JOIN results r ON r.assessment_id = d.id
     GROUP BY d.id, s.name, c.name, t.name HAVING COUNT(r.id) FILTER (WHERE r.status='submitted') > 0
     ORDER BY MIN(r.submitted_at) DESC LIMIT 50`,
  );
  res.json({ pending: rows });
}));

router.post('/definitions/:id/approve', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ action: z.enum(['approve', 'reject']) }), req.body);
  if (body.action === 'approve') {
    const { rowCount } = await auth.q(
      `UPDATE results SET status = 'approved', approved_by = $1, approved_at = now()
       WHERE assessment_id = $2 AND status = 'submitted'`,
      [auth.userId, req.params.id],
    );
    await audit(auth.q, auth.userId, 'results_approved', 'assessment_definition', req.params.id, { count: rowCount }, req.ip);
    res.json({ ok: true, approved: rowCount });
  } else {
    const { rowCount } = await auth.q(
      `UPDATE results SET status = 'draft', approved_by = NULL, approved_at = NULL
       WHERE assessment_id = $1 AND status = 'submitted'`,
      [req.params.id],
    );
    await audit(auth.q, auth.userId, 'results_rejected', 'assessment_definition', req.params.id, { count: rowCount }, req.ip);
    res.json({ ok: true, returnedToDraft: rowCount });
  }
}));

router.post('/definitions/:id/publish', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rowCount } = await auth.q(
    `UPDATE results SET status = 'published', published_at = now()
     WHERE assessment_id = $1 AND status = 'approved'`,
    [req.params.id],
  );
  if (!rowCount) throw bad('No approved results to publish for this assessment');
  await audit(auth.q, auth.userId, 'results_published', 'assessment_definition', req.params.id, { count: rowCount }, req.ip);
  res.json({ ok: true, published: rowCount });
}));

// ── Published results for a student (students/parents/admin) ───────────────
async function assertStudentAccess(auth: AuthedRequest['auth'], studentId: string): Promise<void> {
  if (auth.role === 'admin') return;
  if (auth.role === 'student') {
    const { rows: own } = await auth.q(`SELECT 1 FROM students WHERE id = $1 AND user_id = $2`, [studentId, auth.userId]);
    if (!own[0]) throw forbidden('You can only view your own results');
    return;
  }
  if (auth.role === 'parent') {
    const { rows: own } = await auth.q(
      `SELECT 1 FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id
       WHERE gs.student_id = $1 AND g.user_id = $2`, [studentId, auth.userId],
    );
    if (!own[0]) throw forbidden('Not your child');
    return;
  }
  throw forbidden('Teachers view results via class sheets');
}

router.get('/student/:studentId', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await assertStudentAccess(auth, req.params.studentId);
  const termId = req.query.termId ? String(req.query.termId) : null;
  const { rows } = await auth.q(
    `SELECT r.score, r.published_at, d.name AS assessment_name, d.type, d.max_marks, d.weight,
            s.name AS subject_name, t.name AS term_name
     FROM results r
     JOIN assessment_definitions d ON d.id = r.assessment_id
     LEFT JOIN subjects s ON s.id = d.subject_id
     JOIN terms t ON t.id = d.term_id
     WHERE r.student_id = $1 AND r.status = 'published'
       AND ($2::uuid IS NULL OR t.id = $2)
     ORDER BY t.start_date DESC, s.name, d.name`,
    [req.params.studentId, termId],
  );
  res.json({ results: rows });
}));

// ── Report card ────────────────────────────────────────────────────────────
router.get('/report-card/:studentId', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await assertStudentAccess(auth, req.params.studentId);
  const termId = String(req.query.termId ?? '');
  if (!termId) throw bad('termId required');

  const { rows: stu } = await auth.q(
    `SELECT s.*, c.name AS class_name FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = $1`,
    [req.params.studentId],
  );
  const student = stu[0];
  if (!student) throw notFound('Student not found');

  // Published assessment results grouped by subject, weighted to a term %
  const { rows: subj } = await auth.q(
    `SELECT s.id AS subject_id, s.name AS subject_name,
            SUM(r.score * d.weight / 100.0) AS weighted,
            SUM(d.weight) AS weight_total
     FROM results r
     JOIN assessment_definitions d ON d.id = r.assessment_id
     JOIN subjects s ON s.id = d.subject_id
     WHERE r.student_id = $1 AND d.term_id = $2 AND r.status = 'published' AND d.subject_id IS NOT NULL
     GROUP BY s.id ORDER BY s.name`,
    [student.id, termId],
  );

  // Grade boundaries → letter per subject
  const { rows: gb } = await auth.q(`SELECT * FROM grade_boundaries ORDER BY seq`);
  const gradeFor = (pct: number | null) => {
    if (pct === null) return null;
    const b = gb.find((g: any) => pct >= Number(g.min_pct) && pct <= Number(g.max_pct));
    return b ? { grade: b.grade, remark: b.remark, points: b.points } : null;
  };

  const subjects = subj.map((r: any) => {
    const pct = r.weight_total > 0 ? (Number(r.weighted) / Number(r.weight_total)) * 100 : null;
    return { subject: r.subject_name, termScore: pct === null ? null : Math.round(pct * 10) / 10, ...gradeFor(pct) };
  });

  // Ranking within class (if enabled)
  const { rows: settingsRows } = await auth.q(`SELECT value FROM settings WHERE key = 'enable_ranking'`);
  const enableRanking = settingsRows[0]?.value !== false;
  let rank: number | null = null;
  let classAverage: number | null = null;
  if (enableRanking && student.class_id) {
    const { rows: ranks } = await auth.q(
      `WITH totals AS (
         SELECT r.student_id, SUM(r.score * d.weight / 100.0) / NULLIF(SUM(d.weight),0) * 100 AS avg_pct
         FROM results r
         JOIN assessment_definitions d ON d.id = r.assessment_id
         JOIN students s ON s.id = r.student_id
         WHERE s.class_id = $1 AND d.term_id = $2 AND r.status = 'published'
         GROUP BY r.student_id
       )
       SELECT student_id, ROUND(avg_pct::numeric, 1) AS avg_pct,
              RANK() OVER (ORDER BY avg_pct DESC)::int AS rank
       FROM totals`,
      [student.class_id, termId],
    );
    const me = ranks.find((r: any) => r.student_id === student.id);
    if (me) { rank = me.rank; classAverage = me.avg_pct; }
  }

  // Comments
  const { rows: comments } = await auth.q(
    `SELECT rc.*, s.name AS subject_name, u.full_name AS teacher_name
     FROM report_comments rc
     LEFT JOIN subjects s ON s.id = rc.subject_id
     LEFT JOIN users u ON u.id = rc.teacher_id
     WHERE rc.student_id = $1 AND rc.term_id = $2`,
    [student.id, termId],
  );

  const overall = subjects.filter((s: any) => s.termScore !== null);
  const overallAvg = overall.length ? overall.reduce((a: number, s: any) => a + s.termScore, 0) / overall.length : null;

  res.json({
    student: { id: student.id, name: `${student.first_name} ${student.middle_name ?? ''} ${student.last_name}`.replace(/\s+/g, ' ').trim(), admissionNo: student.admission_no, className: student.class_name, photoPath: student.photo_path },
    subjects,
    overallAverage: overallAvg === null ? null : Math.round(overallAvg * 10) / 10,
    grade: gradeFor(overallAvg),
    rank,
    classAverage,
    comments,
  });
}));

// ── Report comments (teachers + headteacher) ───────────────────────────────
router.post('/comments', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    studentId: z.string().uuid(),
    termId: z.string().uuid(),
    subjectId: z.string().uuid().nullable().optional(), // null = headteacher comment
    comment: z.string().min(2).max(500),
  }), req.body);
  await auth.q(
    `INSERT INTO report_comments (student_id, term_id, subject_id, teacher_id, comment)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (student_id, term_id, subject_id) DO UPDATE SET comment = EXCLUDED.comment, teacher_id = EXCLUDED.teacher_id`,
    [body.studentId, body.termId, body.subjectId ?? null, auth.userId, body.comment],
  );
  res.status(201).json({ ok: true });
}));

// ── Class performance summary ──────────────────────────────────────────────
router.get('/class-summary/:classId', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, req.params.classId]);
    if (!a[0]) throw forbidden('Not your class');
  }
  const termId = req.query.termId ? String(req.query.termId) : null;
  const { rows } = await auth.q(
    `WITH totals AS (
       SELECT r.student_id, SUM(r.score * d.weight / 100.0) / NULLIF(SUM(d.weight),0) * 100 AS avg_pct
       FROM results r
       JOIN assessment_definitions d ON d.id = r.assessment_id
       JOIN students s ON s.id = r.student_id
       WHERE s.class_id = $1 AND ($2::uuid IS NULL OR d.term_id = $2) AND r.status IN ('approved','published')
       GROUP BY r.student_id
     )
     SELECT s.first_name, s.last_name, s.admission_no, t.avg_pct,
            RANK() OVER (ORDER BY t.avg_pct DESC)::int AS rank
     FROM totals t JOIN students s ON s.id = t.student_id
     ORDER BY t.avg_pct DESC LIMIT 100`,
    [req.params.classId, termId],
  );
  res.json({ summary: rows });
}));

router.get('/subject-summary/:classId', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, req.params.classId]);
    if (!a[0]) throw forbidden('Not your class');
  }
  const termId = req.query.termId ? String(req.query.termId) : null;
  const { rows } = await auth.q(
    `WITH weighted AS (
       SELECT r.student_id, d.subject_id, r.score * d.weight / 100.0 / NULLIF(d.max_marks,0) * 100 AS w_pct
       FROM results r
       JOIN assessment_definitions d ON d.id = r.assessment_id
       JOIN students s ON s.id = r.student_id
       WHERE s.class_id = $1 AND ($2::uuid IS NULL OR d.term_id = $2) AND r.status IN ('approved','published')
     )
     SELECT sub.id AS subject_id, sub.name AS subject,
            COUNT(DISTINCT w.student_id)::int AS students,
            ROUND(AVG(w.w_pct)::numeric, 1)::float AS avg_pct,
            ROUND(MIN(w.w_pct)::numeric, 1)::float AS min_pct,
            ROUND(MAX(w.w_pct)::numeric, 1)::float AS max_pct,
            COUNT(w.w_pct) FILTER (WHERE w.w_pct >= 80)::int AS grade_a,
            COUNT(w.w_pct) FILTER (WHERE w.w_pct >= 70 AND w.w_pct < 80)::int AS grade_b,
            COUNT(w.w_pct) FILTER (WHERE w.w_pct >= 60 AND w.w_pct < 70)::int AS grade_c,
            COUNT(w.w_pct) FILTER (WHERE w.w_pct >= 50 AND w.w_pct < 60)::int AS grade_d,
            COUNT(w.w_pct) FILTER (WHERE w.w_pct < 50)::int AS grade_f
     FROM weighted w JOIN subjects sub ON sub.id = w.subject_id
     GROUP BY sub.id, sub.name ORDER BY avg_pct DESC`,
    [req.params.classId, termId],
  );
  res.json({ subjects: rows });
}));

export default router;
