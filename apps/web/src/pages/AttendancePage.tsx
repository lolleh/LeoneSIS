import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Loading, Select, Table, Toast } from '../components/ui';
import { CheckCircle2, CalendarCheck, Save, BarChart3 } from 'lucide-react';

const STATUS_STYLES: Record<string, { label: string; cls: string }> = {
  present: { label: 'P', cls: 'bg-emerald-500' },
  absent: { label: 'A', cls: 'bg-red-500' },
  late: { label: 'L', cls: 'bg-amber-500' },
  excused: { label: 'E', cls: 'bg-violet-500' },
};

export default function AttendancePage() {
  const [mode, setMode] = useState<'take' | 'reports'>('take');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Attendance</h1>
        <p className="text-sm text-slate-500">Mark Present, Absent, Late or Excused — with duplicate protection.</p>
      </div>
      <div className="flex w-fit gap-1 rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200">
        {(['take', 'reports'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${mode === m ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {m === 'take' ? 'Take attendance' : 'Reports'}
          </button>
        ))}
      </div>
      {mode === 'take' ? <TakeTab /> : <ReportsTab />}
    </div>
  );
}

function TakeTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [session, setSession] = useState('general');
  const [roster, setRoster] = useState<any[] | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  useEffect(() => {
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => {
      setClasses(d.classes);
      if (d.classes[0]) setClassId(d.classes[0].id);
    });
  }, []);

  useEffect(() => {
    if (!classId) return;
    setRoster(null);
    api<{ students: any[] }>('GET', `/attendance/roster?classId=${classId}&date=${date}&session=${session}`).then((d) => {
      setRoster(d.students);
      const m: Record<string, string> = {};
      for (const s of d.students) m[s.id] = s.attendance?.status ?? 'present';
      setMarks(m);
    });
  }, [classId, date, session]);

  const submit = async () => {
    if (!roster) return;
    setBusy(true);
    try {
      const res = await api<any>('POST', '/attendance', {
        classId, date, session,
        records: roster.map((s) => ({ studentId: s.id, status: marks[s.id] ?? 'present' })),
      });
      setToast({ msg: `Attendance saved for ${res.saved} students.`, tone: 'green' });
    } catch (e: any) {
      setToast({ msg: e.message, tone: 'red' });
    } finally { setBusy(false); }
  };

  const markAll = (status: string) => {
    if (!roster) return;
    const m: Record<string, string> = {};
    for (const s of roster) m[s.id] = status;
    setMarks(m);
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="w-52">
          <Field label="Class">
            <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="w-40"><Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
        <div className="w-44">
          <Field label="Session / lesson">
            <Select value={session} onChange={(e) => setSession(e.target.value)}>
              <option value="general">General (whole day)</option>
              <option value="period-1">Period 1</option>
              <option value="period-2">Period 2</option>
              <option value="period-3">Period 3</option>
              <option value="period-4">Period 4</option>
              <option value="period-5">Period 5</option>
              <option value="period-6">Period 6</option>
            </Select>
          </Field>
        </div>
        <div className="ml-auto flex gap-2 pb-1">
          <Button variant="secondary" onClick={() => markAll('present')}>All present</Button>
          <Button onClick={submit} loading={busy} disabled={!roster?.length}><Save size={15} /> Submit</Button>
        </div>
      </Card>

      <Card>
        {!roster ? <Loading /> : roster.length === 0 ? (
          <EmptyState icon={<CalendarCheck size={20} />} title="No students in this class" subtitle="Register or transfer students into this class first." />
        ) : (
          <div className="divide-y divide-slate-100">
            {roster.map((s) => (
              <div key={s.id} className="flex items-center gap-4 px-5 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-500">
                  {s.first_name[0]}{s.last_name[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-800">{s.first_name} {s.last_name}</div>
                  <div className="font-mono text-[10px] text-slate-400">{s.admission_no}{s.stream_name ? ` · ${s.stream_name}` : ''}</div>
                </div>
                <div className="flex gap-1.5">
                  {Object.entries(STATUS_STYLES).map(([key, st]) => (
                    <button
                      key={key}
                      onClick={() => setMarks((m) => ({ ...m, [s.id]: key }))}
                      title={key}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white transition ${st.cls} ${marks[s.id] === key ? 'ring-2 ring-slate-800 ring-offset-1' : 'opacity-35 hover:opacity-70'}`}
                    >{st.label}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function ReportsTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<any[] | null>(null);
  const [daily, setDaily] = useState<any>(null);

  useEffect(() => {
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => {
      setClasses(d.classes);
      if (d.classes[0]) setClassId(d.classes[0].id);
    });
    api<{ date: string; summary: any[]; absentees: any[] }>('GET', '/attendance/reports/daily').then(setDaily);
  }, []);

  useEffect(() => {
    if (!classId) return;
    const params = new URLSearchParams({ classId });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    api<{ report: any[] }>('GET', `/attendance/reports/class?${params}`).then((d) => setReport(d.report));
  }, [classId, from, to]);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Class attendance summary" subtitle="Percentages calculated automatically" />
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
          <div className="w-44">
            <Field label="Class">
              <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="w-36"><Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field></div>
          <div className="w-36"><Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field></div>
        </div>
        {!report ? <Loading /> : (
          <Table head={['Student', 'Present', 'Absent', 'Late', 'Excused', 'Rate']} empty={report.length === 0}>
            {report.map((r) => (
              <tr key={r.id}>
                <td className="px-5 py-3">
                  <div className="font-semibold text-slate-800">{r.first_name} {r.last_name}</div>
                  <div className="font-mono text-[10px] text-slate-400">{r.admission_no}</div>
                </td>
                <td className="px-5 py-3 text-emerald-700">{r.present}</td>
                <td className="px-5 py-3 text-red-600">{r.absent}</td>
                <td className="px-5 py-3 text-amber-600">{r.late}</td>
                <td className="px-5 py-3 text-violet-600">{r.excused}</td>
                <td className="px-5 py-3">
                  <span className={`font-bold ${r.pct >= 90 ? 'text-emerald-600' : r.pct >= 75 ? 'text-amber-600' : 'text-red-600'}`}>{r.pct ?? '—'}%</span>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card>
        <CardHeader title="Today's absentees & late" />
        {!daily ? <Loading /> : daily.absentees.length === 0 ? (
          <EmptyState icon={<CheckCircle2 size={20} />} title="Everyone present today" />
        ) : (
          <div className="space-y-1.5 px-5 pb-5">
            {daily.absentees.map((a: any, i: number) => (
              <div key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                <Badge tone={a.status === 'absent' ? 'red' : 'amber'}>{a.status}</Badge>
                <span className="font-medium text-slate-700">{a.first_name} {a.last_name}</span>
                <span className="ml-auto text-slate-400">{a.class_name}</span>
              </div>
            ))}
          </div>
        )}
        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <BarChart3 size={12} className="mr-1 inline" />
          {daily?.summary?.map((s: any) => `${s.status}: ${s.n}`).join(' · ') || 'No attendance today'}
        </div>
      </Card>
    </div>
  );
}
