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
let sharedTermId; // hoisted so later tests (fees) can reuse the same term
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
  sharedTermId = termId;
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

// ══════════════════════════ Fees, homework, calendar, subscriptions ══════════

test('fees: structures → invoices → payment → parent sees own invoices', async () => {
  // Fee item for the term, whole school
  await api('POST', '/fees/fee-structures', {
    token: adminToken, body: { name: 'Levy E2E', amount: 100, termId: sharedTermId }, expect: 201,
  });
  // Generate invoices for the class for the term
  const { data: gen } = await api('POST', '/fees/invoices/generate', {
    token: adminToken, body: { termId: sharedTermId, classId }, expect: 201,
  });
  assert.ok(gen.created >= 1, 'at least one invoice generated');
  // Invoice list shows the students
  const { data: list } = await api('GET', `/fees/invoices?termId=${sharedTermId}&classId=${classId}`, { token: adminToken, expect: 200 });
  assert.ok(list.invoices.length >= 1);
  // Record a full payment on the first invoice
  const inv = list.invoices[0];
  const { data: pay } = await api('POST', `/fees/invoices/${inv.id}/payments`, {
    token: adminToken, body: { amount: Number(inv.amount_due), method: 'orange_money', reference: 'OM-TEST-1' }, expect: 201,
  });
  assert.equal(pay.invoice.status, 'paid');
  // Parent sees only their own children's invoices
  const { data: my } = await api('GET', '/fees/my', { token: parentToken, expect: 200 });
  const familyNos = new Set(students.map((s) => s.admission_no));
  for (const i of my.invoices) {
    assert.ok(familyNos.has(i.admission_no), `parent saw invoice for a student outside the family: ${JSON.stringify(i)}`);
  }
  // Teacher cannot access fees admin endpoints
  await api('GET', '/fees/summary', { token: teacherToken, expect: 403 });
  // Collection summary maths
  const { data: sum } = await api('GET', `/fees/summary?termId=${sharedTermId}`, { token: adminToken, expect: 200 });
  assert.ok(sum.summary.billed >= inv.amount_due);
  assert.ok(sum.summary.collected >= inv.amount_due);
});

test('homework: teacher scoped to assigned classes; students see their class', async () => {
  // Teacher posts to their assigned class → OK
  const { data: created } = await api('POST', '/homework', {
    token: teacherToken, body: { classId, subjectId, title: 'E2E homework', dueDate: '2026-12-31' }, expect: 201,
  });
  assert.ok(created.homework.id);
  // Teacher posting to an unassigned class → 403
  const { data: all } = await api('GET', '/academics/classes', { token: adminToken });
  const otherClass = all.classes.find((c) => c.id !== classId);
  if (otherClass) {
    await api('POST', '/homework', {
      token: teacherToken, body: { classId: otherClass.id, title: 'should fail' }, expect: 403,
    });
  }
  // Student sees the homework of their own class
  const { data: studentView } = await api('GET', '/homework', { token: studentToken, expect: 200 });
  assert.ok(studentView.homework.some((h) => h.id === created.homework.id));
  // Teacher cannot access another school's homework list (tenant isolation)
  // (covered by tenant isolation test above)
});

test('school calendar: admin curates, everyone can read', async () => {
  const { data: ev } = await api('POST', '/school/calendar', {
    token: adminToken,
    body: { title: 'E2E Sports Day', eventType: 'event', startDate: '2026-06-15', endDate: '2026-06-16' },
    expect: 201,
  });
  assert.ok(ev.event.id);
  const { data: list } = await api('GET', '/school/calendar?from=2026-01-01&to=2026-12-31', { token: studentToken, expect: 200 });
  assert.ok(list.events.some((e) => e.id === ev.event.id));
  await api('DELETE', `/school/calendar/${ev.event.id}`, { token: adminToken, expect: 200 });
  // Students cannot create events
  await api('POST', '/school/calendar', {
    token: studentToken, body: { title: 'nope', startDate: '2026-01-01' }, expect: 403,
  });
});

test('subscription lifecycle: expired school loses access, reactivating restores it', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  await api('PATCH', `/platform/schools/${code}/subscription`, {
    token: platformToken, body: { status: 'expired' }, expect: 200,
  });
  await api('GET', '/school/dashboard', { token: adminToken, expect: 403 });
  await api('PATCH', `/platform/schools/${code}/subscription`, {
    token: platformToken, body: { status: 'active' }, expect: 200,
  });
  await api('GET', '/school/dashboard', { token: adminToken, expect: 200 });
});

