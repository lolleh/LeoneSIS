/**
 * Student management: registration (with auto-generated admission numbers and
 * optional student portal accounts), CSV import, search, profiles, class
 * transfer, promotion, withdrawal/graduation and printable profile data.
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

function nextAdmissionNo(seq: number, year: number): string {
  return `${year}/${String(seq).padStart(4, '0')}`;
}

// ── List + search ──────────────────────────────────────────────────────────
router.get('/', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const q = String(req.query.q ?? '').trim();
  const classId = req.query.classId ? String(req.query.classId) : null;
  const status = String(req.query.status ?? 'active').trim();
  const limit = parseIntParam(req.query.limit, 'limit', 100, 500);
  const offset = Number(req.query.offset ?? 0) || 0;

  // Teachers only see students in their assigned classes
  let classFilter = '';
  const params: unknown[] = [q, classId, status, limit, offset];
  if (auth.role === 'teacher') {
    const { rows: cls } = await auth.q(`SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = $1`, [auth.userId]);
    params.push(cls.map((r: any) => r.class_id));
    classFilter = `AND ($6::uuid[] IS NULL OR s.class_id = ANY($6::uuid[]))`;
  }
  const { rows } = await auth.q(
    `SELECT s.id, s.admission_no, s.first_name, s.middle_name, s.last_name, s.gender, s.date_of_birth,
            s.photo_path, s.status, s.class_id, s.stream_id, s.room_id,
            c.name AS class_name, st.name AS stream_name, rm.name AS room_name
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN streams st ON st.id = s.stream_id
     LEFT JOIN rooms rm ON rm.id = s.room_id
     WHERE ($1 = '' OR s.first_name ILIKE '%' || $1 || '%' OR s.last_name ILIKE '%' || $1 || '%'
            OR s.admission_no ILIKE '%' || $1 || '%' OR (s.first_name || ' ' || s.last_name) ILIKE '%' || $1 || '%')
       AND ($2::uuid IS NULL OR s.class_id = $2)
       AND ($3 = '' OR s.status::text = $3)
       ${classFilter}
     ORDER BY s.last_name, s.first_name LIMIT $4 OFFSET $5`,
    params,
  );
  res.json({ students: rows });
}));

// ── Register a student ─────────────────────────────────────────────────────
const studentSchema = z.object({
  firstName: z.string().min(1).max(60),
  middleName: z.string().max(60).optional(),
  lastName: z.string().min(1).max(60),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nationality: z.string().max(60).optional(),
  address: z.string().max(240).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  classId: z.string().uuid().optional(),
  streamId: z.string().uuid().optional(),
  admissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  previousSchool: z.string().max(120).optional(),
  createAccount: z.boolean().optional(), // create student portal login
  guardians: z.array(z.object({
    firstName: z.string().min(1).max(60),
    lastName: z.string().min(1).max(60),
    relationship: z.string().min(2).max(40).default('guardian'),
    phone: z.string().max(30).optional(),
    email: z.string().email().optional(),
    address: z.string().max(240).optional(),
    createAccount: z.boolean().optional(),
  })).max(4).optional(),
});

router.post('/', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(studentSchema, req.body);

  const result = await (await import('../db/tenant.js')).withTenantTx(auth.dbName, async (client) => {
    // Auto admission number: YEAR/0001 style, per-school sequence
    const year = new Date().getFullYear();
    const seqRow = await client.query(
      `SELECT COUNT(*)::int AS n FROM students WHERE admission_no LIKE $1`, [`${year}/%`],
    );
    const admissionNo = nextAdmissionNo(seqRow.rows[0].n + 1, year);

    // Optional student portal account
    let userId: string | null = null;
    let generatedUsername: string | null = null;
    let generatedPassword: string | null = null;
    if (body.createAccount) {
      const base = body.firstName.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12);
      generatedUsername = `${base}.${admissionNo.replace('/', '')}`.slice(0, 40);
      generatedPassword = `Stu@${crypto.randomBytes(3).toString('hex')}`;
      const hash = await bcrypt.hash(generatedPassword, config.auth.bcryptRounds);
      const u = await client.query(
        `INSERT INTO users (username, password_hash, role, full_name) VALUES ($1,$2,'student',$3) RETURNING id`,
        [generatedUsername, hash, `${body.firstName} ${body.lastName}`],
      );
      userId = u.rows[0].id;
    }

    const s = await client.query(
      `INSERT INTO students (user_id, admission_no, first_name, middle_name, last_name, gender, date_of_birth,
         nationality, address, phone, email, class_id, stream_id, admission_date, previous_school)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,COALESCE($14, CURRENT_DATE),$15)
       RETURNING *`,
      [userId, admissionNo, body.firstName, body.middleName ?? null, body.lastName, body.gender ?? null,
       body.dateOfBirth ?? null, body.nationality ?? 'Sierra Leonean', body.address ?? null,
       body.phone ?? null, body.email ?? null, body.classId ?? null, body.streamId ?? null,
       body.admissionDate ?? null, body.previousSchool ?? null],
    );

    // Guardians
    const guardianResults: any[] = [];
    for (const g of body.guardians ?? []) {
      let gUserId: string | null = null;
      let gUsername: string | null = null;
      let gPassword: string | null = null;
      if (g.createAccount) {
        gUsername = `${g.firstName.toLowerCase().replace(/[^a-z]/g, '')}.${admissionNo.replace('/', '')}`.slice(0, 40);
        gPassword = `Par@${crypto.randomBytes(3).toString('hex')}`;
        const gh = await bcrypt.hash(gPassword, config.auth.bcryptRounds);
        const gu = await client.query(
          `INSERT INTO users (username, email, phone, password_hash, role, full_name) VALUES ($1,$2,$3,$4,'parent',$5) RETURNING id`,
          [gUsername, g.email ?? null, g.phone ?? null, gh, `${g.firstName} ${g.lastName}`],
        );
        gUserId = gu.rows[0].id;
      }
      const gi = await client.query(
        `INSERT INTO guardians (user_id, first_name, last_name, phone, email, address) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [gUserId, g.firstName, g.lastName, g.phone ?? null, g.email ?? null, g.address ?? null],
      );
      await client.query(
        `INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,$3)`,
        [gi.rows[0].id, s.rows[0].id, g.relationship],
      );
      guardianResults.push({ username: gUsername, password: gPassword });
    }

    return { student: s.rows[0], credentials: { username: generatedUsername, password: generatedPassword }, guardians: guardianResults };
  });

  await audit(auth.q, auth.userId, 'student_registered', 'student', result.student.id,
    { admissionNo: result.student.admission_no }, req.ip);
  res.status(201).json(result);
}));

// ── Enrollment (PS / JSS / SSS) ────────────────────────────────────────────
/**
 * Full admission workflow: enrol a student into a PS/JSS/SSS class, create
 * their portal account, and either create a parent account or link an
 * existing parent (who may already have other children). Returns every
 * generated credential exactly once.
 */
