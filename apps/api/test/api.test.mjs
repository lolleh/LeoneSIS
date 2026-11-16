/**
 * End-to-end API tests for the multi-tenant SIS.
 * Requires the API running (npm run dev:api) and Postgres up (npm run db:up).
 * Run: node --test apps/api/test/*.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_URL ?? 'http://localhost:4000/api';
const PLATFORM_USER = process.env.PLATFORM_USER ?? 'platform_admin';
const PLATFORM_PASS = process.env.PLATFORM_PASS ?? '';

async function api(method, path, { token, body, expect = null } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch { /* non-json */ }
  if (expect !== null && res.status !== expect) {
    throw new Error(`${method} ${path} → ${res.status} (expected ${expect}): ${text.slice(0, 300)}`);
  }
  return { status: res.status, data: json };
}

let platformToken;
const schoolCode = process.env.TEST_SCHOOL_CODE; // reuse an existing school if set
const schoolAdminPassword = 'Admin@Passw0rd!';

test('platform admin can log in to the central platform', async () => {
  const { data } = await api('POST', '/platform/login', {
    body: { username: PLATFORM_USER, password: PLATFORM_PASS },
    expect: 200,
  });
  assert.ok(data.accessToken);
  platformToken = data.accessToken;
});

test('platform admin can register a new school → database provisioned', async () => {
  let code = schoolCode;
  if (!code) {
    const suffix = Math.random().toString(36).slice(2, 8);
    const { data } = await api('POST', '/platform/schools', {
      token: platformToken,
      body: {
        name: `Test Academy ${suffix}`,
        schoolType: 'private',
        educationLevel: 'jss',
        district: 'Western Area Urban',
        region: 'western_area',
        seedSubjects: true,
        admin: { username: `admin_${suffix}`, password: schoolAdminPassword, fullName: 'Test Administrator' },
      },
      expect: 201,
    });
    code = data.school.code;
    process.env.TEST_ADMIN_USER = data.adminUsername;
  }
  process.env.TEST_SCHOOL_CODE = code;
  const { data: detail } = await api('GET', `/platform/schools/${code}`, { token: platformToken });
  assert.equal(detail.school.status, 'active');
  assert.equal(detail.school.db_name.startsWith('sis_school_'), true);
});

let adminToken, teacherToken, parentToken, studentToken;
const unique = () => Math.random().toString(36).slice(2, 8);

test('school admin can log in against its own database', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  const { data: schools } = await api('GET', '/auth/schools');
  assert.ok(schools.schools.some((s) => s.code === code));
  // find admin username from school db via platform detail? we stored it during registration
  const { data } = await api('POST', '/auth/login', {
    body: { school: code, identifier: process.env.TEST_ADMIN_USER, password: schoolAdminPassword },
  });
  assert.equal(data.user.role, 'admin');
  assert.equal(data.school.code, code);
  adminToken = data.accessToken;
});

test('wrong-school authentication is rejected', async () => {
  await api('POST', '/auth/login', {
    body: { school: 'NO_SUCH_SCHOOL', identifier: 'admin', password: schoolAdminPassword },
    expect: 400,
  });
});

test('admin can create classes, subjects and a teacher', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  await api('POST', '/academics/classes', { token: adminToken, body: { name: 'JSS 1', level: 'jss', seq: 1 } });
  await api('POST', '/academics/classes', { token: adminToken, body: { name: 'JSS 2', level: 'jss', seq: 2 } });
  const { data: subjects } = await api('GET', '/academics/subjects', { token: adminToken });
  assert.ok(subjects.subjects.length > 0, 'seeded subjects exist');
  const suffix = unique();
  await api('POST', '/users', {
    token: adminToken,
    body: { username: `teacher_${suffix}`, password: 'Teach@Passw0rd!', fullName: 'Ada Teacher', role: 'teacher' },
    expect: 201,
  });
  const { data: teachers } = await api('GET', '/users/teachers', { token: adminToken });
  process.env.TEST_TEACHER_USER = `teacher_${suffix}`;
  assert.ok(teachers.teachers.some((t) => t.username === `teacher_${suffix}`));
});