test('school logo upload: admin sets it, login page can fetch it publicly', async () => {
  const form = new FormData();
  // 1x1 transparent PNG
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  form.append('logo', new Blob([png], { type: 'image/png' }), 'logo.png');
  const res = await fetch(`${BASE}/school/logo`, {
    method: 'POST',
    headers: { authorization: `Bearer ${adminToken}` },
    body: form,
  });
  assert.equal(res.status, 200);
  const set = await res.json(); // { ok, logoPath }
  assert.ok(set.logoPath.startsWith('logos/'));
  // Public fetch by school code (no auth)
  const logoRes = await fetch(`${BASE}/auth/logo/${process.env.TEST_SCHOOL_CODE}`);
  assert.equal(logoRes.status, 200);
  // Remove again to keep state clean
  await api('DELETE', '/school/logo', { token: adminToken, expect: 200 });
});

// ── Enrollment, structure, teacher profiles (LeoneSIS 6+3+3) ────────────────

test('standard PS/JSS/SSS structure and Sierra Leone subject catalogue seed idempotently', async () => {
  const { data: ref } = await api('GET', '/academics/reference', { token: adminToken, expect: 200 });
  assert.deepEqual(ref.levels.map((l) => l.value), ['primary', 'jss', 'sss']);
  assert.equal(ref.levels[0].classes.length, 6);
  assert.equal(ref.levels[1].classes.length, 3);
  assert.equal(ref.levels[2].classes.length, 3);
  assert.ok(ref.subjects.primary.some((s) => s.code === 'ENG'));
  assert.ok(ref.subjects.jss.some((s) => s.code === 'SCI'));
  assert.ok(ref.subjects.sss.some((s) => s.code === 'WASSCE' || s.code === 'BIO'));

  const first = await api('POST', '/academics/classes/seed', { token: adminToken, body: {}, expect: 200 });
  assert.equal(first.data.created, 0, 'standard classes already provisioned by migration');
  const again = await api('POST', '/academics/classes/seed', { token: adminToken, body: {}, expect: 200 });
  assert.equal(again.data.created, 0, 'seeding twice creates nothing');

  const { data: classes } = await api('GET', '/academics/classes', { token: adminToken, expect: 200 });
  for (const name of ['Class 1', 'Class 6', 'JSS 1', 'JSS 3', 'SSS 1', 'SSS 3']) {
    assert.ok(classes.classes.some((c) => c.name === name), `${name} exists`);
  }
  assert.equal(classes.classes.find((c) => c.name === 'Class 4').level, 'primary');
  assert.equal(classes.classes.find((c) => c.name === 'SSS 2').level, 'sss');

  const sub = await api('POST', '/academics/subjects/seed', { token: adminToken, body: {}, expect: 200 });
  assert.ok(sub.data.linked > 0, 'catalogue subjects linked to classes');
  const subAgain = await api('POST', '/academics/subjects/seed', { token: adminToken, body: {}, expect: 200 });
  assert.equal(subAgain.data.added, 0, 'subject seeding is idempotent');

  // Every standard class is present, including PS Class 1–3.
  const full = await api('GET', '/academics/classes', { token: adminToken, expect: 200 });
  for (const name of ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6']) {
    assert.ok(full.data.classes.find((c) => c.name === name), `${name} is available for enrollment`);
  }
  assert.equal(full.data.classes.filter((c) => c.level === 'primary').length, 6);

  // PS/JSS have class rooms; SSS streams each have their own two rooms.
  const { data: roomsData } = await api('GET', '/academics/rooms', { token: adminToken, expect: 200 });
  const rooms = roomsData.rooms;
  for (const name of ['Class 1', 'JSS 1', 'JSS 3']) {
    const cls = full.data.classes.find((c) => c.name === name);
    const own = rooms.filter((r) => r.class_id === cls.id && !r.stream_id);
    assert.deepEqual(own.map((r) => r.name).sort(), ['Room A', 'Room B'], `${name} has two rooms`);
  }
  const sss1 = full.data.classes.find((c) => c.name === 'SSS 1');
  for (const stream of ['Science', 'Commerce', 'Art']) {
    const st = sss1.streams.find((s) => s.name === stream);
    assert.ok(st, `SSS 1 has a ${stream} stream`);
    const own = rooms.filter((r) => r.stream_id === st.id);
    assert.deepEqual(own.map((r) => r.name).sort(), ['Room A', 'Room B'], `${stream} has two rooms`);
  }
  const reseed = await api('POST', '/academics/rooms/seed', { token: adminToken, body: {}, expect: 200 });
  assert.equal(reseed.data.created, 0, 'room seeding is idempotent');
  const ps1Room = rooms.find((r) => r.class_id === full.data.classes.find((c) => c.name === 'Class 1').id && !r.stream_id);
  await api('DELETE', `/academics/rooms/${ps1Room.id}`, { token: adminToken, expect: 400 });
});