const enrollSchema = z.object({
  firstName: z.string().min(1).max(60),
  middleName: z.string().max(60).optional(),
  lastName: z.string().min(1).max(60),
  gender: z.enum(['male', 'female']).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nationality: z.string().max(60).optional(),
  address: z.string().max(240).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  level: z.enum(['primary', 'jss', 'sss']),
  classId: z.string().uuid(),
  streamId: z.string().uuid().optional(),
  roomId: z.string().uuid().optional(),
  admissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  previousSchool: z.string().max(120).optional(),
  createStudentAccount: z.boolean().default(true),
  studentUsername: z.string().min(4).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'letters, digits, dot, dash, underscore only').optional(),
  studentPassword: z.string().min(8).max(72).optional(),
  guardianMode: z.enum(['new', 'existing', 'none']).default('none'),
  guardianId: z.string().uuid().optional(),
  guardianFirstName: z.string().min(1).max(60).optional(),
  guardianLastName: z.string().min(1).max(60).optional(),
  guardianRelationship: z.string().min(2).max(40).default('parent'),
  guardianPhone: z.string().max(30).optional(),
  guardianEmail: z.string().email().optional(),
  guardianAddress: z.string().max(240).optional(),
  createGuardianAccount: z.boolean().default(false),
  guardianUsername: z.string().min(4).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'letters, digits, dot, dash, underscore only').optional(),
  guardianPassword: z.string().min(8).max(72).optional(),
});

