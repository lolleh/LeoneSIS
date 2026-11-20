/**
 * Seed the LeoneSIS demo dataset: nine real Sierra Leonean sample schools,
 * each with administrators, teachers, parents and students.
 *
 * Usage (from the repo root):
 *   npm run seed:demo                 # add any missing sample schools
 *   npm run seed:demo -- --clean      # first remove all non-sample schools,
 *                                     # then add the sample set
 *   npm run seed:demo -- --reset      # wipe every school (including samples)
 *                                     # and rebuild the sample set from scratch
 *
 * Requires Postgres running (docker compose up -d). Idempotent by school name.
 *
 * All schools share the same demo credentials so switching schools is easy:
 *   admin / Admin@2026!
 *   teacher1 / password      teacher2 / password
 *   parent1 / password       parent2 / password
 *   student1 … student6 / password
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { initCentral, central } from '../apps/api/src/db/central.js';
import { registerSchool, seedDefaultSubjects } from '../apps/api/src/db/provision.js';
import { tenantPool, closeAllTenants } from '../apps/api/src/db/tenant.js';
import { config, dbUrl } from '../apps/api/src/config.js';
import { SUBJECT_CATALOGUE } from '../apps/api/src/data/sierraLeone.js';

const ADMIN_PASSWORD = 'Admin@2026!';
// Students, teachers and parents in every sample school share this password.
const DEMO_USER_PASSWORD = 'password';
// Shared school-admin account that works in every school database.
const CROSS_SCHOOL_ADMIN = { username: 'vlolleh', password: 'password', fullName: 'Vamba Lolleh' };
const DEPRECATED_ADMIN_USERNAME = 'vllleh'; // earlier typo — removed on each seed run

/** Crest files stored in scripts/school-logos, keyed by exact school name. */
const SCHOOL_LOGOS: Record<string, string> = {
  'Albert Academy': 'albert-academy.jpeg',
  'Annie Walsh Memorial School': 'annie-walsh.png',
  'Christ the King College (CKC)': 'ckc.jpeg',
  'Holy Trinity Secondary School': 'holy-trinity.jpeg',
  'Koidu Girls Secondary School': 'koidu.jpeg',
  'Sierra Leone Grammar School': 'sierra-leone-grammar.png',
};

const TEACHER_PASSWORD = DEMO_USER_PASSWORD;
const PARENT_PASSWORD = DEMO_USER_PASSWORD;
const STUDENT_PASSWORD = DEMO_USER_PASSWORD;

type Level = 'primary' | 'jss' | 'sss';

interface SchoolSpec {
  name: string;
  schoolType: string;
  educationLevel: string;
  address: string;
  district: string;
  region: string;
  headteacher: string;
  primaryColor: string;
  secondaryColor: string;
  levels: Level[];
}

