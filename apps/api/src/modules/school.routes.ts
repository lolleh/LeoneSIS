/**
 * School settings, timetable and role dashboards.
 */
import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, parseBody, parseIntParam } from '../utils/http.js';
import { cq } from '../db/central.js';
import { config } from '../config.js';

const router = Router();
router.use(authenticate);

// ── Settings ───────────────────────────────────────────────────────────────
router.get('/settings', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT key, value FROM settings`);
  const map = Object.fromEntries(rows.map((r: any) => [r.key, r.value]));
  res.json({ settings: map });
}));

router.put('/settings', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.record(z.string().max(60), z.any()), req.body);
  for (const [k, v] of Object.entries(body)) {
    await auth.q(
      `INSERT INTO settings (key, value) VALUES ($1,$2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [k, JSON.stringify(v)],
    );
  }
  res.json({ ok: true });
}));

// ── Timetable ──────────────────────────────────────────────────────────────
router.get('/timetable', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const classId = req.query.classId ? String(req.query.classId) : null;
  // Students see their own class; teachers see slots they teach; parents see child's class
  const { rows } = await auth.q(
    `SELECT t.id, t.day_of_week, t.start_time, t.end_time, t.room,
            s.name AS subject_name, u.full_name AS teacher_name, c.name AS class_name,
            t.class_id, t.subject_id, t.teacher_id
     FROM timetable_slots t
     LEFT JOIN subjects s ON s.id = t.subject_id
     LEFT JOIN users u ON u.id = t.teacher_id
     LEFT JOIN classes c ON c.id = t.class_id
     WHERE ($1::uuid IS NULL OR t.class_id = $1)
     ORDER BY t.day_of_week, t.start_time`,
    [classId],
  );
  let scoped = rows;
  if (auth.role === 'teacher') scoped = rows.filter((r: any) => r.teacher_id === auth.userId || Boolean(classId));
  res.json({ slots: scoped });
}));

router.post('/timetable', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    classId: z.string().uuid(),
    streamId: z.string().uuid().nullable().optional(),
    subjectId: z.string().uuid().nullable().optional(),
    teacherId: z.string().uuid().nullable().optional(),
    dayOfWeek: z.number().int().min(1).max(5),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    room: z.string().max(40).optional(),
  }), req.body);
  if (body.endTime <= body.startTime) throw bad('End time must be after start time');
  // Prevent teacher double-booking
  if (body.teacherId) {
    const { rows: clash } = await auth.q(
      `SELECT 1 FROM timetable_slots WHERE teacher_id = $1 AND day_of_week = $2
       AND NOT (end_time <= $3 OR start_time >= $4)`,
      [body.teacherId, body.dayOfWeek, body.startTime, body.endTime],
    );
    if (clash[0]) throw bad('Teacher already has a lesson in that time slot');
  }
  const { rows } = await auth.q(
    `INSERT INTO timetable_slots (class_id, stream_id, subject_id, teacher_id, day_of_week, start_time, end_time, room)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [body.classId, body.streamId ?? null, body.subjectId ?? null, body.teacherId ?? null,
     body.dayOfWeek, body.startTime, body.endTime, body.room ?? null],
  );
  res.status(201).json({ slot: rows[0] });
}));

router.delete('/timetable/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`DELETE FROM timetable_slots WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

// ── School calendar ────────────────────────────────────────────────────────
router.get('/calendar', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const from = String(req.query.from ?? '');
  const to = String(req.query.to ?? '');
  const { rows } = await auth.q(
    `SELECT id, title, event_type, start_date, end_date, description
     FROM calendar_events
     WHERE ($1 = '' OR start_date >= $1::date) AND ($2 = '' OR COALESCE(end_date, start_date) <= $2::date)
     ORDER BY start_date LIMIT 300`,
    [from, to],
  );
  res.json({ events: rows });
}));

router.post('/calendar', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    title: z.string().min(2).max(120),
    eventType: z.enum(['holiday', 'exam', 'meeting', 'event', 'deadline']).default('event'),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    description: z.string().max(1000).optional(),
  }), req.body);
  if (body.endDate && body.endDate < body.startDate) throw bad('End date must be on or after the start date');
  const { rows } = await auth.q(
    `INSERT INTO calendar_events (title, event_type, start_date, end_date, description, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [body.title, body.eventType, body.startDate, body.endDate ?? null, body.description ?? null, auth.userId],
  );
  res.status(201).json({ event: rows[0] });
}));

router.delete('/calendar/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`DELETE FROM calendar_events WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

// ── School logo upload ─────────────────────────────────────────────────────
const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = path.join(config.uploads.dir, 'logos');
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const auth = (req as AuthedRequest).auth;
      const ext = (path.extname(file.originalname) || '.png').toLowerCase().slice(0, 6);
      cb(null, `${auth.schoolCode}${ext}`);
    },
  }),
  limits: { fileSize: config.uploads.maxImageBytes },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