router.post('/enroll', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(enrollSchema, req.body);
  if (body.guardianMode === 'existing' && !body.guardianId) throw bad('Select an existing parent');
  if (body.guardianMode === 'new' && (!body.guardianFirstName || !body.guardianLastName)) {
    throw bad('Enter the parent’s first and last name');
  }
  if (body.createStudentAccount && body.studentUsername && !body.studentPassword) {
    throw bad('Enter a password for the student account (or leave both blank to auto-generate)');
  }
  if (body.createGuardianAccount && body.guardianUsername && !body.guardianPassword) {
    throw bad('Enter a password for the parent account (or leave both blank to auto-generate)');
  }

  const result = await (await import('../db/tenant.js')).withTenantTx(auth.dbName, async (client) => {
    // The class must exist and belong to the chosen school category.
    const cls = (await client.query(
      `SELECT id, name, level FROM classes WHERE id = $1`, [body.classId],
    )).rows[0];
    if (!cls) throw notFound('Class not found');
    if (cls.level !== body.level) {
      throw bad(`${cls.name} is a ${String(cls.level).toUpperCase()} class, not ${body.level.toUpperCase()}`);
    }
    if (body.streamId) {
      const stream = (await client.query(`SELECT id FROM streams WHERE id = $1 AND class_id = $2`, [body.streamId, body.classId])).rows[0];
      if (!stream) throw bad('Stream does not belong to the selected class');
    }
    if (body.roomId) {
      const room = (await client.query(
        `SELECT id, stream_id FROM rooms WHERE id = $1 AND class_id = $2`, [body.roomId, body.classId],
      )).rows[0];
      if (!room) throw bad('Room does not belong to the selected class');
      if (body.streamId && room.stream_id !== body.streamId) throw bad('Room does not belong to the selected stream');
      if (!body.streamId && room.stream_id) throw bad('This room belongs to a stream — select the stream first');
    }
    if (body.guardianMode === 'existing') {
      const g = (await client.query(`SELECT id FROM guardians WHERE id = $1`, [body.guardianId])).rows[0];
      if (!g) throw notFound('Parent not found');
    }
    if (body.studentUsername) {
      const taken = (await client.query(`SELECT 1 FROM users WHERE username = $1`, [body.studentUsername])).rows[0];
      if (taken) throw bad('That username is already taken in this school');
    }

    const year = new Date().getFullYear();
    const seqRow = await client.query(`SELECT COUNT(*)::int AS n FROM students WHERE admission_no LIKE $1`, [`${year}/%`]);
    const admissionNo = nextAdmissionNo(seqRow.rows[0].n + 1, year);

    let studentUserId: string | null = null;
    let studentUsername: string | null = null;
    let studentPassword: string | null = null;
    if (body.createStudentAccount) {
      studentUsername = body.studentUsername ??
        `${body.firstName.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12)}.${admissionNo.replace('/', '')}`.slice(0, 40);
      studentPassword = body.studentPassword ?? `Stu@${crypto.randomBytes(3).toString('hex')}`;
      const hash = await bcrypt.hash(studentPassword, config.auth.bcryptRounds);
      const u = await client.query(
        `INSERT INTO users (username, password_hash, role, full_name) VALUES ($1,$2,'student',$3) RETURNING id`,
        [studentUsername, hash, `${body.firstName} ${body.lastName}`],
      );
      studentUserId = u.rows[0].id;
    }

    const s = await client.query(
      `INSERT INTO students (user_id, admission_no, first_name, middle_name, last_name, gender, date_of_birth,
         nationality, address, phone, email, class_id, stream_id, room_id, admission_date, previous_school)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,COALESCE($15, CURRENT_DATE),$16)
       RETURNING *`,
      [studentUserId, admissionNo, body.firstName, body.middleName ?? null, body.lastName, body.gender ?? null,
       body.dateOfBirth ?? null, body.nationality ?? 'Sierra Leonean', body.address ?? null,
       body.phone ?? null, body.email ?? null, body.classId, body.streamId ?? null, body.roomId ?? null,
       body.admissionDate ?? null, body.previousSchool ?? null],
    );
    const student = s.rows[0];

    let guardian: any = null;
    let guardianCredentials: { username: string | null; password: string | null } | null = null;
    if (body.guardianMode === 'existing') {
      guardian = (await client.query(`SELECT * FROM guardians WHERE id = $1`, [body.guardianId])).rows[0];
      await client.query(
        `INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,$3)
         ON CONFLICT (guardian_id, student_id) DO UPDATE SET relationship = EXCLUDED.relationship`,
        [guardian.id, student.id, body.guardianRelationship],
      );
    } else if (body.guardianMode === 'new') {
      let guardianUserId: string | null = null;
      let username: string | null = null;
      let password: string | null = null;
      if (body.createGuardianAccount) {
        if (body.guardianUsername) {
          const taken = (await client.query(`SELECT 1 FROM users WHERE username = $1`, [body.guardianUsername])).rows[0];
          if (taken) throw bad('That parent username is already taken in this school');
        }
        username = body.guardianUsername ??
          `${(body.guardianFirstName ?? '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 12)}.${admissionNo.replace('/', '')}`.slice(0, 40);
        password = body.guardianPassword ?? `Par@${crypto.randomBytes(3).toString('hex')}`;
        const hash = await bcrypt.hash(password, config.auth.bcryptRounds);
        const gu = await client.query(
          `INSERT INTO users (username, email, phone, password_hash, role, full_name)
           VALUES ($1,$2,$3,$4,'parent',$5) RETURNING id`,
          [username, body.guardianEmail ?? null, body.guardianPhone ?? null, hash,
           `${body.guardianFirstName} ${body.guardianLastName}`],
        );
        guardianUserId = gu.rows[0].id;
        guardianCredentials = { username, password };
      }
      const gi = await client.query(
        `INSERT INTO guardians (user_id, first_name, last_name, phone, email, address, occupation)
         VALUES ($1,$2,$3,$4,$5,$6,'parent') RETURNING *`,
        [guardianUserId, body.guardianFirstName, body.guardianLastName, body.guardianPhone ?? null,
         body.guardianEmail ?? null, body.guardianAddress ?? null],
      );
      guardian = gi.rows[0];
      await client.query(
        `INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,$3)`,
        [guardian.id, student.id, body.guardianRelationship],
      );
    }

    const roomName = body.roomId
      ? (await client.query(`SELECT name FROM rooms WHERE id = $1`, [body.roomId])).rows[0]?.name ?? null
      : null;

    return {
      student,
      className: cls.name,
      level: body.level,
      roomName,
      credentials: { username: studentUsername, password: studentPassword },
      guardian,
      guardianCredentials,
    };
  });

  await audit(auth.q, auth.userId, 'student_enrolled', 'student', result.student.id,
    { admissionNo: result.student.admission_no, level: result.level, class: result.className }, req.ip);
  res.status(201).json(result);
}));

