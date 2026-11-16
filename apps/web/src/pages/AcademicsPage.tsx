import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, Field, Input, Loading, Modal, Select, Table, Toast } from '../components/ui';
import { Plus, Trash2 } from 'lucide-react';

/** Academic structure configuration: years, terms, classes, streams, subjects, teacher assignments. */
export default function AcademicsPage() {
  const [tab, setTab] = useState<'years' | 'classes' | 'subjects' | 'assignments'>('years');
  const tabs = [
    ['years', 'Years & Terms'], ['classes', 'Classes & Streams'], ['subjects', 'Subjects'], ['assignments', 'Teacher Assignments'],
  ] as const;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Academics</h1>
        <p className="text-sm text-slate-500">Configure the academic structure of your school.</p>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === id ? 'bg-blue-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
          >{label}</button>
        ))}
      </div>

      {tab === 'years' && <YearsTab />}
      {tab === 'classes' && <ClassesTab />}
      {tab === 'subjects' && <SubjectsTab />}
      {tab === 'assignments' && <AssignmentsTab />}
    </div>
  );
}

function YearsTab() {
  const [years, setYears] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const [y, t] = await Promise.all([
      api<{ academicYears: any[] }>('GET', '/academics/academic-years'),
      api<{ terms: any[] }>('GET', '/academics/terms'),
    ]);
    setYears(y.academicYears); setTerms(t.terms); setLoading(false);
  };
  useEffect(() => { load().catch(() => setLoading(false)); }, []);

  const setCurrent = async (type: 'year' | 'term', id: string) => {
    try {
      await api('PATCH', `/academics/${type === 'year' ? 'academic-years' : 'terms'}/${id}/current`);
      setToast({ msg: `${type === 'year' ? 'Academic year' : 'Term'} set as current`, tone: 'green' });
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  if (loading) return <Loading />;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title="Academic years" subtitle="e.g. 2025/2026" />
        <Table head={['Year', 'Period', 'Current', '']} empty={years.length === 0}>
          {years.map((y) => (
            <tr key={y.id}>
              <td className="px-5 py-3 font-semibold text-slate-800">{y.name}</td>
              <td className="px-5 py-3 text-xs text-slate-500">{y.start_date} → {y.end_date}</td>
              <td className="px-5 py-3">{y.is_current ? <Badge tone="green">Current</Badge> : <button className="text-xs text-blue-700 hover:underline" onClick={() => setCurrent('year', y.id)}>Set current</button>}</td>
              <td />
            </tr>
          ))}
        </Table>
        <div className="border-t border-slate-100 p-4"><AddYearForm onDone={() => { load(); setToast({ msg: 'Year added', tone: 'green' }); }} /></div>
      </Card>
      <Card>
        <CardHeader title="Terms" subtitle="Term 1–3 per academic year" />
        <Table head={['Term', 'Year', 'Period', 'Current', '']} empty={terms.length === 0}>
          {terms.map((t) => (
            <tr key={t.id}>
              <td className="px-5 py-3 font-semibold text-slate-800">{t.name}</td>
              <td className="px-5 py-3 text-xs text-slate-500">{t.year_name}</td>
              <td className="px-5 py-3 text-xs text-slate-500">{t.start_date} → {t.end_date}</td>
              <td className="px-5 py-3">{t.is_current ? <Badge tone="green">Current</Badge> : <button className="text-xs text-blue-700 hover:underline" onClick={() => setCurrent('term', t.id)}>Set current</button>}</td>
              <td />
            </tr>
          ))}
        </Table>
        <div className="border-t border-slate-100 p-4"><AddTermForm years={years} onDone={() => { load(); setToast({ msg: 'Term added', tone: 'green' }); }} /></div>
      </Card>
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function AddYearForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: '', startDate: '', endDate: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await api('POST', '/academics/academic-years', { name: f.name, startDate: f.startDate, endDate: f.endDate });
      setF({ name: '', startDate: '', endDate: '' }); onDone();
    } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="w-36"><Field label="Name"><Input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="2026/2027" required /></Field></div>
      <div className="w-40"><Field label="Starts"><Input type="date" value={f.startDate} onChange={(e) => setF((s) => ({ ...s, startDate: e.target.value }))} required /></Field></div>
      <div className="w-40"><Field label="Ends"><Input type="date" value={f.endDate} onChange={(e) => setF((s) => ({ ...s, endDate: e.target.value }))} required /></Field></div>
      <Button type="submit" loading={busy}><Plus size={14} /> Add</Button>
    </form>
  );
}

