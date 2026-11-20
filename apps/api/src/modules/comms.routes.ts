/**
 * Messaging & communication: teacher↔parent conversations, teacher→student
 * and class group messages, school announcements, and in-app notifications.
 *
 * Relationship rules:
 *  - teachers may only message parents/students of their assigned classes
 *  - parents may only reply within existing conversations
 *  - announcements target an audience (all/students/parents/teachers/class)
 * Designed so SMS/email/WhatsApp integrations can hook into notify().
 */
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, forbidden, parseBody, parseIntParam } from '../utils/http.js';
import { deliverExternal } from '../utils/notify.js';
import { withTenantTx } from '../db/tenant.js';
import { config } from '../config.js';

const router = Router();
router.use(authenticate);

/** Message attachments are stored per tenant, with only the bare name in the DB. */
const attachmentUpload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      const auth = (req as AuthedRequest).auth;
      const dir = path.join(config.uploads.dir, auth.schoolCode, 'messages');
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().slice(0, 8);
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
});

/**
 * Record an in-app notification and attempt email/SMS delivery via the
 * dispatcher (best-effort; respects SMTP and SMS env configuration).
 */
async function notify(q: any, userId: string, type: string, title: string, body: string, link?: string, dbName?: string) {
  await q.query(`INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,$2,$3,$4,$5)`, [userId, type, title, body, link ?? null]);
  if (!dbName) return;
  // Look up contact channels (only when a tenant context is available)
  try {
    const { rows } = await q.query(`SELECT email, phone FROM users WHERE id = $1`, [userId]);
    if (rows[0] && (rows[0].email || rows[0].phone)) {
      await deliverExternal({ email: rows[0].email, phone: rows[0].phone, title, body });
    }
  } catch { /* external delivery is best-effort */ }
}

// ── Teacher's messagable audience (parents of assigned classes) ────────────
router.get('/contacts', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  let classFilter = '';
  const params: unknown[] = [];
  if (auth.role === 'teacher') {
    params.push(auth.userId);
    classFilter = `JOIN teacher_assignments ta ON ta.class_id = s.class_id AND ta.teacher_id = $1`;
  }
  const { rows } = await auth.q(
    `SELECT DISTINCT g.id, g.first_name, g.last_name, g.phone, u.id AS user_id, s.first_name AS child_first, s.last_name AS child_last, s.admission_no
     FROM guardians g
     JOIN guardian_students gs ON gs.guardian_id = g.id
     JOIN students s ON s.id = gs.student_id
     ${classFilter}
     LEFT JOIN users u ON u.id = g.user_id
     ORDER BY g.first_name LIMIT 500`,
    params,
  );
  res.json({ contacts: rows });
}));