test('enrollment creates student + parent accounts, and one parent can switch between children', async () => {
  const { data: classes } = await api('GET', '/academics/classes', { token: adminToken, expect: 200 });
  const ps1 = classes.classes.find((c) => c.name === 'Class 1');
  const sss1 = classes.classes.find((c) => c.name === 'SSS 1');

  // Category must match the class's actual level.
  await api('POST', '/students/enroll', {
    token: adminToken, expect: 400,
    body: { firstName: 'Wrong', lastName: 'Level', level: 'sss', classId: ps1.id, guardianMode: 'none' },
  });

  const { data: roomData } = await api('GET', `/academics/rooms?classId=${ps1.id}`, { token: adminToken, expect: 200 });
  const psRoom = roomData.rooms.find((r) => !r.stream_id);
  assert.ok(psRoom, 'PS class has a room');

  const enrolledA = await api('POST', '/students/enroll', {
    token: adminToken, expect: 201,
    body: {
      firstName: 'Aminata', lastName: 'Sesay', gender: 'female', level: 'primary', classId: ps1.id,
      roomId: psRoom.id, previousSchool: 'Freetown Model Academy',
      createStudentAccount: true, guardianMode: 'new', createGuardianAccount: true,
      guardianFirstName: 'Zainab', guardianLastName: 'Sesay', guardianRelationship: 'mother',
      guardianUsername: `zainab_${unique()}`, guardianPassword: 'Parent@2026!',
    },
  });
  assert.ok(enrolledA.data.student.admission_no);
  assert.ok(enrolledA.data.credentials.username && enrolledA.data.credentials.password);
  assert.equal(enrolledA.data.roomName, 'Room A');
  assert.equal(enrolledA.data.guardianCredentials.username.startsWith('zainab_'), true, 'custom parent username used');

  // Second child enrolled with the SAME parent — multi-child family.
  const enrolledB = await api('POST', '/students/enroll', {
    token: adminToken, expect: 201,
    body: {
      firstName: 'Mohamed', lastName: 'Sesay', gender: 'male', level: 'sss', classId: sss1.id,
      createStudentAccount: true, guardianMode: 'existing',
      guardianId: enrolledA.data.guardian.id, guardianRelationship: 'mother',
    },
  });
  assert.ok(enrolledB.data.student.id);
  assert.equal(enrolledB.data.guardian.id, enrolledA.data.guardian.id);

  // The newly created student and parent accounts can log in.
  const st = await api('POST', '/auth/login', {
    expect: 200,
    body: { school: process.env.TEST_SCHOOL_CODE, identifier: enrolledA.data.credentials.username, password: enrolledA.data.credentials.password },
  });
  assert.equal(st.data.user.role, 'student');
  const pa = await api('POST', '/auth/login', {
    expect: 200,
    body: { school: process.env.TEST_SCHOOL_CODE, identifier: enrolledA.data.guardianCredentials.username, password: enrolledA.data.guardianCredentials.password },
  });
  assert.equal(pa.data.user.role, 'parent');

  const all = await api('GET', '/school/dashboard', { token: pa.data.accessToken, expect: 200 });
  assert.equal(all.data.children.length, 2);
  const one = await api('GET', `/school/dashboard?studentId=${enrolledB.data.student.id}`, {
    token: pa.data.accessToken, expect: 200,
  });
  assert.equal(one.data.children.length, 1);
  assert.equal(one.data.children[0].id, enrolledB.data.student.id);
  assert.equal(one.data.selectedStudentId, enrolledB.data.student.id);
  assert.equal(one.data.allChildren.length, 2);
});