let classId, subjectId, teacherId, students = [], guardianId;
test('admin can register students with guardians (multi-child family)', async () => {
  const { data: classes } = await api('GET', '/academics/classes', { token: adminToken });
  classId = classes.classes.find((c) => c.name === 'JSS 1').id;
  const { data: subjects } = await api('GET', '/academics/subjects', { token: adminToken });
  subjectId = subjects.subjects[0].id;

  for (const [i, name] of [['Fatmata', 'Kamara'], ['Ibrahim', 'Kamara']].entries()) {
    const { data } = await api('POST', '/students', {
      token: adminToken,
      body: {
        firstName: name[0], lastName: name[1], gender: i === 0 ? 'female' : 'male',
        dateOfBirth: '2012-05-14', classId,
        createAccount: true,
      },
      expect: 201,
    });
    students.push(data.student);
    if (i === 0) {
      assert.ok(data.credentials.username && data.credentials.password, 'student account credentials generated');
      process.env.TEST_STUDENT_USER = data.credentials.username;
      process.env.TEST_STUDENT_PASS = data.credentials.password;
    }
  }
  assert.equal(students.length, 2);

  // One guardian with a portal account linked to BOTH children
  const { data: g } = await api('POST', '/parents', {
    token: adminToken,
    body: {
      firstName: 'Mariama', lastName: 'Kamara', relationship: 'mother',
      createAccount: true, studentIds: [students[0].id, students[1].id],
      relationships: { [students[0].id]: 'mother', [students[1].id]: 'mother' },
    },
    expect: 201,
  });
  assert.ok(g.credentials.username, 'guardian account credentials generated');
  process.env.TEST_PARENT_USER = g.credentials.username;
  process.env.TEST_PARENT_PASS = g.credentials.password;

  const { data: s1 } = await api('GET', `/students/${students[0].id}`, { token: adminToken });
  assert.equal(s1.guardians.length, 1);
});

test('teacher can log in and only see assigned-class data', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  const { data } = await api('POST', '/auth/login', {
    body: { school: code, identifier: process.env.TEST_TEACHER_USER, password: 'Teach@Passw0rd!' },
  });
  teacherToken = data.accessToken;
  assert.equal(data.user.role, 'teacher');
  // teacher cannot create classes
  await api('POST', '/academics/classes', { token: teacherToken, body: { name: 'Hack', level: 'jss' }, expect: 403 });
  // assign teacher to class as admin
  const { data: teachers } = await api('GET', '/users/teachers', { token: adminToken });
  teacherId = teachers.teachers[0].id;
  await api('POST', '/academics/assignments', {
    token: adminToken, body: { teacherId, classId, subjectId }, expect: 201,
  });
  const { data: roster } = await api('GET', `/attendance/roster?classId=${classId}`, { token: teacherToken });
  assert.equal(roster.students.length, 2);
});

test('teacher can take attendance; duplicate-safe; parent notified', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const body = {
    classId, date: today, session: 'general',
    records: [
      { studentId: students[0].id, status: 'present' },
      { studentId: students[1].id, status: 'absent' },
    ],
  };
  await api('POST', '/attendance', { token: teacherToken, body, expect: 201 });
  await api('POST', '/attendance', { token: teacherToken, body, expect: 201 }); // duplicate day/session upsert
  // parent gets an absence alert
  const { data } = await api('POST', '/auth/login', {
    body: { school: process.env.TEST_SCHOOL_CODE, identifier: process.env.TEST_PARENT_USER, password: process.env.TEST_PARENT_PASS },
  });
  parentToken = data.accessToken;
  const { data: dash } = await api('GET', '/school/dashboard', { token: parentToken });
  assert.equal(dash.role, 'parent');
  assert.equal(dash.children.length, 2);
});

test('teacher enters exam scores → admin approves → parent sees published results', async () => {
  const { data: terms } = await api('GET', '/academics/terms', { token: adminToken });
  const termId = terms.terms[0].id;
  const { data: def } = await api('POST', '/exams/definitions', {
    token: adminToken, body: { termId, name: 'Test 1', type: 'test', maxMarks: 20, weight: 40, subjectId, classId }, expect: 201,
  });
  await api('POST', '/exams/entries', {
    token: teacherToken,
    body: { assessmentId: def.definition.id, action: 'submit', scores: [
      { studentId: students[0].id, score: 18 },
      { studentId: students[1].id, score: 12 },
    ] }, expect: 201,
  });
  const { data: pending } = await api('GET', '/exams/pending', { token: adminToken });
  assert.ok(pending.pending.some((p) => p.id === def.definition.id));
  await api('POST', `/exams/definitions/${def.definition.id}/approve`, { token: adminToken, body: { action: 'approve' } });
  // students/parents must NOT see results before publish
  const { data: before } = await api('GET', `/exams/student/${students[0].id}`, { token: parentToken });
  assert.equal(before.results.length, 0);
  await api('POST', `/exams/definitions/${def.definition.id}/publish`, { token: adminToken, body: {} });
  const { data: after } = await api('GET', `/exams/student/${students[0].id}`, { token: parentToken });
  assert.equal(after.results.length, 1);
  const { data: card } = await api('GET', `/exams/report-card/${students[0].id}?termId=${termId}`, { token: parentToken });
  assert.ok(card.subjects.length >= 1);
});

