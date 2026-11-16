/**
 * Homework / assignments: teachers post homework for their assigned classes;
 * students see their class's homework, parents their children's.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, forbidden, notFound, parseBody } from '../utils/http.js';

const router = Router();
router.use(authenticate);

/** Teacher scope filter: only classes they are assigned to. */
async function teacherClassFilter(auth: AuthedRequest['auth'], params: unknown[]): Promise<string> {
  const { rows } = await auth.q(`SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = $1`, [auth.userId]);
  const ids = rows.map((r: any) => r.class_id);
  params.push(ids);
  return `AND h.class_id = ANY($${params.length}::uuid[])`;
}

router.get('/', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const params: unknown[] = [];
  let scope = '';
  if (auth.role === 'teacher') {
    scope = await teacherClassFilter(auth, params);
  } else if (auth.role === 'student') {
    params.push(auth.userId);
    scope = `AND h.class_id = (SELECT class_id FROM students WHERE user_id = $${params.length})`;
  } else if (auth.role === 'parent') {
    params.push(auth.userId);
    scope = `AND h.class_id IN (SELECT s.class_id FROM guardians g
                JOIN guardian_students gs ON gs.guardian_id = g.id
                JOIN students s ON s.id = gs.student_id
                WHERE g.user_id = $${params.length} AND s.status = 'active')`;
  }
  const classId = req.query.classId ? String(req.query.classId) : null;
  params.push(classId);
  const { rows } = await auth.q(
    `SELECT h.id, h.title, h.description, h.due_date, h.created_at,
            c.name AS class_name, s.name AS subject_name, u.full_name AS teacher_name
     FROM homework h
     JOIN classes c ON c.id = h.class_id
     LEFT JOIN subjects s ON s.id = h.subject_id
     LEFT JOIN users u ON u.id = h.teacher_id
     WHERE 1=1 ${scope}
       AND ($${params.length}::uuid IS NULL OR h.class_id = $${params.length})
     ORDER BY h.due_date DESC NULLS LAST, h.created_at DESC LIMIT 200`,
    params,
  );
  res.json({ homework: rows });
}));

router.post('/', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    classId: z.string().uuid(),
    subjectId: z.string().uuid().nullable().optional(),
    title: z.string().min(2).max(120),
    description: z.string().max(4000).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }), req.body);
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(
      `SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`,
      [auth.userId, body.classId],
    );
    if (!a[0]) throw forbidden('You are not assigned to this class');
  }
  const { rows } = await auth.q(
    `INSERT INTO homework (class_id, subject_id, teacher_id, title, description, due_date)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [body.classId, body.subjectId ?? null, auth.userId, body.title, body.description ?? null, body.dueDate ?? null],
  );
  // Notify students with portal accounts in the class
  const { rows: studentUsers } = await auth.q(
    `SELECT user_id FROM students WHERE class_id = $1 AND status = 'active' AND user_id IS NOT NULL`,
    [body.classId],
  );
  if (studentUsers.length) {
    await auth.q(
      `INSERT INTO notifications (user_id, type, title, body)
       SELECT user_id, 'homework', $2, $3 FROM unnest($1::uuid[]) AS user_id`,
      [studentUsers.map((r: any) => r.user_id), `New homework: ${body.title}`,
       `Due ${body.dueDate ?? 'soon'} — check the Homework page for details.`],
    );
  }
  res.status(201).json({ homework: rows[0] });
}));

router.delete('/:id', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT teacher_id FROM homework WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw notFound('Homework not found');
  if (auth.role === 'teacher' && rows[0].teacher_id !== auth.userId) throw bad('You can only delete your own homework');
  await auth.q(`DELETE FROM homework WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

export default router;
