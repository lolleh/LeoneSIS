import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, Input, Loading, Modal, Select, Table, Textarea, Toast } from '../components/ui';
import { GraduationCap, Plus, Search, Upload, ArrowRightLeft, ArrowUpRight } from 'lucide-react';

interface ClassOpt { id: string; name: string; streams: { id: string; name: string }[] }

export default function StudentsPage() {
  const [students, setStudents] = useState<any[]>([]);
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [q, setQ] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showRegister, setShowRegister] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showPromote, setShowPromote] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (classFilter) params.set('classId', classFilter);
    const d = await api<{ students: any[] }>('GET', `/students?${params}`);
    setStudents(d.students);
    setLoading(false);
  };

  useEffect(() => { api<{ classes: ClassOpt[] }>('GET', '/academics/classes').then((d) => setClasses(d.classes)); }, []);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, classFilter]); // debounced search

  const promote = async (studentId: string) => {
    const s = students.find((x) => x.id === studentId);
    if (!s?.class_id) { setToast({ msg: 'Assign the student to a class first', tone: 'red' }); return; }
    try {
      const res = await api<{ promoted: number }>('POST', '/students/promote', { classId: s.class_id, studentIds: [studentId] });
      setToast({ msg: res.promoted ? 'Student promoted' : 'Class has no promotion target configured', tone: res.promoted ? 'green' : 'red' });
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Students</h1>
          <p className="text-sm text-slate-500">Register, search, transfer and promote students.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setShowPromote(true)}><ArrowUpRight size={15} /> Promote class</Button>
          <Button variant="secondary" onClick={() => setShowImport(true)}><Upload size={15} /> Import CSV</Button>
          <Button onClick={() => setShowRegister(true)}><Plus size={15} /> Register Student</Button>
        </div>
      </div>

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or admission number…" className="pl-9" />
          </div>
          <Select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="max-w-[200px]">
            <option value="">All classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        {loading ? <Loading /> : (
          <Table head={['Admission №', 'Name', 'Gender', 'Class', 'Stream', 'Status', '']} empty={students.length === 0}>
            {students.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{s.admission_no}</td>
                <td className="px-5 py-3">
                  <button className="font-semibold text-blue-700 hover:underline" onClick={() => setDetail(s)}>{s.first_name} {s.last_name}</button>
                </td>
                <td className="px-5 py-3 text-xs capitalize text-slate-600">{s.gender ?? '—'}</td>
                <td className="px-5 py-3 text-xs text-slate-600">{s.class_name ?? '—'}</td>
                <td className="px-5 py-3 text-xs text-slate-600">{s.stream_name ?? '—'}</td>
                <td className="px-5 py-3"><Badge tone={s.status === 'active' ? 'green' : 'slate'}>{s.status}</Badge></td>
                <td className="px-5 py-3 text-right">
                  {s.class_name && <button className="text-xs font-semibold text-slate-500 hover:text-blue-700" onClick={() => promote(s.id)}>Promote →</button>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {showRegister && <RegisterModal classes={classes} onClose={() => setShowRegister(false)} onDone={(msg) => { setShowRegister(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {showImport && <ImportModal onClose={() => setShowImport(false)} onDone={(msg) => { setShowImport(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {showPromote && <PromoteClassModal classes={classes} onClose={() => setShowPromote(false)} onDone={(msg) => { setShowPromote(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {detail && <StudentDetailModal student={detail} classes={classes} onClose={() => setDetail(null)} onMoved={() => { setDetail(null); setToast({ msg: 'Student moved', tone: 'green' }); load(); }} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function RegisterModal({ classes, onClose, onDone }: { classes: ClassOpt[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creds, setCreds] = useState<string | null>(null);
  const [f, setF] = useState({
    firstName: '', middleName: '', lastName: '', gender: 'female', dateOfBirth: '',
    classId: '', streamId: '', address: '', phone: '', previousSchool: '',
    createAccount: true, gFirst: '', gLast: '', gRelationship: 'mother', gPhone: '',
  });
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
  const selectedClass = classes.find((c) => c.id === f.classId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const body: any = {
        firstName: f.firstName, middleName: f.middleName || undefined, lastName: f.lastName,
        gender: f.gender, dateOfBirth: f.dateOfBirth || undefined,
        classId: f.classId || undefined, streamId: f.streamId || undefined,
        address: f.address || undefined, phone: f.phone || undefined,
        previousSchool: f.previousSchool || undefined, createAccount: f.createAccount,
      };
      if (f.gFirst && f.gLast) {
        body.guardians = [{ firstName: f.gFirst, lastName: f.gLast, relationship: f.gRelationship, phone: f.gPhone || undefined }];
      }
      const res = await api<any>('POST', '/students', body);
      const bits: string[] = [];
      if (res.credentials?.username) bits.push(`Student login: ${res.credentials.username} / ${res.credentials.password}`);
      if (res.guardians?.[0]?.username) bits.push(`Parent login: ${res.guardians[0].username} / ${res.guardians[0].password}`);
      setCreds(bits.join(' · '));
      onDone(`Student ${res.student.admission_no} registered.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Register new student" onClose={onClose} wide>
      {creds ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">{creds}</div>
          <Button onClick={() => window.location.reload()}>Done</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="First name" required><Input value={f.firstName} onChange={(e) => set('firstName', e.target.value)} required /></Field>
          <Field label="Middle name"><Input value={f.middleName} onChange={(e) => set('middleName', e.target.value)} /></Field>
          <Field label="Last name" required><Input value={f.lastName} onChange={(e) => set('lastName', e.target.value)} required /></Field>
          <Field label="Gender">
            <Select value={f.gender} onChange={(e) => set('gender', e.target.value)}>
              <option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Date of birth"><Input type="date" value={f.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} /></Field>
          <Field label="Class">
            <Select value={f.classId} onChange={(e) => { set('classId', e.target.value); set('streamId', ''); }}>
              <option value="">— Select class —</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          {selectedClass && selectedClass.streams?.length > 0 && (
            <Field label="Stream">
              <Select value={f.streamId} onChange={(e) => set('streamId', e.target.value)}>
                <option value="">— No stream —</option>
                {selectedClass.streams.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Home address"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="Previous school"><Input value={f.previousSchool} onChange={(e) => set('previousSchool', e.target.value)} /></Field>
          <label className="flex items-center gap-2 self-end text-xs font-medium text-slate-600">
            <input type="checkbox" checked={f.createAccount} onChange={(e) => set('createAccount', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
            Create student portal account
          </label>

          <div className="col-span-full mt-2 border-t border-slate-100 pt-4">
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Parent / Guardian (optional)</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Guardian first name"><Input value={f.gFirst} onChange={(e) => set('gFirst', e.target.value)} /></Field>
              <Field label="Guardian last name"><Input value={f.gLast} onChange={(e) => set('gLast', e.target.value)} /></Field>
              <Field label="Relationship">
                <Select value={f.gRelationship} onChange={(e) => set('gRelationship', e.target.value)}>
                  <option value="mother">Mother</option><option value="father">Father</option><option value="guardian">Guardian</option>
                </Select>
              </Field>
              <Field label="Guardian phone"><Input value={f.gPhone} onChange={(e) => set('gPhone', e.target.value)} /></Field>
            </div>
          </div>

          {error && <div className="col-span-full rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
          <div className="col-span-full flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Register</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [csv, setCsv] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api<any>('POST', '/students/import', { csv });
      onDone(`Imported ${res.imported} students${res.failed ? ` (${res.failed} failed)` : ''}.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Import students (CSV)" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-slate-500">
          Columns: <code className="rounded bg-slate-100 px-1">first_name,last_name,middle_name,gender,date_of_birth,class,guardian_first,guardian_last,guardian_phone</code>
        </p>
        <Textarea value={csv} onChange={(e: any) => setCsv(e.target.value)} placeholder={'first_name,last_name,gender,class\nFatmata,Kamara,female,JSS 1'} rows={8} />
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!csv.trim()}>Import</Button>
        </div>
      </form>
    </Modal>
  );
}

function StudentDetailModal({ student, classes, onClose, onMoved }: { student: any; classes: ClassOpt[]; onClose: () => void; onMoved: () => void }) {
  const [detail, setDetail] = useState<any>(null);
  const [classId, setClassId] = useState('');
  const [streamId, setStreamId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('GET', `/students/${student.id}`).then(setDetail).catch(() => undefined);
  }, [student.id]);

  const move = async (mode: 'transfer' | 'promote') => {
    if (!classId) return;
    setBusy(true);
    try {
      await api('POST', `/students/${student.id}/move`, { classId, streamId: streamId || null, mode });
      onMoved();
    } catch { /* surfaced by toast elsewhere */ } finally { setBusy(false); }
  };

  return (
    <Modal title={`${student.first_name} ${student.last_name}`} onClose={onClose} wide>
      {!detail ? <Loading /> : (
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 text-sm">
            <Row k="Admission №" v={detail.student.admission_no} />
            <Row k="Status" v={<Badge tone={detail.student.status === 'active' ? 'green' : 'slate'}>{detail.student.status}</Badge>} />
            <Row k="Gender" v={detail.student.gender ?? '—'} />
            <Row k="Date of birth" v={detail.student.date_of_birth ?? '—'} />
            <Row k="Nationality" v={detail.student.nationality} />
            <Row k="Address" v={detail.student.address ?? '—'} />
            <Row k="Previous school" v={detail.student.previous_school ?? '—'} />
          </div>
          <div className="space-y-4">
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Guardians</h4>
              {detail.guardians.length === 0 && <div className="text-xs text-slate-400">None linked</div>}
              {detail.guardians.map((g: any) => (
                <div key={g.id} className="mb-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-700">{g.first_name} {g.last_name}</span>
                  <span className="text-slate-400"> · {g.relationship} {g.phone ? `· ${g.phone}` : ''}</span>
                </div>
              ))}
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Move / Promote</h4>
              <div className="flex gap-2">
                <Select value={classId} onChange={(e) => { setClassId(e.target.value); setStreamId(''); }}>
                  <option value="">Select class…</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                <Button disabled={!classId} loading={busy} onClick={() => move('transfer')}><ArrowRightLeft size={14} /> Transfer</Button>
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Attendance summary</h4>
              <div className="flex gap-2 text-xs">
                {detail.attendanceCounts.map((c: any) => (
                  <Badge key={c.status} tone={c.status === 'present' ? 'green' : c.status === 'absent' ? 'red' : 'amber'}>{c.status}: {c.n}</Badge>
                ))}
                {detail.attendanceCounts.length === 0 && <span className="text-slate-400">No records</span>}
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Row({ k, v }: { k: string; v: any }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-50 py-1.5">
      <span className="text-xs text-slate-500">{k}</span>
      <span className="text-right text-xs font-medium text-slate-800">{v}</span>
    </div>
  );
}

/** Bulk promotion: move all active students of a class to its configured next class. */
function PromoteClassModal({ classes, onClose, onDone }: { classes: ClassOpt[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [classId, setClassId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = (classes as any[]).find((c) => c.id === classId);
  const next = selected?.next_class_name ?? selected?.nextClass?.name ?? null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await api<{ promoted: number }>('POST', '/students/promote', { classId });
      onDone(r.promoted ? `${r.promoted} student(s) promoted.` : 'No active students to promote in that class.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Promote a whole class" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-slate-500">
          Moves every active student of the selected class to its configured <b>next class</b>
          (set under Academics → Classes). The selected class keeps its students if no next class is configured.
        </p>
        <Field label="Class to promote" required>
          <Select value={classId} onChange={(e) => setClassId(e.target.value)} required>
            <option value="">Select class…</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        {classId && (
          <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
            {selected?.name} → <b>{next ?? 'no next class configured'}</b>
            {next && selected?.student_count !== undefined && <> · {selected.student_count} active student(s)</>}
          </div>
        )}
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!classId}>Promote class</Button>
        </div>
      </form>
    </Modal>
  );
}