router.post('/logo', requireRole('admin'), logoUpload.single('logo'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const file = req.file;
  if (!file) throw bad('Attach an image file named "logo"');
  const logoPath = `logos/${file.filename}`;
  await cq(`UPDATE schools SET logo_path = $1, updated_at = now() WHERE id = $2`, [logoPath, auth.schoolId]);
  res.json({ ok: true, logoPath });
}));

router.delete('/logo', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await cq(`UPDATE schools SET logo_path = NULL, updated_at = now() WHERE id = $1`, [auth.schoolId]);
  res.json({ ok: true });
}));

// ── Dashboards ────────────────────────────────────────────────────────────
router.get('/dashboard', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const today = new Date().toISOString().slice(0, 10);

  if (auth.role === 'admin') {
    const [students, teachers, parents, classes, attendanceToday, pending, enrolByClass, absTrend, announcements] = await Promise.all([
      auth.q(`SELECT COUNT(*)::int AS n FROM students WHERE status='active'`),
      auth.q(`SELECT COUNT(*)::int AS n FROM users WHERE role='teacher' AND status='active'`),
      auth.q(`SELECT COUNT(*)::int AS n FROM guardians`),
      auth.q(`SELECT COUNT(*)::int AS n FROM classes`),
      auth.q(`SELECT status, COUNT(*)::int AS n FROM attendance WHERE attendance_date = $1 GROUP BY status`, [today]),
      auth.q(`SELECT COUNT(*)::int AS n FROM results WHERE status='submitted'`),
      auth.q(`SELECT c.name, COUNT(s.id)::int AS n FROM classes c LEFT JOIN students s ON s.class_id=c.id AND s.status='active' GROUP BY c.id ORDER BY c.seq`),
      auth.q(`SELECT attendance_date::date AS d, ROUND(100.0*COUNT(*) FILTER (WHERE status='present')/GREATEST(COUNT(*),1),1) AS pct
              FROM attendance WHERE attendance_date >= CURRENT_DATE - INTERVAL '30 days' GROUP BY attendance_date ORDER BY d`),
      auth.q(`SELECT id, title, created_at FROM announcements ORDER BY created_at DESC LIMIT 5`),
    ]);
    res.json({
      role: 'admin',
      totals: { students: students.rows[0].n, teachers: teachers.rows[0].n, parents: parents.rows[0].n, classes: classes.rows[0].n },
      attendanceToday: attendanceToday.rows,
      pendingResults: pending.rows[0].n,
      enrolmentByClass: enrolByClass.rows,
      attendanceTrend: absTrend.rows,
      announcements: announcements.rows,
    });
    return;
  }

  if (auth.role === 'teacher') {
    const [assignments, pendingAttendance, pendingResults, recentMsgs] = await Promise.all([
      auth.q(`SELECT ta.id, c.name AS class_name, s.name AS subject_name, ta.is_class_teacher
              FROM teacher_assignments ta JOIN classes c ON c.id=ta.class_id LEFT JOIN subjects s ON s.id=ta.subject_id
              WHERE ta.teacher_id=$1 ORDER BY c.seq, s.name`, [auth.userId]),
      auth.q(`SELECT c.id, c.name, (SELECT COUNT(*)::int FROM students s WHERE s.class_id=c.id AND s.status='active') AS students
              FROM teacher_assignments ta JOIN classes c ON c.id=ta.class_id
              WHERE ta.teacher_id=$1
              AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.class_id=c.id AND a.attendance_date=CURRENT_DATE)
              GROUP BY c.id, c.name`, [auth.userId]),
      auth.q(`SELECT COUNT(*)::int AS n FROM results WHERE entered_by=$1 AND status='draft'`, [auth.userId]),
      auth.q(`SELECT COUNT(*)::int AS n FROM conversation_participants cp
              JOIN conversations c ON c.id=cp.conversation_id
              WHERE cp.user_id=$1 AND c.updated_at > now() - interval '7 days'`, [auth.userId]),
    ]);
    res.json({
      role: 'teacher',
      assignments: assignments.rows,
      attendancePending: pendingAttendance.rows,
      draftResults: pendingResults.rows[0].n,
      recentConversations: recentMsgs.rows[0].n,
    });
    return;
  }

  if (auth.role === 'student') {
    const { rows: me } = await auth.q(`SELECT id, class_id FROM students WHERE user_id = $1`, [auth.userId]);
    const student = me[0];
    if (!student) { res.json({ role: 'student', student: null }); return; }
    const [counts, grades, announcements, timetable] = await Promise.all([
      auth.q(`SELECT status, COUNT(*)::int AS n FROM attendance WHERE student_id=$1 GROUP BY status`, [student.id]),
      auth.q(`SELECT r.score, d.name, d.max_marks, s.name AS subject, r.published_at
              FROM results r JOIN assessment_definitions d ON d.id=r.assessment_id LEFT JOIN subjects s ON s.id=d.subject_id
              WHERE r.student_id=$1 AND r.status='published' ORDER BY r.published_at DESC LIMIT 8`, [student.id]),
      auth.q(`SELECT id, title, body, created_at FROM announcements
              WHERE audience IN ('all','students') OR (audience='class' AND class_id=$1)
              ORDER BY created_at DESC LIMIT 5`, [student.class_id]),
      auth.q(`SELECT t.day_of_week, t.start_time, t.end_time, s.name AS subject, u.full_name AS teacher, t.room
              FROM timetable_slots t LEFT JOIN subjects s ON s.id=t.subject_id LEFT JOIN users u ON u.id=t.teacher_id
              WHERE t.class_id=$1 ORDER BY t.day_of_week, t.start_time`, [student.class_id]),
    ]);
    const total = counts.rows.reduce((a: any, r: any) => a + r.n, 0);
    const present = counts.rows.find((r: any) => r.status === 'present')?.n ?? 0;
    res.json({
      role: 'student',
      student,
      attendance: { counts: counts.rows, pct: total ? Math.round((present / total) * 1000) / 10 : null },
      recentGrades: grades.rows,
      announcements: announcements.rows,
      timetable: timetable.rows,
    });
    return;
  }

  // parent
  const { rows: children } = await auth.q(
    `SELECT s.id, s.admission_no, s.first_name, s.last_name, s.photo_path, c.name AS class_name
     FROM guardians g JOIN guardian_students gs ON gs.guardian_id=g.id
     JOIN students s ON s.id=gs.student_id LEFT JOIN classes c ON c.id=s.class_id
     WHERE g.user_id=$1 AND s.status='active' ORDER BY s.first_name`, [auth.userId],
  );
  const perChild = [];
  for (const child of children) {
    const [att, grades] = await Promise.all([
      auth.q(`SELECT status, COUNT(*)::int AS n FROM attendance WHERE student_id=$1 GROUP BY status`, [child.id]),
      auth.q(`SELECT r.score, d.name, d.max_marks, s.name AS subject, r.published_at
              FROM results r JOIN assessment_definitions d ON d.id=r.assessment_id LEFT JOIN subjects s ON s.id=d.subject_id
              WHERE r.student_id=$1 AND r.status='published' ORDER BY r.published_at DESC LIMIT 5`, [child.id]),
    ]);
    const total = att.rows.reduce((a: any, r: any) => a + r.n, 0);
    const present = att.rows.find((r: any) => r.status === 'present')?.n ?? 0;
    perChild.push({ ...child, attendance: { counts: att.rows, pct: total ? Math.round((present / total) * 1000) / 10 : null }, recentGrades: grades.rows });
  }
  const [announcements, unread] = await Promise.all([
    auth.q(`SELECT id, title, created_at FROM announcements WHERE audience IN ('all','parents') ORDER BY created_at DESC LIMIT 5`),
    auth.q(`SELECT COUNT(*)::int AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL`, [auth.userId]),
  ]);

  // A parent with several children can ask to see one at a time. Without a
  // valid studentId the full list is returned (backwards compatible).
  const requested = typeof req.query.studentId === 'string' ? req.query.studentId : null;
  const selectedStudentId = requested && perChild.some((c: any) => c.id === requested) ? requested : null;
  const visibleChildren = selectedStudentId ? perChild.filter((c: any) => c.id === selectedStudentId) : perChild;
  const allChildren = perChild.map((c: any) => ({
    id: c.id, first_name: c.first_name, last_name: c.last_name,
    admission_no: c.admission_no, class_name: c.class_name,
  }));

  res.json({
    role: 'parent',
    children: visibleChildren,
    selectedStudentId,
    allChildren,
    announcements: announcements.rows,
    unreadNotifications: unread.rows[0].n,
  });
}));

export default router;