/** Providence is the only sample school with a Primary section. */
const SCHOOLS: SchoolSpec[] = [
  {
    name: 'Holy Trinity Secondary School', schoolType: 'government_assisted', educationLevel: 'jss_sss',
    address: '105 Sir Samuel Lewis Road, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Rev. Mrs. Esther Kabba', primaryColor: '#0f766e', secondaryColor: '#2dd4bf',
    levels: ['jss', 'sss'],
  },
  {
    name: 'Prince of Wales Secondary School', schoolType: 'government', educationLevel: 'jss_sss',
    address: 'Cox Town Road, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Mr. Alpha Barrie', primaryColor: '#1d4ed8', secondaryColor: '#60a5fa',
    levels: ['jss', 'sss'],
  },
  {
    name: 'Sierra Leone Grammar School', schoolType: 'government_assisted', educationLevel: 'jss_sss',
    address: '31 Leicester Road, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Mr. Sorious Macauley', primaryColor: '#6d28d9', secondaryColor: '#a78bfa',
    levels: ['jss', 'sss'],
  },
  {
    name: 'Annie Walsh Memorial School', schoolType: 'government_assisted', educationLevel: 'jss_sss',
    address: 'Salesian Road, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Mrs. Christiana Cummings', primaryColor: '#be185d', secondaryColor: '#f472b6',
    levels: ['jss', 'sss'],
  },
  {
    name: 'Albert Academy', schoolType: 'mission', educationLevel: 'jss_sss',
    address: '15 Rose Street, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Mr. Jonathan Kposowa', primaryColor: '#b45309', secondaryColor: '#fbbf24',
    levels: ['jss', 'sss'],
  },
  {
    name: "St. Joseph's Secondary School", schoolType: 'mission', educationLevel: 'jss_sss',
    address: 'Syke Street, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Sr. Mary Bennett', primaryColor: '#4338ca', secondaryColor: '#818cf8',
    levels: ['jss', 'sss'],
  },
  {
    name: 'Providence International High School', schoolType: 'private', educationLevel: 'combined',
    address: '18 Spur Road, Wilberforce, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Dr. Olivia Johnson', primaryColor: '#047857', secondaryColor: '#34d399',
    levels: ['primary', 'jss', 'sss'],
  },
  {
    name: 'Koidu Girls Secondary School', schoolType: 'government', educationLevel: 'jss_sss',
    address: 'Tankoro Road, Koidu', district: 'Kono', region: 'eastern',
    headteacher: 'Mrs. Hawa Kallon', primaryColor: '#9d174d', secondaryColor: '#fb7185',
    levels: ['jss', 'sss'],
  },
  {
    name: 'Christ the King College (CKC)', schoolType: 'mission', educationLevel: 'jss_sss',
    address: 'Brookfields, Freetown', district: 'Western Area Urban', region: 'western_area',
    headteacher: 'Br. Augustine Davies', primaryColor: '#1e3a8a', secondaryColor: '#3b82f6',
    levels: ['jss', 'sss'],
  },
];

const TEACHERS = [
  ['Ada', 'Thompson', 'B.Ed. Mathematics, Fourah Bay College, 2016'],
  ['Sadio', 'Kamara', 'B.A. English, University of Sierra Leone, 2018 · PGDE, 2020'],
];
const PARENTS = [
  ['Mariama', 'Kamara', '+232 76 330 001'],
  ['Fatmata', 'Sesay', '+232 76 330 002'],
];
const STUDENTS: Array<[string, string, 'female' | 'male']> = [
  ['Fatmata', 'Kamara', 'female'], ['Ibrahim', 'Kamara', 'male'],
  ['Aminata', 'Conteh', 'female'], ['Mohamed', 'Sesay', 'male'],
  ['Kadiatu', 'Bangura', 'female'], ['Alusine', 'Fofanah', 'male'],
];

const termDates: Array<[string, string]> = [
  ['2025-09-14', '2025-12-18'], ['2026-01-05', '2026-04-02'], ['2026-04-27', '2026-07-31'],
];

/** Remove schools and their tenant databases (demo reset only). */
async function cleanOtherSchools(resetAll = false) {
  await closeAllTenants();
  const { rows } = await central.query<{ code: string; name: string; db_name: string }>(
    `SELECT code, name, db_name FROM schools`,
  );
  const keep = new Set(SCHOOLS.map((s) => s.name));
  const doomed = resetAll ? rows : rows.filter((r) => !keep.has(r.name));
  for (const school of doomed) {
    const admin = new Client({ connectionString: dbUrl('postgres') });
    try {
      await admin.connect();
      await admin.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [school.db_name],
      );
      await admin.query(`DROP DATABASE IF EXISTS "${school.db_name}"`);
    } finally { await admin.end(); }
    await central.query(`DELETE FROM schools WHERE code = $1`, [school.code]);
    console.log(`  removed ${school.name} (${school.code})`);
  }
  console.log(`Cleaned ${doomed.length} non-sample school(s).`);
}