function AddTermForm({ years, onDone }: { years: any[]; onDone: () => void }) {
  const [f, setF] = useState({ academicYearId: '', name: '', seq: 1, startDate: '', endDate: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await api('POST', '/academics/terms', { ...f, seq: Number(f.seq) });
      setF({ academicYearId: '', name: '', seq: 1, startDate: '', endDate: '' }); onDone();
    } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="w-40">
        <Field label="Year">
          <Select value={f.academicYearId} onChange={(e) => setF((s) => ({ ...s, academicYearId: e.target.value }))} required>
            <option value="">Select…</option>
            {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </Select>
        </Field>
      </div>
      <div className="w-28"><Field label="Name"><Input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="Term 2" required /></Field></div>
      <div className="w-36"><Field label="Starts"><Input type="date" value={f.startDate} onChange={(e) => setF((s) => ({ ...s, startDate: e.target.value }))} required /></Field></div>
      <div className="w-36"><Field label="Ends"><Input type="date" value={f.endDate} onChange={(e) => setF((s) => ({ ...s, endDate: e.target.value }))} required /></Field></div>
      <Button type="submit" loading={busy}><Plus size={14} /> Add</Button>
    </form>
  );
}

function ClassesTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [level, setLevel] = useState('primary');
  const [busy, setBusy] = useState(false);

  const load = async () => { const d = await api<{ classes: any[] }>('GET', '/academics/classes'); setClasses(d.classes); setLoading(false); };
  useEffect(() => { load(); }, []);

  const addClass = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api('POST', '/academics/classes', { name, level }); setName(''); load(); } finally { setBusy(false); }
  };
  const addStream = async (classId: string, streamName: string) => {
    if (!streamName) return;
    await api('POST', `/academics/classes/${classId}/streams`, { name: streamName });
    load();
  };
  const setNext = async (classId: string, nextClassId: string) => {
    await api('PATCH', `/academics/classes/${classId}`, { nextClassId: nextClassId || null });
    load();
  };

  if (loading) return <Loading />;
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Classes" subtitle="Set the promotion chain via 'Next class' to enable bulk promotion." />
        <Table head={['Class', 'Level', 'Students', 'Streams', 'Next class']} empty={classes.length === 0}>
          {classes.map((c) => (
            <tr key={c.id}>
              <td className="px-5 py-3 font-semibold text-slate-800">{c.name}</td>
              <td className="px-5 py-3"><Badge tone="blue">{c.level}</Badge></td>
              <td className="px-5 py-3 text-xs text-slate-600">{c.student_count}</td>
              <td className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(c.streams ?? []).map((s: any) => <Badge key={s.id}>{s.name}</Badge>)}
                  <input
                    className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                    placeholder="+ stream"
                    onKeyDown={(e: any) => { if (e.key === 'Enter') addStream(c.id, e.target.value); }}
                  />
                </div>
              </td>
              <td className="px-5 py-3">
                <Select value={c.next_class_id ?? ''} onChange={(e) => setNext(c.id, e.target.value)} className="!w-40 !px-2 !py-1.5 text-xs">
                  <option value="">— none —</option>
                  {classes.filter((x) => x.id !== c.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              </td>
            </tr>
          ))}
        </Table>
        <form onSubmit={addClass} className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4">
          <div className="w-40"><Field label="Class name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="SSS 1" required /></Field></div>
          <div className="w-40">
            <Field label="Level">
              <Select value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="pre_primary">Pre-primary</option>
                <option value="primary">Primary</option>
                <option value="jss">Junior Secondary</option>
                <option value="sss">Senior Secondary</option>
              </Select>
            </Field>
          </div>
          <Button type="submit" loading={busy}><Plus size={14} /> Add class</Button>
        </form>
      </Card>
    </div>
  );
}