// ── Start conversation with recipients (teacher/admin) ────────────────────
router.post('/conversations', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    recipientIds: z.array(z.string().uuid()).min(1).max(50), // user ids of parents/students
    subject: z.string().max(120).optional(),
    message: z.string().min(1).max(4000),
  }), req.body);

  if (auth.role === 'teacher') {
    // Verify each recipient belongs to the teacher's assigned classes
    const { rows: ok } = await auth.q(
      `SELECT COUNT(*)::int AS n FROM users u
       WHERE u.id = ANY($1::uuid[])
         AND (
           (u.role = 'parent' AND u.id IN (
             SELECT g.user_id FROM guardians g
             JOIN guardian_students gs ON gs.guardian_id = g.id
             JOIN students s ON s.id = gs.student_id
             JOIN teacher_assignments ta ON ta.class_id = s.class_id
             WHERE ta.teacher_id = $2 AND g.user_id IS NOT NULL))
           OR
           (u.role = 'student' AND u.id IN (
             SELECT s.user_id FROM students s
             JOIN teacher_assignments ta ON ta.class_id = s.class_id
             WHERE ta.teacher_id = $2 AND s.user_id IS NOT NULL))
         )`,
      [body.recipientIds, auth.userId],
    );
    if (ok[0].n !== body.recipientIds.length) throw forbidden('Some recipients are outside your assigned classes');
  }

  const conv = await withTenantTx(auth.dbName, async (client) => {
    const c = await client.query(
      `INSERT INTO conversations (subject, created_by) VALUES ($1,$2) RETURNING id`,
      [body.subject ?? null, auth.userId],
    );
    const participants = new Set<string>([auth.userId, ...body.recipientIds]);
    for (const p of participants) {
      await client.query(
        `INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [c.rows[0].id, p],
      );
      if (p !== auth.userId) {
        await notify(client, p, 'message', 'New message', body.subject ?? 'You have a new message', '/messages', auth.dbName);
      }
    }
    await client.query(
      `INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1,$2,$3)`,
      [c.rows[0].id, auth.userId, body.message],
    );
    return c.rows[0].id;
  });

  res.status(201).json({ conversationId: conv });
}));

// ── Message an entire class (teacher/admin) ────────────────────────────────
router.post('/class-message', requireRole('teacher', 'admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    classId: z.string().uuid(),
    audience: z.enum(['parents', 'students']).default('parents'),
    subject: z.string().max(120).optional(),
    message: z.string().min(1).max(4000),
  }), req.body);
  if (auth.role === 'teacher') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, body.classId]);
    if (!a[0]) throw forbidden('Not your class');
  }
  const recipients = await withTenantTx(auth.dbName, async (client) => {
    const roleFilter = body.audience === 'parents' ? 'parent' : 'student';
    const { rows } = await client.query(
      `SELECT DISTINCT u.id FROM users u
       WHERE u.role = $1 AND u.status = 'active' AND u.id IN (
         SELECT CASE WHEN $1 = 'parent' THEN g.user_id ELSE s.user_id END
         FROM students s
         LEFT JOIN guardian_students gs ON gs.student_id = s.id
         LEFT JOIN guardians g ON g.id = gs.guardian_id
         WHERE s.class_id = $2 AND s.status = 'active'
           AND CASE WHEN $1 = 'parent' THEN g.user_id ELSE s.user_id END IS NOT NULL)`,
      [roleFilter, body.classId],
    );
    if (!rows.length) throw bad(`No ${body.audience} with portal accounts in this class`);
    const c = await client.query(`INSERT INTO conversations (subject, created_by) VALUES ($1,$2) RETURNING id`, [body.subject ?? 'Class message', auth.userId]);
    const participantIds = [...rows.map((x: any) => x.id), auth.userId];
    for (const pid of participantIds) {
      await client.query(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [c.rows[0].id, pid]);
      if (pid !== auth.userId) await notify(client, pid, 'message', 'Class message', body.subject ?? 'New class message', '/messages', auth.dbName);
    }
    await client.query(`INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1,$2,$3)`, [c.rows[0].id, auth.userId, body.message]);
    return rows.length;
  });
  res.status(201).json({ ok: true, recipients: recipients });
}));

// ── My conversations ──────────────────────────────────────────────────────
router.get('/conversations', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(
    `SELECT c.id, c.subject, c.created_at, c.updated_at,
       (SELECT CASE WHEN COALESCE(m.body,'') = '' THEN '[Attachment]'
               WHEN EXISTS (SELECT 1 FROM message_attachments a WHERE a.message_id = m.id)
               THEN m.body || ' 📎' ELSE m.body END
   FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
       (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_at,
       (SELECT u.full_name FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
       (SELECT COUNT(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)) AS unread,
       (SELECT json_agg(json_build_object('id', u2.id, 'name', u2.full_name, 'role', u2.role))
          FROM conversation_participants p2 JOIN users u2 ON u2.id = p2.user_id
          WHERE p2.conversation_id = c.id AND u2.id <> $1) AS others
     FROM conversations c
     JOIN conversation_participants cp ON cp.conversation_id = c.id AND cp.user_id = $1
     ORDER BY c.updated_at DESC LIMIT 100`,
    [auth.userId],
  );
  res.json({ conversations: rows });
}));

// ── Conversation thread ────────────────────────────────────────────────────
router.get('/conversations/:id', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows: p } = await auth.q(
    `SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2`,
    [req.params.id, auth.userId],
  );
  if (!p[0]) throw forbidden('Not a participant');
  const { rows } = await auth.q(
    `SELECT m.id, m.body, m.created_at, u.id AS sender_id, u.full_name AS sender_name, u.role AS sender_role,
       (SELECT COALESCE(json_agg(json_build_object(
          'id', a.id, 'fileName', a.file_name, 'fileSize', a.file_size,
          'url', concat('/api/comms/attachments/', a.id, '/file'))), '[]')
        FROM message_attachments a WHERE a.message_id = m.id) AS attachments
     FROM messages m JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = $1 ORDER BY m.created_at`,
    [req.params.id],
  );
  await auth.q(
    `UPDATE conversation_participants SET last_read_at = now() WHERE conversation_id = $1 AND user_id = $2`,
    [req.params.id, auth.userId],
  );
  res.json({ messages: rows });
}));

// ── Reply (text and/or file attachments) ──────────────────────────────────
// Multer ignores non-multipart requests, so existing JSON clients still work.
router.post('/conversations/:id/messages', attachmentUpload.array('attachments', 5), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ message: z.string().max(4000).optional() }), req.body ?? {});
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const text = (body.message ?? '').trim();
  if (!text && files.length === 0) throw bad('Enter a message or attach a file');

  const { rows: p } = await auth.q(
    `SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2`,
    [req.params.id, auth.userId],
  );
  if (!p[0]) throw forbidden('Not a participant');

  await withTenantTx(auth.dbName, async (client) => {
    const m = await client.query(
      `INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1,$2,$3) RETURNING id`,
      [req.params.id, auth.userId, text],
    );
    const messageId = m.rows[0].id;
    for (const file of files) {
      await client.query(
        `INSERT INTO message_attachments (message_id, file_name, file_path, mime_type, file_size)
         VALUES ($1,$2,$3,$4,$5)`,
        [messageId, file.originalname.slice(0, 255), file.filename, file.mimetype, file.size],
      );
    }
    await client.query(`UPDATE conversations SET updated_at = now() WHERE id = $1`, [req.params.id]);
    const { rows: others } = await client.query(
      `SELECT user_id FROM conversation_participants WHERE conversation_id = $1 AND user_id <> $2`,
      [req.params.id, auth.userId],
    );
    const summary = text || `Sent ${files.length} attachment${files.length > 1 ? 's' : ''}`;
    for (const o of others) await notify(client, o.user_id, 'message', 'New message', `${auth.user.full_name}: ${summary.slice(0, 140)}`, '/messages', auth.dbName);
  });
  res.status(201).json({ ok: true });
}));

/** Download an attachment — only participants of the owning conversation may fetch it. */
router.get('/attachments/:id/file', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const att = (await auth.q(
    `SELECT a.file_name, a.file_path FROM message_attachments a
     JOIN messages m ON m.id = a.message_id
     JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id
     WHERE a.id = $1 AND cp.user_id = $2`,
    [req.params.id, auth.userId],
  )).rows[0];
  if (!att) throw notFound('Attachment not found');
  const abs = path.join(config.uploads.dir, auth.schoolCode, 'messages', path.basename(att.file_path));
  if (!fs.existsSync(abs)) throw notFound('Attachment file is missing');
  res.download(abs, att.file_name);
}));

// ── Announcements ─────────────────────────────────────────────────────────
router.get('/announcements', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  // Audience scoping per role; class announcements visible to that class's students & their parents
  const { rows } = await auth.q(
    `SELECT a.*, u.full_name AS created_by_name, c.name AS class_name
     FROM announcements a
     LEFT JOIN users u ON u.id = a.created_by
     LEFT JOIN classes c ON c.id = a.class_id
     WHERE (
       a.audience = 'all' OR
       (a.audience = 'students' AND $2 = 'student') OR
       (a.audience = 'parents' AND $2 = 'parent') OR
       (a.audience = 'teachers' AND $2 IN ('teacher','admin')) OR
       (a.audience = 'staff' AND $2 IN ('teacher','admin')) OR
       (a.audience = 'class' AND (
         ($2 = 'student' AND a.class_id IN (SELECT class_id FROM students WHERE user_id = $1)) OR
         ($2 = 'parent' AND a.class_id IN (SELECT s.class_id FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id JOIN students s ON s.id = gs.student_id WHERE g.user_id = $1)) OR
         ($2 IN ('teacher','admin'))
       ))
     )
     ORDER BY a.created_at DESC LIMIT 50`,
    [auth.userId, auth.role],
  );
  res.json({ announcements: rows });
}));

router.post('/announcements', requireRole('admin', 'teacher'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    title: z.string().min(2).max(160),
    body: z.string().min(2).max(4000),
    audience: z.enum(['all', 'students', 'parents', 'teachers', 'class', 'staff']).default('all'),
    classId: z.string().uuid().optional(),
  }), req.body);
  if (auth.role === 'teacher' && body.audience !== 'class' && body.audience !== 'students') {
    throw forbidden('Teachers can only post class announcements');
  }
  if (body.audience === 'class' && !body.classId) throw bad('classId required for class announcements');
  if (auth.role === 'teacher' && body.audience === 'class') {
    const { rows: a } = await auth.q(`SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2`, [auth.userId, body.classId]);
    if (!a[0]) throw forbidden('Not your class');
  }
  const { rows } = await auth.q(
    `INSERT INTO announcements (title, body, audience, class_id, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [body.title, body.body, body.audience, body.classId ?? null, auth.userId],
  );

  // Fan out notifications to the audience
  await withTenantTx(auth.dbName, async (client) => {
    let targets: string[] = [];
    if (body.audience === 'all') targets = (await client.query(`SELECT id FROM users WHERE status='active'`)).rows.map((r: any) => r.id);
    else if (body.audience === 'students') targets = (await client.query(`SELECT id FROM users WHERE role='student' AND status='active'`)).rows.map((r: any) => r.id);
    else if (body.audience === 'parents') targets = (await client.query(`SELECT id FROM users WHERE role='parent' AND status='active'`)).rows.map((r: any) => r.id);
    else if (body.audience === 'teachers' || body.audience === 'staff') targets = (await client.query(`SELECT id FROM users WHERE role IN ('teacher','admin') AND status='active'`)).rows.map((r: any) => r.id);
    else if (body.audience === 'class') {
      targets = (await client.query(
        `SELECT DISTINCT u.id FROM users u
         WHERE u.status='active' AND (
           u.id IN (SELECT user_id FROM students WHERE class_id=$1 AND user_id IS NOT NULL) OR
           u.id IN (SELECT g.user_id FROM guardians g JOIN guardian_students gs ON gs.guardian_id=g.id JOIN students s ON s.id=gs.student_id WHERE s.class_id=$1 AND g.user_id IS NOT NULL))`,
        [body.classId],
      )).rows.map((r: any) => r.id);
    }
    for (const t of targets.filter((x) => x !== auth.userId)) {
      await notify(client, t, 'announcement', body.title, body.body.slice(0, 160), '/announcements', auth.dbName);
    }
  });

  res.status(201).json({ announcement: rows[0] });
}));

// ── Notifications ─────────────────────────────────────────────────────────
router.get('/notifications', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const limit = parseIntParam(req.query.limit, 'limit', 30, 100);
  const { rows } = await auth.q(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [auth.userId, limit],
  );
  const { rows: unread } = await auth.q(`SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL`, [auth.userId]);
  res.json({ notifications: rows, unread: unread[0].n });
}));

router.post('/notifications/read', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [auth.userId]);
  res.json({ ok: true });
}));

export default router;