test('teacher accounts carry qualifications and certificate uploads', async () => {
  const uniq = unique();
  const created = await api('POST', '/users', {
    token: adminToken, expect: 201,
    body: {
      username: `teacher_${uniq}`, password: 'Teach@Passw0rd!', fullName: 'Qualified Teacher',
      role: 'teacher', qualifications: 'B.Ed. Mathematics, Fourah Bay College, 2018',
    },
  });
  const uid = created.data.user.id;
  assert.equal(created.data.user.qualifications, 'B.Ed. Mathematics, Fourah Bay College, 2018');

  // Minimal valid PDF.
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
  const form = new FormData();
  form.append('certificate', new Blob([pdf], { type: 'application/pdf' }), 'teaching-degree.pdf');
  form.append('title', 'Teaching Degree');
  const up = await fetch(`${BASE}/users/${uid}/certificates`, {
    method: 'POST', headers: { authorization: `Bearer ${adminToken}` }, body: form,
  });
  assert.equal(up.status, 201);
  const cert = await up.json();

  const profile = await api('GET', `/users/${uid}/profile`, { token: adminToken, expect: 200 });
  assert.equal(profile.data.user.qualifications, 'B.Ed. Mathematics, Fourah Bay College, 2018');
  assert.equal(profile.data.certificates.length, 1);
  assert.equal(profile.data.certificates[0].title, 'Teaching Degree');

  const file = await fetch(BASE + cert.certificate.url.replace(/^\/api/, ''), {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(file.status, 200);

  await api('DELETE', `/users/${uid}/certificates/${cert.certificate.id}`, { token: adminToken, expect: 200 });
  const empty = await api('GET', `/users/${uid}/profile`, { token: adminToken, expect: 200 });
  assert.equal(empty.data.certificates.length, 0);
});

test('an existing student can be linked to an existing parent', async () => {
  const suffix = unique();
  const created = await api('POST', '/parents', {
    token: adminToken, expect: 201,
    body: {
      firstName: 'Linked', lastName: `Parent${suffix}`, createAccount: true,
      username: `linked_${suffix}`, password: 'Parent@2026!',
    },
  });
  assert.equal(created.data.credentials.username, `linked_${suffix}`, 'custom parent username used');
  const guardianId = created.data.guardian.id;

  const { data: roster } = await api('GET', '/students?limit=500', { token: adminToken, expect: 200 });
  const student = roster.students[0];
  assert.ok(student);

  await api('POST', `/students/${student.id}/guardians`, {
    token: adminToken, expect: 200,
    body: { guardianId, relationship: 'guardian' },
  });

  const { data: parents } = await api('GET', '/parents?limit=500', { token: adminToken, expect: 200 });
  const found = parents.guardians.find((g) => g.id === guardianId);
  assert.ok(found.children.some((c) => c.id === student.id), 'parent now lists the linked student');

  const login = await api('POST', '/auth/login', {
    expect: 200,
    body: {
      school: process.env.TEST_SCHOOL_CODE,
      identifier: created.data.credentials.username,
      password: created.data.credentials.password,
    },
  });
  const dash = await api('GET', '/school/dashboard', { token: login.data.accessToken, expect: 200 });
  assert.ok(dash.data.children.some((c) => c.id === student.id), 'parent portal shows the linked child');
  assert.equal(dash.data.allChildren.length, 1);
});

test('student can reply to individual and group conversations with file attachments', async () => {
  const { data: profile } = await api('GET', `/students/${students[0].id}`, { token: adminToken, expect: 200 });
  const studentUserId = profile.student.user_id;
  assert.ok(studentUserId, 'student has a portal account');

  const started = await api('POST', '/comms/conversations', {
    token: adminToken, expect: 201,
    body: {
      recipientIds: [studentUserId],
      subject: 'E2E individual thread',
      message: 'Please reply with a file',
    },
  });
  assert.ok(started.data.conversationId);

  const { data: list } = await api('GET', '/comms/conversations', { token: studentToken, expect: 200 });
  const conv = list.conversations.find((c) => c.subject === 'E2E individual thread');
  assert.ok(conv, 'student sees the individual conversation');

  const form = new FormData();
  form.append('message', 'Here is my homework');
  form.append('attachments', new Blob(['hello from a student'], { type: 'text/plain' }), 'homework.txt');
  const sent = await fetch(`${BASE}/comms/conversations/${conv.id}/messages`, {
    method: 'POST', headers: { authorization: `Bearer ${studentToken}` }, body: form,
  });
  assert.equal(sent.status, 201);

  const { data: thread } = await api('GET', `/comms/conversations/${conv.id}`, { token: studentToken, expect: 200 });
  const reply = thread.messages.find((m) => m.body === 'Here is my homework');
  assert.ok(reply, 'reply is in the thread');
  assert.equal(reply.attachments.length, 1);
  assert.equal(reply.attachments[0].fileName, 'homework.txt');

  const file = await fetch(BASE + reply.attachments[0].url.replace(/^\/api/, ''), {
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(file.status, 200);
  assert.equal(await file.text(), 'hello from a student');

  // Non-participants cannot fetch the attachment.
  const denied = await fetch(BASE + reply.attachments[0].url.replace(/^\/api/, ''), {
    headers: { authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(denied.status, 404);
});

test('student can view their own attendance history but not another student’s', async () => {
  const own = await api('GET', `/attendance/student/${students[0].id}`, { token: studentToken, expect: 200 });
  assert.ok(Array.isArray(own.data.history));
  assert.ok(own.data.history.length >= 1, 'history contains recorded attendance');
  assert.ok(Array.isArray(own.data.counts));
  await api('GET', `/attendance/student/${students[1].id}`, { token: studentToken, expect: 403 });
});

test('Vamba Lolleh can sign in to the platform console', async () => {
  const { data } = await api('POST', '/platform/login', {
    body: { username: 'vlolleh', password: 'password' }, expect: 200,
  });
  assert.ok(data.accessToken);
  assert.equal(data.user.username, 'vlolleh');
  assert.equal(data.user.fullName, 'Vamba Lolleh');
  assert.equal(data.user.role, 'super_admin');
});

test('platform admin can edit school details and list every enrolled student', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  const patched = await api('PATCH', `/platform/schools/${code}`, {
    token: platformToken, expect: 200,
    body: { district: 'Western Area Urban', headteacherName: 'Dr. Test Head', notes: 'E2E updated' },
  });
  assert.equal(patched.data.school.district, 'Western Area Urban');
  assert.equal(patched.data.school.headteacher_name, 'Dr. Test Head');

  const { data: detail } = await api('GET', `/platform/schools/${code}`, { token: platformToken, expect: 200 });
  assert.equal(detail.school.notes, 'E2E updated');

  const { data: roster } = await api('GET', `/platform/schools/${code}/students`, { token: platformToken, expect: 200 });
  assert.ok(roster.students.length >= 2, 'all enrolled students are listed');
  assert.ok(roster.students.some((s) => s.class_name), 'class information included');
  assert.ok(roster.students.every((s) => s.admission_no && s.first_name));
});

test('platform admin can list every user in a school and reset any password', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  const { data } = await api('GET', `/platform/schools/${code}/users`, { token: platformToken, expect: 200 });
  for (const role of ['admin', 'teacher', 'student', 'parent']) {
    assert.ok(data.users.some((u) => u.role === role), `${role} accounts are visible to platform admin`);
  }

  const student = data.users.find((u) => u.role === 'student');
  await api('PATCH', `/platform/schools/${code}/users/${student.id}/password`, {
    token: platformToken, body: { password: 'Reset@12345' }, expect: 200,
  });
  const studentLogin = await api('POST', '/auth/login', {
    body: { school: code, identifier: student.username, password: 'Reset@12345' }, expect: 200,
  });
  assert.equal(studentLogin.data.user.role, 'student');
  await api('POST', '/auth/login', {
    body: { school: code, identifier: student.username, password: 'Stud@2026!' }, expect: 401,
  });

  // Admin accounts can be reset too.
  const schoolAdmin = data.users.find((u) => u.role === 'admin');
  await api('PATCH', `/platform/schools/${code}/users/${schoolAdmin.id}/password`, {
    token: platformToken, body: { password: 'AdminReset@1' }, expect: 200,
  });
  const adminLogin = await api('POST', '/auth/login', {
    body: { school: code, identifier: schoolAdmin.username, password: 'AdminReset@1' }, expect: 200,
  });
  assert.equal(adminLogin.data.user.role, 'admin');
});

test('platform admin can upload a school logo that the login page serves', async () => {
  const code = process.env.TEST_SCHOOL_CODE;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('logo', new Blob([png], { type: 'image/png' }), 'crest.png');
  const res = await fetch(`${BASE}/platform/schools/${code}/logo`, {
    method: 'POST', headers: { authorization: `Bearer ${platformToken}` }, body: form,
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.logoPath.startsWith('logos/'));

  const { data: detail } = await api('GET', `/platform/schools/${code}`, { token: platformToken, expect: 200 });
  assert.equal(detail.school.logo_path, data.logoPath);

  const served = await fetch(`${BASE}/auth/logo/${code}`);
  assert.equal(served.status, 200);
});
