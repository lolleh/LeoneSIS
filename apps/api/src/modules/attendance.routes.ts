/**
 * Attendance module: teachers take class attendance (Present/Absent/Late/
 * Excused) per date+session with duplicate prevention; parents get
 * notifications for absent/late marks; dashboards and reports with
 * automatically calculated percentages.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, forbidden, parseBody, audit, parseIntParam } from '../utils/http.js';
import { deliverExternal } from '../utils/notify.js';
import { withTenantTx } from '../db/tenant.js';

const router = Router();
router.use(authenticate);

// ── Roster for taking attendance ───────────────────────────────────────────
router.get('/roster', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const classId = String(req.query.classId ?? '');
  if (!classId) throw bad('classId is required');
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, classId]);
    if (!a[0]) throw forbidden('You are not assigned to this class');
  }
  const date = String(req.query.date ?? new Date().toISOString().slice(0, 10));
  const session = String(req.query.session ?? 'general');

  const [studentsRes, existingRes] = await Promise.all([
    auth.q(
      `SELECT s.id, s.admission_no, s.first_name, s.last_name, s.photo_path, st.name AS stream_name
       FROM students s LEFT JOIN streams st ON st.id = s.stream_id
       WHERE s.class_id = $1 AND s.status = 'active' ORDER BY s.last_name, s.first_name`,
      [classId],
    ),
    auth.q(
      `SELECT student_id, status, note FROM attendance
       WHERE class_id = $1 AND attendance_date = $2 AND session = $3`,
      [classId, date, session],
    ),
  ]);
  const existing = Object.fromEntries(existingRes.rows.map((r: any) => [r.student_id, r]));
  res.json({
    date, session,
    students: studentsRes.rows.map((s: any) => ({ ...s, attendance: existing[s.id] ?? null })),
  });
}));

// ── Submit attendance (upsert per student/date/session; duplicate-safe) ────
const submitSchema = z.object({
  classId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  session: z.string().min(1).max(40).default('general'),
  subjectId: z.string().uuid().nullable().optional(),
  records: z.array(z.object({
    studentId: z.string().uuid(),
    status: z.enum(['present', 'absent', 'late', 'excused']),
    note: z.string().max(240).optional(),
  })).min(1).max(200),
});

router.post('/', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(submitSchema, req.body);
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, body.classId]);
    if (!a[0]) throw forbidden('You are not assigned to this class');
  }

  const result = await withTenantTx(auth.dbName, async (client) => {
    let saved = 0;
    const alerts: Array<{ parentId: string | null; status: string; name: string }> = [];
    for (const r of body.records) {
      const { rows: up } = await client.query(
        `INSERT INTO attendance (student_id, class_id, subject_id, attendance_date, session, status, note, marked_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (student_id, attendance_date, session, subject_id)
         DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, marked_by = EXCLUDED.marked_by, updated_at = now()
         RETURNING id, xmax = 0 AS inserted`,
        [r.studentId, body.classId, body.subjectId ?? null, body.date, body.session, r.status, r.note ?? null, auth.userId],
      );
      saved++;
      // Parent absence/late alerts
      if (r.status === 'absent' || r.status === 'late') {
        const { rows: g } = await client.query(
          `SELECT g.user_id, g.phone, g.email, s.first_name || ' ' || s.last_name AS name FROM guardian_students gs
           JOIN guardians g ON g.id = gs.guardian_id JOIN students s ON s.id = gs.student_id
           WHERE gs.student_id = $1 AND g.user_id IS NOT NULL`,
          [r.studentId],
        );
        for (const p of g) {
          await client.query(
            `INSERT INTO notifications (user_id, type, title, body)
             VALUES ($1, 'absence_alert', $2, $3)`,
            [p.user_id, `${r.status === 'absent' ? 'Absence' : 'Late arrival'} recorded`,
             `${p.name} was marked ${r.status} on ${body.date} (${body.session}).`],
          );
          alerts.push({ parentId: p.user_id, status: r.status, name: p.name });
          // Email/SMS delivery (best-effort, after the DB write)
          deliverExternal({
            phone: p.phone,
            email: p.email,
            title: `${r.status === 'absent' ? 'Absence' : 'Late arrival'} recorded`,
            body: `${p.name} was marked ${r.status} on ${body.date} (${body.session}) at ${auth.school.name}.`,
          }).catch(() => undefined);
        }
      }
    }
    return { saved, alerts: alerts.length };
  });

  await audit(auth.q, auth.userId, 'attendance_submitted', 'class', body.classId,
    { date: body.date, session: body.session, records: body.records.length, edited: false }, req.ip);
  res.status(201).json({ ok: true, saved: result.saved, notificationsSent: result.alerts });
}));

// ── Attendance reports ─────────────────────────────────────────────────────
router.get('/reports/class', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const classId = String(req.query.classId ?? '');
  const from = String(req.query.from ?? '');
  const to = String(req.query.to ?? '');
  if (!classId) throw bad('classId required');
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, classId]);
    if (!a[0]) throw forbidden('Not your class');
  }
  const { rows } = await auth.q(
    `SELECT s.id, s.admission_no, s.first_name, s.last_name,
       COUNT(*) FILTER (WHERE a.status='present')::int AS present,
       COUNT(*) FILTER (WHERE a.status='absent')::int AS absent,
       COUNT(*) FILTER (WHERE a.status='late')::int AS late,
       COUNT(*) FILTER (WHERE a.status='excused')::int AS excused,
       COUNT(a.id)::int AS total,
       CASE WHEN COUNT(a.id) > 0 THEN ROUND(100.0 * COUNT(*) FILTER (WHERE a.status='present') / COUNT(a.id), 1) ELSE NULL END AS pct
     FROM students s
     LEFT JOIN attendance a ON a.student_id = s.id
       AND ($2 = '' OR a.attendance_date >= $2) AND ($3 = '' OR a.attendance_date <= $3)
     WHERE s.class_id = $1 AND s.status = 'active'
     GROUP BY s.id ORDER BY s.last_name`,
    [classId, from, to],
  );
  res.json({ report: rows });
}));

// ── Daily summary (admin dashboard) ────────────────────────────────────────
router.get('/reports/daily', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const date = String(req.query.date ?? new Date().toISOString().slice(0, 10));
  const { rows } = await auth.q(
    `SELECT a.status, COUNT(*)::int AS n FROM attendance a WHERE a.attendance_date = $1 GROUP BY a.status`,
    [date],
  );
  const absentees = await auth.q(
    `SELECT s.id, s.admission_no, s.first_name, s.last_name, s.photo_path, c.name AS class_name, a.status
     FROM attendance a JOIN students s ON s.id = a.student_id LEFT JOIN classes c ON c.id = s.class_id
     WHERE a.attendance_date = $1 AND a.status IN ('absent','late')
     ORDER BY c.seq, s.last_name LIMIT 100`,
    [date],
  );
  res.json({ date, summary: rows, absentees: absentees.rows });
}));

// ── Student's own attendance history (student/parent access) ───────────────
router.get('/student/:studentId', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const studentId = req.params.studentId;

  if (auth.role === 'student') {
    const { rows: own } = await auth.q(`SELECT 1 FROM students WHERE id = $1 AND user_id = $2`, [studentId, auth.userId]);
    if (!own[0]) throw forbidden('You can only view your own attendance');
  } else if (auth.role === 'parent') {
    const { rows: own } = await auth.q(
      `SELECT 1 FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id
       WHERE gs.student_id = $1 AND g.user_id = $2`, [studentId, auth.userId],
    );
    if (!own[0]) throw forbidden('Not your child');
  }

  const limit = parseIntParam(req.query.limit, 'limit', 60, 200);
  const { rows } = await auth.q(
    `SELECT a.attendance_date, a.session, a.status, a.note, c.name AS class_name, s.name AS subject_name
     FROM attendance a
     LEFT JOIN classes c ON c.id = a.class_id
     LEFT JOIN subjects s ON s.id = a.subject_id
     WHERE a.student_id = $1 ORDER BY a.attendance_date DESC LIMIT $2`,
    [studentId, limit],
  );
  const { rows: counts } = await auth.q(
    `SELECT status, COUNT(*)::int AS n FROM attendance WHERE student_id = $1 GROUP BY status`,
    [studentId],
  );
  res.json({ history: rows, counts });
}));

export default router;