function SubjectsTab() {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => { const d = await api<{ subjects: any[] }>('GET', '/academics/subjects'); setSubjects(d.subjects); };
  useEffect(() => { load(); }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api('POST', '/academics/subjects', { name, code: code || undefined }); setName(''); setCode(''); load(); } finally { setBusy(false); }
  };
  return (
    <Card>
      <CardHeader title="Subjects" subtitle="Subject offerings across the school" />
      <Table head={['Code', 'Name']} empty={subjects.length === 0}>
        {subjects.map((s) => (
          <tr key={s.id}>
            <td className="px-5 py-3 font-mono text-xs text-slate-500">{s.code ?? '—'}</td>
            <td className="px-5 py-3 font-semibold text-slate-800">{s.name}</td>
          </tr>
        ))}
      </Table>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4">
        <div className="w-28"><Field label="Code"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MTH" /></Field></div>
        <div className="w-64"><Field label="Subject name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Further Mathematics" required /></Field></div>
        <Button type="submit" loading={busy}><Plus size={14} /> Add subject</Button>
      </form>
    </Card>
  );
}

function AssignmentsTab() {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ teacherId: '', classId: '', subjectId: '', isClassTeacher: false });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [a, t, c, s] = await Promise.all([
      api<{ assignments: any[] }>('GET', '/academics/assignments'),
      api<{ teachers: any[] }>('GET', '/users/teachers'),
      api<{ classes: any[] }>('GET', '/academics/classes'),
      api<{ subjects: any[] }>('GET', '/academics/subjects'),
    ]);
    setAssignments(a.assignments); setTeachers(t.teachers); setClasses(c.classes); setSubjects(s.subjects);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const assign = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await api('POST', '/academics/assignments', {
        teacherId: f.teacherId, classId: f.classId,
        subjectId: f.subjectId || null, isClassTeacher: f.isClassTeacher,
      });
      setF({ teacherId: '', classId: '', subjectId: '', isClassTeacher: false });
      load();
    } finally { setBusy(false); }
  };
  const unassign = async (id: string) => { await api('DELETE', `/academics/assignments/${id}`); load(); };

  if (loading) return <Loading />;
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Assign teacher" subtitle="Teachers can only manage their assigned classes & subjects" />
        <form onSubmit={assign} className="flex flex-wrap items-end gap-3 p-5">
          <div className="w-56">
            <Field label="Teacher">
              <Select value={f.teacherId} onChange={(e) => setF((s) => ({ ...s, teacherId: e.target.value }))} required>
                <option value="">Select teacher…</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="w-44">
            <Field label="Class">
              <Select value={f.classId} onChange={(e) => setF((s) => ({ ...s, classId: e.target.value }))} required>
                <option value="">Select class…</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="w-56">
            <Field label="Subject">
              <Select value={f.subjectId} onChange={(e) => setF((s) => ({ ...s, subjectId: e.target.value }))}>
                <option value="">All subjects (class teacher)</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          </div>
          <label className="flex items-center gap-2 pb-2.5 text-xs font-medium text-slate-600">
            <input type="checkbox" checked={f.isClassTeacher} onChange={(e) => setF((s) => ({ ...s, isClassTeacher: e.target.checked }))} className="h-4 w-4 rounded border-slate-300" />
            Class teacher
          </label>
          <Button type="submit" loading={busy}><Plus size={14} /> Assign</Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Current assignments" />
        <Table head={['Teacher', 'Class', 'Subject', 'Class teacher', '']} empty={assignments.length === 0}>
          {assignments.map((a) => (
            <tr key={a.id}>
              <td className="px-5 py-3 font-semibold text-slate-800">{a.teacher_name}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{a.class_name}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{a.subject_name ?? 'All subjects'}</td>
              <td className="px-5 py-3">{a.is_class_teacher ? <Badge tone="blue">Yes</Badge> : <span className="text-xs text-slate-400">No</span>}</td>
              <td className="px-5 py-3 text-right">
                <button className="text-red-600 hover:underline" onClick={() => unassign(a.id)}><Trash2 size={14} /></button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
