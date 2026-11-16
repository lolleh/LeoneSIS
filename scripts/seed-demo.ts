/**
 * Seed a demo school with sample data for development/testing.
 *
 * Usage:  npm run seed:demo   (from the repo root)
 * Requires Postgres running (docker compose up -d).
 *
 * Idempotent: skips if the demo school already exists.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { initCentral, central } from '../apps/api/src/db/central.js';
import { registerSchool, seedDefaultSubjects } from '../apps/api/src/db/provision.js';
import { tenantPool, closeAllTenants } from '../apps/api/src/db/tenant.js';
import { config } from '../apps/api/src/config.js';

const ADMIN_PASSWORD = 'Admin@2026!';

async function main() {
  await initCentral();

  const existing = await central.query(`SELECT code FROM schools WHERE name = $1`, ['Freetown Model Academy']);
  if (existing.rows.length) {
    console.log(`Demo school already exists (code ${existing.rows[0].code}). Nothing to do.`);
    return;
  }

  console.log('Registering demo school…');
  const reg = await registerSchool({
    name: 'Freetown Model Academy',
    registrationNo: 'SL-MOE-2026-0142',
    schoolType: 'government_assisted',
    educationLevel: 'combined',
    address: '12 Wilkinson Road, Freetown',
    chiefdom: 'West II',
    district: 'Western Area Urban',
    region: 'western_area',
    phone: '+232 76 123456',
    email: 'info@fma.edu.sl',
    headteacherName: 'Mr. Alhaji Sesay',
    primaryColor: '#0f766e',
    admin: { username: 'demo_admin', password: ADMIN_PASSWORD, fullName: 'Mrs. Isata Bangura', email: 'admin@fma.edu.sl' },
  });
  await seedDefaultSubjects(reg.dbName);
  const { query: q } = await tenantPool(reg.dbName);

  console.log('Setting term dates…');
  const termRows = (await q(`SELECT id, seq FROM terms ORDER BY seq`)).rows;
  const termDates: Array<[string, string]> = [
    ['2025-09-14', '2025-12-18'],
    ['2026-01-05', '2026-04-02'],
    ['2026-04-27', '2026-07-31'],
  ];
  for (const t of termRows) {
    const [s, e] = termDates[t.seq - 1] ?? termDates[0];
    await q(`UPDATE terms SET start_date = $1, end_date = $2 WHERE id = $3`, [s, e, t.id]);
  }
  const terms = termRows.map((t) => t.id as string);

  console.log('Creating classes, streams, subjects…');
  const classes: Record<string, string> = {};
  const defs: Array<[string, string, number]> = [
    ['Class 4', 'primary', 4], ['Class 5', 'primary', 5], ['Class 6', 'primary', 6],
    ['JSS 1', 'jss', 7], ['JSS 2', 'jss', 8], ['JSS 3', 'jss', 9],
    ['SSS 1', 'sss', 10], ['SSS 2', 'sss', 11], ['SSS 3', 'sss', 12],
  ];
  for (const [name, level, seq] of defs) {
    const c = await q(`INSERT INTO classes (name, level, seq) VALUES ($1,$2,$3) RETURNING id`, [name, level, seq]);
    classes[name] = c.rows[0].id;
  }
  const names = defs.map((d) => d[0]);
  for (let i = 0; i < names.length - 1; i++) {
    await q(`UPDATE classes SET next_class_id = $1 WHERE id = $2`, [classes[names[i + 1]], classes[names[i]]]);
  }
  for (const name of ['JSS 1', 'JSS 2', 'SSS 1']) {
    await q(`INSERT INTO streams (class_id, name) VALUES ($1,'A'), ($1,'B')`, [classes[name]]);
  }

  const subjects = (await q(`SELECT id, name FROM subjects WHERE code IN ('ENG','MTH','SCI','SOS')`)).rows;
  for (const jss of ['JSS 1', 'JSS 2', 'JSS 3']) {
    for (const s of subjects) {
      await q(`INSERT INTO class_subjects (class_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [classes[jss], s.id]);
    }
  }

  console.log('Creating teacher, students, guardian…');
  const teacherPw = await bcrypt.hash('Teach@2026!', config.auth.bcryptRounds);
  const teacher = await q(
    `INSERT INTO users (username, password_hash, role, full_name, email, phone)
     VALUES ('demo_teacher',$1,'teacher','Ada Thompson','ada@fma.edu.sl','+232 76 222222') RETURNING id`,
    [teacherPw],
  );
  const teacherId = teacher.rows[0].id as string;
  for (const s of subjects) {
    await q(
      `INSERT INTO teacher_assignments (teacher_id, class_id, subject_id, academic_year_id, is_class_teacher)
       VALUES ($1,$2,$3,(SELECT id FROM academic_years WHERE is_current),$4)`,
      [teacherId, classes['JSS 1'], s.id, s.code === 'ENG'],
    );
  }

  const parentPw = await bcrypt.hash('Parent@2026!', config.auth.bcryptRounds);
  const parent = await q(
    `INSERT INTO users (username, password_hash, role, full_name, phone)
     VALUES ('demo_parent',$1,'parent','Mariama Kamara','+232 76 333333') RETURNING id`,
    [parentPw],
  );
  const guardian = await q(
    `INSERT INTO guardians (user_id, first_name, last_name, phone) VALUES ($1,'Mariama','Kamara','+232 76 333333') RETURNING id`,
    [parent.rows[0].id],
  );

  const studentPw = await bcrypt.hash('Stud@2026!', config.auth.bcryptRounds);
  const adminUser = (await q(`SELECT id FROM users WHERE username = 'demo_admin'`)).rows[0];
  const demoStudents: Array<[string, string, string]> = [
    ['Fatmata', 'Kamara', 'female'], ['Ibrahim', 'Kamara', 'male'], ['Aminata', 'Conteh', 'female'],
    ['Mohamed', 'Sesay', 'male'], ['Kadiatu', 'Bangura', 'female'], ['Alusine', 'Fofanah', 'male'],
  ];
  for (const [i, [first, last, gender]] of demoStudents.entries()) {
    const admissionNo = `2025/${String(i + 1).padStart(4, '0')}`;
    // First two students get portal accounts (one shown in the README)
    const username = i < 2 ? `${first.toLowerCase()}.${admissionNo.replace('/', '')}` : null;
    const userId = username
      ? (await q(
          `INSERT INTO users (username, password_hash, role, full_name) VALUES ($1,$2,'student',$3) RETURNING id`,
          [username, studentPw, `${first} ${last}`],
        )).rows[0].id
      : null;
    const st = await q(
      `INSERT INTO students (user_id, admission_no, first_name, last_name, gender, date_of_birth, class_id,
         stream_id, address)
       VALUES ($1,$2,$3,$4,$5,'2012-05-14',$6,(SELECT id FROM streams WHERE class_id = $6 AND name = 'A'),'Freetown')
       RETURNING id`,
      [userId, admissionNo, first, last, gender, classes['JSS 1']],
    );
    await q(`INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,'mother')`, [guardian.rows[0].id, st.rows[0].id]);

    // Published results across subjects for the first four students
    if (i < 4) {
      for (const [si, s] of subjects.entries()) {
        const def = await q(
          `INSERT INTO assessment_definitions (term_id, name, type, max_marks, weight, subject_id, class_id, created_by)
           VALUES ($1,'Term 1 Test 1','test',20,40,$2,$3,$4) RETURNING id`,
          [terms[0], s.id, classes['JSS 1'], teacherId],
        );
        const score = 10 + ((i * 3 + si * 2) % 10); // 10–19 of 20 marks
        await q(
          `INSERT INTO results (assessment_id, student_id, score, status, entered_by, approved_by, published_at)
           VALUES ($1,$2,$3,'published',$4,$5, now())`,
          [def.rows[0].id, st.rows[0].id, score, teacherId, adminUser.id],
        );
      }
    }
  }

  console.log('Creating timetable…');
  for (let d = 1; d <= 5; d++) {
    for (let p = 0; p < 4; p++) {
      await q(
        `INSERT INTO timetable_slots (class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room)
         VALUES ($1,$2,$3,$4,$5,$6,'Block A')`,
        [classes['JSS 1'], subjects[p % subjects.length].id, teacherId, d,
         `${String(8 + p).padStart(2, '0')}:00`, `${String(8 + p).padStart(2, '0')}:45`],
      );
    }
  }

  console.log('Seeding fees, homework and calendar…');
  await q(
    `INSERT INTO fee_structures (name, amount, term_id, class_id) VALUES ('Tuition', 500.00, $1, NULL)`,
    [terms[0]],
  );
  await q(
    `INSERT INTO fee_structures (name, amount, term_id, class_id) VALUES ('Sports levy', 50.00, $1, $2)`,
    [terms[0], classes['JSS 1']],
  );
  // Invoice the demo class, then pay one invoice in full
  const inv = (await q(
    `INSERT INTO invoices (student_id, term_id, amount_due)
     SELECT s.id, $1, 550 FROM students s WHERE s.class_id = $2 AND s.status = 'active'
     RETURNING id, student_id`,
    [terms[0], classes['JSS 1']],
  )).rows as Array<{ id: string }>;
  if (inv[0]) {
    await q(
      `INSERT INTO payments (invoice_id, amount, method, reference, recorded_by)
       VALUES ($1, 550, 'orange_money', 'OM-88231', (SELECT id FROM users WHERE username = 'demo_admin'))`,
      [inv[0].id],
    );
    await q(`UPDATE invoices SET amount_paid = 550, status = 'paid' WHERE id = $1`, [inv[0].id]);
  }
  await q(
    `INSERT INTO homework (class_id, subject_id, teacher_id, title, description, due_date)
     VALUES ($1, (SELECT id FROM subjects WHERE code = 'ENG'), $2, 'Essay: My favourite place in Freetown',
             'Write one page describing your favourite place. Remember to use describing words.', CURRENT_DATE + 7)`,
    [classes['JSS 1'], teacherId],
  );
  const adminId = (await q(`SELECT id FROM users WHERE username = 'demo_admin'`)).rows[0].id;
  await q(
    `INSERT INTO calendar_events (title, event_type, start_date, end_date, description, created_by) VALUES
     ('Mid-term break','holiday', CURRENT_DATE + 20, CURRENT_DATE + 24, 'School resumes the following Monday.', $1),
     ('Parent-teacher meeting','meeting', CURRENT_DATE + 10, NULL, 'Hall A, 4:00 PM. Attendance strongly encouraged.', $1),
     ('Term 1 examinations begin','exam', CURRENT_DATE + 40, CURRENT_DATE + 47, NULL, $1)`,
    [adminId],
  );

  await q(
    `INSERT INTO announcements (title, body, audience, created_by)
     VALUES ('Welcome to the new term','School resumes on 14 September. Please ensure all fees are settled before the second week.','all',$1)`,
    [adminUser.id],
  );
  await q(
    `INSERT INTO announcements (title, body, audience, class_id, created_by)
     VALUES ('JSS 1 science excursion','JSS 1 students will visit the Tacugama sanctuary on Friday. Permission slips were shared via class message.','class',$1,$2)`,
    [classes['JSS 1'], adminUser.id],
  );

  console.log('\n✅  Demo school ready!');
  console.log('    Login page → select "Freetown Model Academy"');
  console.log('    Admin    → demo_admin    / Admin@2026!');
  console.log('    Teacher  → demo_teacher  / Teach@2026!');
  console.log('    Student  → fatmata.20250001 / Stud@2026!');
  console.log('    Parent   → demo_parent   / Parent@2026!');
  console.log(`    School code: ${reg.code}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => closeAllTenants().catch(() => undefined).then(() => central.end()));