async function seedSchool(spec: SchoolSpec) {
  console.log(`\nSeeding ${spec.name}…`);
  const reg = await registerSchool({
    name: spec.name,
    registrationNo: `SL-MOE-2026-${spec.name.slice(0, 3).toUpperCase()}`,
    schoolType: spec.schoolType,
    educationLevel: spec.educationLevel,
    address: spec.address,
    district: spec.district,
    region: spec.region,
    headteacherName: spec.headteacher,
    primaryColor: spec.primaryColor,
    secondaryColor: spec.secondaryColor,
    academicYear: { name: '2025/2026', startDate: '2025-09-01', endDate: '2026-07-31' },
    admin: { username: 'admin', password: ADMIN_PASSWORD, fullName: spec.headteacher },
  });
  await seedDefaultSubjects(reg.dbName);
  const { query: q } = await tenantPool(reg.dbName);

  // The structural migration creates all 12 standard classes for every school;
  // secondary-only schools keep JSS/SSS only.
  if (!spec.levels.includes('primary')) {
    await q(`DELETE FROM classes WHERE level = 'primary'`);
  }

  for (const t of (await q(`SELECT id, seq FROM terms ORDER BY seq`)).rows) {
    const [start, end] = termDates[t.seq - 1] ?? termDates[0];
    await q(`UPDATE terms SET start_date = $1, end_date = $2 WHERE id = $3`, [start, end, t.id]);
  }
  const terms = (await q(`SELECT id FROM terms ORDER BY seq`)).rows.map((r: any) => r.id as string);
  // Give classes a global sequence so lists read PS 1-6, JSS 1-3, SSS 1-3.
  const levelOffset: Record<Level, number> = { primary: 0, jss: 6, sss: 9 };
  const nameSeq = (c: { name: string }) => Number(c.name.replace(/[^0-9]/g, '')) || 0;
  const classRows = (await q(`SELECT id, name, level FROM classes`)).rows as Array<{ id: string; name: string; level: Level }>;
  for (const c of classRows) {
    await q(`UPDATE classes SET seq = $1 WHERE id = $2`, [levelOffset[c.level] + nameSeq(c), c.id]);
  }
  classRows.sort((a, b) => levelOffset[a.level] + nameSeq(a) - (levelOffset[b.level] + nameSeq(b)));
  for (let i = 0; i < classRows.length - 1; i += 1) {
    await q(`UPDATE classes SET next_class_id = $1 WHERE id = $2`, [classRows[i + 1].id, classRows[i].id]);
  }
  const classes = new Map(classRows.map((c) => [c.name, c]));
  const adminId = (await q(`SELECT id FROM users WHERE username = 'admin'`)).rows[0].id as string;

  // Link each level's national-curriculum subjects to that level's classes.
  const allSubjects = (await q(`SELECT id, code, name FROM subjects`)).rows as Array<{ id: string; code: string; name: string }>;
  for (const c of classRows) {
    for (const ref of SUBJECT_CATALOGUE[c.level]) {
      const subject = allSubjects.find((s) => s.code === ref.code);
      if (subject) {
        await q(`INSERT INTO class_subjects (class_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [c.id, subject.id]);
      }
    }
  }

  // Teachers with qualifications and class assignments.
  const teacherIds: string[] = [];
  for (const [i, [first, last, quals]] of TEACHERS.entries()) {
    const hash = await bcrypt.hash(TEACHER_PASSWORD, config.auth.bcryptRounds);
    const u = await q(
      `INSERT INTO users (username, password_hash, role, full_name, email, qualifications)
       VALUES ($1,$2,'teacher',$3,$4,$5) RETURNING id`,
      [`teacher${i + 1}`, hash, `${first} ${last}`, `teacher${i + 1}@leonesis.sl`, quals],
    );
    const tid = u.rows[0].id as string;
    teacherIds.push(tid);
    const target = classes.get(i === 0 ? (spec.levels.includes('jss') ? 'JSS 1' : 'SSS 1') : 'SSS 1');
    if (target) {
      for (const ref of SUBJECT_CATALOGUE[target.level].slice(0, 3)) {
        const subject = allSubjects.find((s) => s.code === ref.code);
        if (!subject) continue;
        await q(
          `INSERT INTO teacher_assignments (teacher_id, class_id, subject_id, academic_year_id, is_class_teacher)
           VALUES ($1,$2,$3,(SELECT id FROM academic_years WHERE is_current),$4)`,
          [tid, target.id, subject.id, i === 0],
        );
      }
    }
  }

  // Two parent accounts, each linked to a different group of children.
  const guardianIds: string[] = [];
  for (const [i, [first, last, phone]] of PARENTS.entries()) {
    const hash = await bcrypt.hash(PARENT_PASSWORD, config.auth.bcryptRounds);
    const u = await q(
      `INSERT INTO users (username, password_hash, role, full_name, phone) VALUES ($1,$2,'parent',$3,$4) RETURNING id`,
      [`parent${i + 1}`, hash, `${first} ${last}`, phone],
    );
    const g = await q(
      `INSERT INTO guardians (user_id, first_name, last_name, phone, occupation)
       VALUES ($1,$2,$3,$4,'parent') RETURNING id`,
      [u.rows[0].id, first, last, phone],
    );
    guardianIds.push(g.rows[0].id as string);
  }

  // Students spread across the school's sections, with portal accounts and rooms.
  const studentIds: string[] = [];
  const studentUserIds: string[] = [];
  for (const [i, [first, last, gender]] of STUDENTS.entries()) {
    const level: Level = spec.levels.includes('primary')
      ? (i < 2 ? 'primary' : i < 4 ? 'jss' : 'sss')
      : (i < 3 ? 'jss' : 'sss');
    const classNames = classRows.filter((c) => c.level === level).map((c) => c.name);
    const cls = classes.get(classNames[i % Math.max(classNames.length, 1)])!;
    const admissionNo = `2025/${String(i + 1).padStart(4, '0')}`;
    const hash = await bcrypt.hash(STUDENT_PASSWORD, config.auth.bcryptRounds);
    const u = await q(
      `INSERT INTO users (username, password_hash, role, full_name) VALUES ($1,$2,'student',$3) RETURNING id`,
      [`student${i + 1}`, hash, `${first} ${last}`],
    );

    // SSS students get a stream; every student gets one of their class/stream's rooms.
    let streamId: string | null = null;
    if (level === 'sss') {
      const streams = (await q(`SELECT id, name FROM streams WHERE class_id = $1 ORDER BY name`, [cls.id])).rows;
      const named = streams.filter((s: any) => ['Science', 'Commerce', 'Art'].includes(s.name));
      const chosen = named.length ? named[i % named.length] : streams[0];
      streamId = chosen?.id ?? null;
    }
    const room = (await q(
      `SELECT id FROM rooms WHERE class_id = $1 AND stream_id IS NOT DISTINCT FROM $2 ORDER BY name LIMIT 1`,
      [cls.id, streamId],
    )).rows[0];

    const st = await q(
      `INSERT INTO students (user_id, admission_no, first_name, last_name, gender, date_of_birth,
         class_id, stream_id, room_id, address, admission_date)
       VALUES ($1,$2,$3,$4,$5,'2011-05-14',$6,$7,$8,$9,CURRENT_DATE) RETURNING id`,
      [u.rows[0].id, admissionNo, first, last, gender, cls.id, streamId, room?.id ?? null, spec.district],
    );
    const studentId = st.rows[0].id as string;
    studentIds.push(studentId);
    studentUserIds.push(u.rows[0].id as string);
    await q(
      `INSERT INTO guardian_students (guardian_id, student_id, relationship) VALUES ($1,$2,$3)`,
      [guardianIds[i < 3 ? 0 : 1], studentId, i < 3 ? 'mother' : 'father'],
    );

    // A couple of published results so dashboards and report cards have data.
    if (i < 3) {
      const refs = SUBJECT_CATALOGUE[level].slice(0, 2);
      for (const [si, ref] of refs.entries()) {
        const subject = allSubjects.find((s) => s.code === ref.code);
        if (!subject) continue;
        const def = await q(
          `INSERT INTO assessment_definitions (term_id, name, type, max_marks, weight, subject_id, class_id, created_by)
           VALUES ($1,'Term 1 Test 1','test',20,40,$2,$3,$4) RETURNING id`,
          [terms[0], subject.id, cls.id, teacherIds[0]],
        );
        await q(
          `INSERT INTO results (assessment_id, student_id, score, status, entered_by, approved_by, published_at)
           VALUES ($1,$2,$3,'published',$4,$5,now())`,
          [def.rows[0].id, studentId, 12 + ((i + si) % 7), teacherIds[0], adminId],
        );
      }
    }
  }

  // Conversations: one individual thread with the first student and one
  // class-wide thread, so students have messages they can reply to.
  const startConversation = async (subject: string, body: string, recipients: string[]) => {
    const c = await q(`INSERT INTO conversations (subject, created_by) VALUES ($1,$2) RETURNING id`, [subject, teacherIds[0]]);
    const cid = c.rows[0].id as string;
    for (const uid of [...new Set([teacherIds[0], ...recipients])]) {
      await q(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [cid, uid]);
    }
    await q(`INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1,$2,$3)`, [cid, teacherIds[0], body]);
    for (const uid of recipients) {
      await q(
        `INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,'message',$2,$3,'/messages')`,
        [uid, subject, body.slice(0, 160)],
      );
    }
  };
  await startConversation(
    'Welcome to LeoneSIS',
    'Hello! Welcome to the new term. Reply here if you have any questions about your classes or assignments.',
    studentUserIds.slice(0, 1),
  );
  await startConversation(
    'Class notice',
    'Reminder: please bring your notebook and pen to every lesson. You can reply to this group message with any questions.',
    studentUserIds,
  );

  // Today's attendance for the first JSS class (or first class).
  const mainClass = classes.get(spec.levels.includes('jss') ? 'JSS 1' : classRows[0].name)!;
  const day = new Date().toISOString().slice(0, 10);
  for (const [i, sid] of studentIds.entries()) {
    await q(
      `INSERT INTO attendance (student_id, class_id, attendance_date, session, status, marked_by)
       VALUES ($1,$2,$3,'general',$4,$5)
       ON CONFLICT (student_id, attendance_date, session, subject_id) DO NOTHING`,
      [sid, mainClass.id, day, i === 3 ? 'absent' : i === 5 ? 'late' : 'present', teacherIds[0]],
    );
  }

  // A small amount of academic life.
  await q(
    `INSERT INTO announcements (title, body, audience, created_by)
     VALUES ('Welcome to the new term','School resumes on 14 September. Please ensure all fees are settled before the second week.','all',$1)`,
    [adminId],
  );
  await q(
    `INSERT INTO homework (class_id, subject_id, teacher_id, title, description, due_date)
     VALUES ($1,(SELECT id FROM subjects WHERE code='ENG'),$2,'Essay: My favourite place in Freetown',
             'Write one page describing your favourite place.',$3)`,
    [mainClass.id, teacherIds[0], day],
  );
  await q(
    `INSERT INTO calendar_events (title, event_type, start_date, description, created_by)
     VALUES ('Mid-term break','holiday',$2,'School resumes the following Monday.',$1)`,
    [adminId, day],
  );
  await q(`INSERT INTO fee_structures (name, amount, term_id) VALUES ('Tuition', 500.00, $1)`, [terms[0]]);

  console.log(`  code ${reg.code} · ${classRows.length} classes · ${studentIds.length} students · 2 teachers · 2 parents`);
}

/** Attach each school's crest so the login page shows it when that school is chosen. */
async function ensureSchoolLogos() {
  const sourceDir = fileURLToPath(new URL('./school-logos/', import.meta.url));
  const targetDir = path.join(config.uploads.dir, 'logos');
  fs.mkdirSync(targetDir, { recursive: true });
  let applied = 0;
  for (const [name, file] of Object.entries(SCHOOL_LOGOS)) {
    const src = path.join(sourceDir, file);
    if (!fs.existsSync(src)) continue;
    const { rows } = await central.query<{ code: string }>(`SELECT code FROM schools WHERE name = $1`, [name]);
    if (!rows.length) continue;
    const code = rows[0].code;
    const ext = path.extname(file).toLowerCase();
    fs.copyFileSync(src, path.join(targetDir, `${code}${ext}`));
    await central.query(
      `UPDATE schools SET logo_path = $1, updated_at = now() WHERE code = $2`,
      [`logos/${code}${ext}`, code],
    );
    applied += 1;
  }
  console.log(`School logos applied to ${applied} school(s).`);
}

/** Students, teachers and parents use one shared demo password in every school. */
async function ensureCommonPasswords() {
  const { rows } = await central.query<{ db_name: string }>(`SELECT db_name FROM schools`);
  const hash = await bcrypt.hash(DEMO_USER_PASSWORD, config.auth.bcryptRounds);
  let changed = 0;
  for (const school of rows) {
    const { query: q } = await tenantPool(school.db_name);
    const r = await q(
      `UPDATE users SET password_hash = $1, must_change_password = false
       WHERE role IN ('student','teacher','parent')`,
      [hash],
    );
    changed += r.rowCount ?? 0;
  }
  console.log(`Demo passwords: "${DEMO_USER_PASSWORD}" set for ${changed} student/teacher/parent account(s).`);
}

/**
 * School databases are isolated, so a "login to any school" account has to be
 * present in every one of them. Run this after seeding (and on every seed run)
 * so the account survives --reset and reaches newly created schools too.
 */
async function ensureCrossSchoolAdmin() {
  const { rows } = await central.query<{ db_name: string }>(`SELECT db_name FROM schools`);
  const hash = await bcrypt.hash(CROSS_SCHOOL_ADMIN.password, config.auth.bcryptRounds);
  let created = 0;
  let updated = 0;
  let removedOld = 0;
  for (const school of rows) {
    const { query: q } = await tenantPool(school.db_name);
    const old = await q(`DELETE FROM users WHERE username = $1`, [DEPRECATED_ADMIN_USERNAME]);
    removedOld += old.rowCount ?? 0;
    const existing = (await q(`SELECT id FROM users WHERE username = $1`, [CROSS_SCHOOL_ADMIN.username])).rows[0];
    if (existing) {
      await q(
        `UPDATE users SET full_name = $1, role = 'admin', status = 'active', password_hash = $2 WHERE id = $3`,
        [CROSS_SCHOOL_ADMIN.fullName, hash, existing.id],
      );
      updated += 1;
    } else {
      await q(
        `INSERT INTO users (username, password_hash, role, full_name, status)
         VALUES ($1,$2,'admin',$3,'active')`,
        [CROSS_SCHOOL_ADMIN.username, hash, CROSS_SCHOOL_ADMIN.fullName],
      );
      created += 1;
    }
  }
  console.log(`\nCross-school admin "${CROSS_SCHOOL_ADMIN.username}": created in ${created}, verified in ${updated} school(s)${removedOld ? `, removed ${removedOld} old typo account(s)` : ''}.`);
}

async function main() {
  await initCentral();
  if (process.argv.includes('--reset')) await cleanOtherSchools(true);
  else if (process.argv.includes('--clean')) await cleanOtherSchools(false);

  for (const spec of SCHOOLS) {
    const { rows } = await central.query(`SELECT code FROM schools WHERE name = $1`, [spec.name]);
    if (rows.length) {
      console.log(`Already present: ${spec.name} (${rows[0].code}) — skipping.`);
      continue;
    }
    await seedSchool(spec);
  }

  console.log('\n✅  Sample schools ready');
  console.log('   Providence International High School — Primary + JSS + SSS');
  console.log('   The other eight schools — JSS + SSS only');
  console.log('   Login: select a school, then use any of:');
  console.log('     admin / Admin@2026!');
  console.log(`     teacher1 or teacher2 / ${DEMO_USER_PASSWORD}`);
  console.log(`     parent1 or parent2 / ${DEMO_USER_PASSWORD}`);
  console.log(`     student1 … student6 / ${DEMO_USER_PASSWORD}`);

  // Always run: reaches existing schools even when seeding was skipped.
  await ensureCommonPasswords();
  await ensureCrossSchoolAdmin();
  await ensureSchoolLogos();
  console.log(`   All schools: ${CROSS_SCHOOL_ADMIN.username} / ${CROSS_SCHOOL_ADMIN.password} (Vamba Lolleh, admin)`);
}

main()
  .catch((err) => { console.error('Seed failed:', err); process.exitCode = 1; })
  .finally(() => closeAllTenants().catch(() => undefined).then(() => central.end()));