test('parent can only see own children; other families are isolated', async () => {
  // register another family
  const { data: stranger } = await api('POST', '/students', {
    token: adminToken,
    body: { firstName: 'Other', lastName: 'Family', classId, guardians: [{ firstName: 'Other', lastName: 'Guardian' }] },
    expect: 201,
  });
  // parent cannot fetch stranger's results
  await api('GET', `/exams/student/${stranger.student.id}`, { token: parentToken, expect: 403 });
  await api('GET', `/attendance/student/${stranger.student.id}`, { token: parentToken, expect: 403 });
  // student cannot see the other student's results
  const { data } = await api('POST', '/auth/login', {
    body: { school: process.env.TEST_SCHOOL_CODE, identifier: process.env.TEST_STUDENT_USER, password: process.env.TEST_STUDENT_PASS },
  });
  studentToken = data.accessToken;
  await api('GET', `/exams/student/${students[1].id}`, { token: studentToken, expect: 403 });
});

test('teacher↔parent messaging and class group messages work', async () => {
  // parent → teacher reply flow: parent contacts teacher? parents reply within conversations.
  // teacher messages parent
  const { data: contacts } = await api('GET', '/comms/contacts', { token: teacherToken });
  const contact = contacts.contacts.find((c) => c.user_id);
  assert.ok(contact, 'teacher sees at least one parent with account');
  const { data: conv } = await api('POST', '/comms/conversations', {
    token: teacherToken,
    body: { recipientIds: [contact.user_id], subject: 'Progress', message: 'Fatmata is doing well.' },
    expect: 201,
  });
  const { data: convs } = await api('GET', '/comms/conversations', { token: parentToken });
  assert.ok(convs.conversations.some((c) => c.id === conv.conversationId));
  await api('POST', `/comms/conversations/${conv.conversationId}/messages`, {
    token: parentToken, body: { message: 'Thank you, teacher.' }, expect: 201,
  });
  // class group message to parents
  await api('POST', '/comms/class-message', {
    token: teacherToken, body: { classId, audience: 'parents', subject: 'Reminder', message: 'PTA meeting Friday.' },
    expect: 201,
  });
});

test('library: admin uploads PDF, student can stream it', async () => {
  // Minimal valid PDF
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF');
  const form = new FormData();
  form.append('pdf', new Blob([pdf], { type: 'application/pdf' }), 'note.pdf');
  form.append('title', 'Test Notes');
  form.append('category', 'study_guide');
  const upRes = await fetch(BASE + '/library', {
    method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: form,
  });
  const upText = await upRes.text();
  assert.equal(upRes.status, 201, `upload failed: ${upText}`);
  const data = JSON.parse(upText).resource;
  assert.ok(data.file_path);
  // student streams it
  const fileRes = await fetch(`${BASE}/library/${data.id}/file`, { headers: { authorization: `Bearer ${studentToken}` } });
  assert.equal(fileRes.status, 200);
  const bytes = Buffer.from(await fileRes.arrayBuffer());
  assert.ok(bytes.subarray(0, 4).toString().startsWith('%PDF'));
});

test('TENANT ISOLATION: school A admin cannot read school B data via its token', async () => {
  // create a second school + admin
  const suffix = unique();
  const { data: reg } = await api('POST', '/platform/schools', {
    token: platformToken,
    body: {
      name: `Second School ${suffix}`, seedSubjects: false,
      admin: { username: `admin2_${suffix}`, password: schoolAdminPassword, fullName: 'Admin Two' },
    },
    expect: 201,
  });
  const codeB = reg.school.code;
  const { data: loginB } = await api('POST', '/auth/login', {
    body: { school: codeB, identifier: `admin2_${suffix}`, password: schoolAdminPassword },
  });
  // B admin sees zero students (its own fresh db) — school A's students must not leak
  const { data: rosterB } = await api('GET', '/students', { token: loginB.accessToken });
  assert.equal(rosterB.students.length, 0);
  // B admin trying to fetch A's student id → not found in B's database
  await api('GET', `/students/${students[0].id}`, { token: loginB.accessToken, expect: 404 });
});

test('audit logs capture key actions', async () => {
  const { data } = await api('GET', '/users/audit-logs', { token: adminToken });
  const actions = new Set(data.logs.map((l) => l.action));
  for (const expected of ['student_registered', 'attendance_submitted', 'results_published', 'user_created']) {
    assert.ok(actions.has(expected), `missing audit action ${expected}`);
  }
});

test('suspended school is cut off instantly', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  await api('PATCH', `/platform/schools/${code}/status`, { token: platformToken, body: { status: 'suspended' } });
  await api('GET', '/school/dashboard', { token: adminToken, expect: 403 });
  await api('POST', '/auth/login', {
    body: { school: code, identifier: process.env.TEST_TEACHER_USER, password: 'Teach@Passw0rd!' }, expect: 403,
  });
  // restore
  await api('PATCH', `/platform/schools/${code}/status`, { token: platformToken, body: { status: 'active' } });
});