// ── CSV import ─────────────────────────────────────────────────────────────
// Columns: first_name,last_name,middle_name,gender,date_of_birth,class (name),guardian_first,guardian_last,guardian_phone
router.post('/import', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({ csv: z.string().min(1).max(2_000_000) }), req.body);
  const lines = body.csv.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) throw bad('CSV is empty');
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);

  const year = new Date().getFullYear();
  const seqRow = await auth.q(`SELECT COUNT(*)::int AS n FROM students WHERE admission_no LIKE $1`, [`${year}/%`]);
  let seq = seqRow.rows[0].n;
  const imported: string[] = [];
  const failed: { line: number; error: string }[] = [];

  const classes = await auth.q(`SELECT id, name FROM classes`);
  const findClass = (name: string) => classes.rows.find((c: any) => c.name.toLowerCase() === name.trim().toLowerCase());

  for (let i = 1; i < lines.length; i++) {
    try {
      const cols = lines[i].split(',').map((c) => c.trim());
      const get = (name: string) => { const idx = col(name); return idx >= 0 ? (cols[idx] ?? '') : ''; };
      const firstName = get('first_name');
      const lastName = get('last_name');
      if (!firstName || !lastName) throw new Error('missing first_name or last_name');
      const cls = get('class') ? findClass(get('class')) : null;
      seq += 1;
      const admissionNo = nextAdmissionNo(seq, year);
      const dobRaw = get('date_of_birth');
      const dob = dobRaw && /^\d{4}-\d{2}-\d{2}$/.test(dobRaw) ? dobRaw : null;
      const genderRaw = get('gender').toLowerCase();
      const gender = ['male', 'female', 'other'].includes(genderRaw) ? genderRaw : null;

      await auth.q(
        `INSERT INTO students (admission_no, first_name, middle_name, last_name, gender, date_of_birth, class_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [admissionNo, firstName, get('middle_name') || null, lastName, gender, dob, cls?.id ?? null],
      );
      const gFirst = get('guardian_first');
      if (gFirst) {
        const g = await auth.q(
          `INSERT INTO guardians (first_name, last_name, phone) VALUES ($1,$2,$3) RETURNING id`,
          [gFirst, get('guardian_last') || '—', get('guardian_phone') || null],
        );
        const st = await auth.q(`SELECT id FROM students WHERE admission_no = $1`, [admissionNo]);
        await auth.q(`INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,'guardian')`, [g.rows[0].id, st.rows[0].id]);
      }
      imported.push(admissionNo);
    } catch (err) {
      failed.push({ line: i + 1, error: (err as Error).message });
    }
  }
  await audit(auth.q, auth.userId, 'students_imported', 'student', null, { count: imported.length, failed: failed.length }, req.ip);
  res.json({ imported: imported.length, failed });
}));

// ── Student profile (comprehensive) ────────────────────────────────────────
router.get('/:id', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;

  // Students may only view their own profile; parents only their children's
  if (auth.role === 'student') {
    const { rows: own } = await auth.q(`SELECT id FROM students WHERE id = $1 AND user_id = $2`, [req.params.id, auth.userId]);
    if (!own[0]) throw notFound('Student not found');
  } else if (auth.role === 'parent') {
    const { rows: own } = await auth.q(
      `SELECT 1 FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id
       WHERE gs.student_id = $1 AND g.user_id = $2`, [req.params.id, auth.userId],
    );
    if (!own[0]) throw notFound('Student not found');
  }

  const { rows } = await auth.q(
    `SELECT s.*, c.name AS class_name, st.name AS stream_name, rm.name AS room_name
     FROM students s LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN streams st ON st.id = s.stream_id LEFT JOIN rooms rm ON rm.id = s.room_id
     WHERE s.id = $1`, [req.params.id],
  );
  const student = rows[0];
  if (!student) throw notFound('Student not found');

  const [guardiansRes, attendanceRes, docsRes] = await Promise.all([
    auth.q(
      `SELECT g.id, g.first_name, g.last_name, g.phone, g.email, g.address, gs.relationship, gs.is_emergency_contact
       FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id
       WHERE gs.student_id = $1 ORDER BY gs.is_emergency_contact DESC`,
      [student.id],
    ),
    auth.q(
      `SELECT status, COUNT(*)::int AS n FROM attendance WHERE student_id = $1 GROUP BY status`,
      [student.id],
    ),
    auth.q(`SELECT id, title, category, file_size, created_at FROM student_documents WHERE student_id = $1 ORDER BY created_at DESC`, [student.id]),
  ]);

  res.json({ student, guardians: guardiansRes.rows, attendanceCounts: attendanceRes.rows, documents: docsRes.rows });
}));

// ── Update student ─────────────────────────────────────────────────────────
router.patch('/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    firstName: z.string().min(1).max(60).optional(),
    middleName: z.string().max(60).optional(),
    lastName: z.string().min(1).max(60).optional(),
    gender: z.enum(['male', 'female', 'other']).optional(),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    nationality: z.string().max(60).optional(),
    address: z.string().max(240).optional(),
    phone: z.string().max(30).optional(),
    email: z.string().email().optional(),
    previousSchool: z.string().max(120).optional(),
    status: z.enum(['active', 'graduated', 'transferred', 'withdrawn']).optional(),
  }), req.body);
  const { rows } = await auth.q(
    `UPDATE students SET
       first_name = COALESCE($1, first_name), middle_name = COALESCE($2, middle_name),
       last_name = COALESCE($3, last_name), gender = COALESCE($4, gender),
       date_of_birth = COALESCE($5, date_of_birth), nationality = COALESCE($6, nationality),
       address = COALESCE($7, address), phone = COALESCE($8, phone), email = COALESCE($9, email),
       previous_school = COALESCE($10, previous_school), status = COALESCE($11, status),
       updated_at = now()
     WHERE id = $12 RETURNING *`,
    [body.firstName ?? null, body.middleName ?? null, body.lastName ?? null, body.gender ?? null,
     body.dateOfBirth ?? null, body.nationality ?? null, body.address ?? null, body.phone ?? null,
     body.email ?? null, body.previousSchool ?? null, body.status ?? null, req.params.id],
  );
  if (!rows[0]) throw notFound('Student not found');
  await audit(auth.q, auth.userId, 'student_updated', 'student', req.params.id, { fields: Object.keys(body) }, req.ip);
  res.json({ student: rows[0] });
}));

// ── Class transfer & promotion ─────────────────────────────────────────────
router.post('/:id/move', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    classId: z.string().uuid(),
    streamId: z.string().uuid().nullable().optional(),
    mode: z.enum(['transfer', 'promote']).default('transfer'),
  }), req.body);
  const { rows } = await auth.q(
    `UPDATE students SET class_id = $1, stream_id = $2, updated_at = now() WHERE id = $3 RETURNING id, admission_no, class_id, stream_id`,
    [body.classId, body.streamId ?? null, req.params.id],
  );
  if (!rows[0]) throw notFound('Student not found');
  await audit(auth.q, auth.userId, `student_${body.mode}ed`, 'student', req.params.id, body, req.ip);
  res.json({ student: rows[0] });
}));

/** Bulk promote: move all (optionally filtered) students of a class to its next_class_id. */
router.post('/promote', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    classId: z.string().uuid(),
    streamId: z.string().uuid().nullable().optional(),
    studentIds: z.array(z.string().uuid()).optional(),
  }), req.body);
  const { rows: cls } = await auth.q(`SELECT id, next_class_id FROM classes WHERE id = $1`, [body.classId]);
  if (!cls[0]) throw notFound('Class not found');
  if (!cls[0].next_class_id) throw bad('This class has no promotion target set. Configure next class first.');
  const moved = await auth.q(
    `UPDATE students SET class_id = $1, stream_id = $2, updated_at = now()
     WHERE class_id = $3 AND status = 'active' AND ($4::uuid[] IS NULL OR id = ANY($4::uuid[]))
     RETURNING id`,
    [cls[0].next_class_id, body.streamId, body.classId, body.studentIds ?? null],
  );
  await audit(auth.q, auth.userId, 'students_promoted', 'class', body.classId, { count: moved.rowCount }, req.ip);
  res.json({ promoted: moved.rowCount });
}));

// ── Link/unlink guardians ──────────────────────────────────────────────────
router.post('/:id/guardians', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    guardianId: z.string().uuid(),
    relationship: z.string().min(2).max(40).default('guardian'),
  }), req.body);
  await auth.q(
    `INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,$3)
     ON CONFLICT (guardian_id, student_id) DO UPDATE SET relationship = EXCLUDED.relationship`,
    [body.guardianId, req.params.id, body.relationship],
  );
  await audit(auth.q, auth.userId, 'guardian_linked', 'student', req.params.id, body, req.ip);
  res.json({ ok: true });
}));

router.delete('/:id/guardians/:guardianId', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  await auth.q(
    `DELETE FROM guardian_students WHERE student_id = $1 AND guardian_id = $2`,
    [req.params.id, req.params.guardianId],
  );
  res.json({ ok: true });
}));

export default router;
