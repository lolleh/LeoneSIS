import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Card, CardHeader, Loading, StatCard, Badge, EmptyState, Select } from '../components/ui';
import {
  Users, GraduationCap, UserRound, CalendarCheck, ClipboardList, BookOpen, AlertTriangle, CheckCircle2, Clock,
} from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';

/** House palette: Mint 50 · Purple 30 · Mango 10 (plus alert red). */
const COLORS = ['#2de0a7', '#8b5cf6', '#ffb443', '#dc2626', '#0ea47a'];

export default function DashboardPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('GET', '/school/dashboard').then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <Card soft className="p-6 text-sm text-red-600">{err}</Card>;
  if (!data) return <Loading />;
  const firstName = (session?.user.fullName ?? session?.user.username ?? '').split(' ')[0];

  // ── ADMIN ──
  if (data.role === 'admin') {
    const attToday = Object.fromEntries(data.attendanceToday.map((r: any) => [r.status, r.n]));
    const trend = data.attendanceTrend.map((r: any) => ({ day: new Date(r.d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), pct: Number(r.pct) }));
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Good day, <span className="bg-gradient-to-r from-mint-600 to-plum-600 bg-clip-text text-transparent">{firstName}</span></h1>
          <p className="text-sm text-slate-500">Here's what's happening at your school today.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Active Students" value={data.totals.students} icon={<GraduationCap size={20} />} accent="bg-mint-50 text-mint-700" />
          <StatCard label="Teachers" value={data.totals.teachers} icon={<Users size={20} />} accent="bg-mint-100 text-mint-700" />
          <StatCard label="Parents / Guardians" value={data.totals.parents} icon={<UserRound size={20} />} accent="bg-plum-50 text-plum-700" />
          <StatCard label="Classes" value={data.totals.classes} icon={<BookOpen size={20} />} accent="bg-mango-50 text-mango-700" />
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <Card soft className="lg:col-span-2">
            <CardHeader title="Attendance trend" subtitle="Present rate, last 30 days" />
            <div className="h-56 px-4 pb-4">
              {trend.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip />
                    <Line type="monotone" dataKey="pct" stroke="#0ea47a" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <EmptyState title="No attendance data yet" />}
            </div>
          </Card>
          <Card soft>
            <CardHeader title="Today's attendance" />
            <div className="h-56 px-4 pb-4">
              {data.attendanceToday.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.attendanceToday.map((r: any) => ({ name: r.status, value: r.n }))} dataKey="value" innerRadius={45} outerRadius={70}>
                      {data.attendanceToday.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Legend />
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : <EmptyState icon={<CalendarCheck size={20} />} title="Attendance not taken today" />}
            </div>
          </Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <Card soft className="lg:col-span-2">
            <CardHeader title="Enrolment by class" />
            <div className="h-56 px-4 pb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.enrolmentByClass}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="n" fill="#2de0a7" radius={[6, 6, 0, 0]} name="Students" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card soft>
            <CardHeader title="Alerts" />
            <div className="space-y-3 px-5 pb-5">
              <div className="flex items-center gap-3 rounded-xl bg-mango-50 px-4 py-3">
                <Clock size={18} className="text-mango-600" />
                <div><div className="text-sm font-semibold text-mango-700">{attToday['late'] ?? 0} late today</div></div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-red-50 px-4 py-3">
                <AlertTriangle size={18} className="text-red-600" />
                <div><div className="text-sm font-semibold text-red-800">{attToday['absent'] ?? 0} absent today</div></div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-plum-50 px-4 py-3">
                <ClipboardList size={18} className="text-plum-600" />
                <div><div className="text-sm font-semibold text-plum-700">{data.pendingResults} result submissions pending review</div></div>
              </div>
              {data.announcements.slice(0, 3).map((a: any) => (
                <div key={a.id} className="rounded-xl bg-slate-50 px-4 py-3">
                  <div className="text-xs font-semibold text-slate-700">{a.title}</div>
                  <div className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleDateString()}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // ── TEACHER ──
  if (data.role === 'teacher') {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hello, <span className="bg-gradient-to-r from-mint-600 to-plum-600 bg-clip-text text-transparent">{firstName}</span></h1>
          <p className="text-sm text-slate-500">Your classes and tasks for today.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Classes assigned" value={data.assignments.length} icon={<BookOpen size={20} />} accent="bg-mint-50 text-mint-700" />
          <StatCard label="Attendance pending today" value={data.attendancePending.length} icon={<CalendarCheck size={20} />} accent="bg-mango-50 text-mango-700" />
          <StatCard label="Draft results" value={data.draftResults} icon={<ClipboardList size={20} />} accent="bg-plum-50 text-plum-700" />
          <StatCard label="Recent conversations" value={data.recentConversations} icon={<ClipboardList size={20} />} accent="bg-mint-100 text-mint-700" />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card soft>
            <CardHeader title="My classes & subjects" />
            <div className="divide-y divide-slate-100 px-5 pb-4">
              {data.assignments.length === 0 && <EmptyState title="No class assignments yet" subtitle="Ask your administrator to assign you to classes." />}
              {data.assignments.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{a.class_name}</div>
                    <div className="text-xs text-slate-500">{a.subject_name ?? '—'}</div>
                  </div>
                  {a.is_class_teacher && <Badge tone="blue">Class Teacher</Badge>}
                </div>
              ))}
            </div>
          </Card>
          <Card soft>
            <CardHeader title="Attendance pending" subtitle="Classes not yet marked today" />
            <div className="divide-y divide-slate-100 px-5 pb-4">
              {data.attendancePending.length === 0 && <EmptyState icon={<CheckCircle2 size={20} />} title="All done for today" />}
              {data.attendancePending.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between py-2.5">
                  <div className="text-sm font-semibold text-slate-800">{c.name}</div>
                  <Badge tone="amber">{c.students} students</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // ── STUDENT ──
  if (data.role === 'student') {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hi, <span className="bg-gradient-to-r from-mint-600 to-plum-600 bg-clip-text text-transparent">{firstName}</span></h1>
          <p className="text-sm text-slate-500">Your school day at a glance.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Attendance" value={data.attendance.pct !== null ? `${data.attendance.pct}%` : '—'} icon={<CalendarCheck size={20} />} accent="bg-mint-50 text-mint-700" />
          <StatCard label="Present days" value={data.attendance.counts.find((c: any) => c.status === 'present')?.n ?? 0} icon={<CheckCircle2 size={20} />} accent="bg-mint-100 text-mint-700" />
          <StatCard label="Absent days" value={data.attendance.counts.find((c: any) => c.status === 'absent')?.n ?? 0} icon={<AlertTriangle size={20} />} accent="bg-red-50 text-red-700" />
          <StatCard label="Late days" value={data.attendance.counts.find((c: any) => c.status === 'late')?.n ?? 0} icon={<Clock size={20} />} accent="bg-mango-50 text-mango-700" />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card soft>
            <CardHeader title="Latest grades" />
            <div className="divide-y divide-slate-100 px-5 pb-4">
              {data.recentGrades.length === 0 && <EmptyState title="No published results yet" />}
              {data.recentGrades.map((g: any, i: number) => (
                <div key={i} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{g.subject ?? g.name}</div>
                    <div className="text-xs text-slate-500">{g.name}</div>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{g.score ?? '—'} / {g.max_marks}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card soft>
            <CardHeader title="Announcements" />
            <div className="divide-y divide-slate-100 px-5 pb-4">
              {data.announcements.length === 0 && <EmptyState title="No announcements" />}
              {data.announcements.map((a: any) => (
                <div key={a.id} className="py-2.5">
                  <div className="text-sm font-semibold text-slate-800">{a.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{a.body}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <Card soft>
          <CardHeader title="My timetable" />
          <TimetableGrid slots={data.timetable} />
        </Card>
      </div>
    );
  }

  // ── PARENT ──
  return <ParentDashboard data={data} firstName={firstName} />;
}

/** Parent home: a switcher shows one child's data at a time. */
function ParentDashboard({ data, firstName }: { data: any; firstName: string }) {
  const [view, setView] = useState<any>(data);
  const [selected, setSelected] = useState<string>(
    data.selectedStudentId ?? data.allChildren?.[0]?.id ?? '',
  );
  const [loading, setLoading] = useState(false);
  const children: any[] = view.children ?? [];
  const allChildren: any[] = view.allChildren ?? [];

  // With no explicit selection the API returns every child; narrow to the
  // first one so a parent always sees a single child at a time.
  useEffect(() => {
    if (data.selectedStudentId || !data.allChildren?.length) return;
    const first = data.allChildren[0].id;
    api<any>('GET', `/school/dashboard?studentId=${encodeURIComponent(first)}`)
      .then((d) => setView(d)).catch(() => undefined);
  }, [data]);

  const choose = async (id: string) => {
    setSelected(id);
    setLoading(true);
    try {
      const next = await api<any>('GET', `/school/dashboard?studentId=${encodeURIComponent(id)}`);
      setView(next);
    } finally { setLoading(false); }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Welcome, <span className="bg-gradient-to-r from-mint-600 to-plum-600 bg-clip-text text-transparent">{firstName}</span></h1>
        <p className="text-sm text-slate-500">Monitor your children's school life.</p>
      </div>

      {allChildren.length > 0 && (
        <Card soft className="flex flex-wrap items-center gap-3 px-5 py-3.5">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Viewing child</span>
          <Select value={selected} onChange={(e) => choose(e.target.value)} className="w-full min-w-0 sm:w-auto sm:min-w-[240px] sm:max-w-sm">
            {allChildren.map((c) => (
              <option key={c.id} value={c.id}>
                {c.first_name} {c.last_name} — {c.class_name ?? 'No class'}
              </option>
            ))}
          </Select>
          {loading && <span className="text-xs text-slate-400">Loading…</span>}
          <span className="ml-auto text-xs text-slate-400">
            {allChildren.length} linked child{allChildren.length !== 1 ? 'ren' : ''}
          </span>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {children.length === 0 && <Card soft className="lg:col-span-2"><EmptyState icon={<UserRound size={20} />} title="No children linked yet" subtitle="Contact the school office to link your children." /></Card>}
        {children.map((c: any) => (
          <Card soft key={c.id} className="p-5">
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint-50 text-sm font-bold text-mint-700">
                {c.first_name[0]}{c.last_name[0]}
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">{c.first_name} {c.last_name}</div>
                <div className="text-xs text-slate-500">{c.class_name ?? '—'} · {c.admission_no}</div>
              </div>
              <div className="ml-auto text-right">
                <div className="text-lg font-bold text-mint-600">{c.attendance.pct !== null ? `${c.attendance.pct}%` : '—'}</div>
                <div className="text-[10px] text-slate-400">attendance</div>
              </div>
            </div>
            <div className="space-y-1.5">
              {c.recentGrades.length === 0 && <div className="text-xs text-slate-400">No published grades yet.</div>}
              {c.recentGrades.slice(0, 3).map((g: any, i: number) => (
                <div key={i} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-slate-700">{g.subject ?? g.name}</span>
                  <span className="font-bold text-slate-900">{g.score ?? '—'}/{g.max_marks}</span>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function TimetableGrid({ slots }: { slots: any[] }) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  if (!slots.length) return <EmptyState icon={<BookOpen size={20} />} title="No timetable published yet" />;
  return (
    <div className="overflow-x-auto px-5 pb-5">
      <div className="grid min-w-[720px] grid-cols-5 gap-2">
        {days.map((d, di) => (
          <div key={d}>
            <div className="mb-2 text-center text-xs font-bold text-slate-600">{d}</div>
            <div className="space-y-2">
              {slots.filter((s) => s.day_of_week === di + 1).map((s: any, i: number) => (
                <div key={i} className="rounded-xl bg-mint-50 px-3 py-2 ring-1 ring-mint-100">
                  <div className="text-xs font-semibold text-mint-700">{s.subject ?? s.subject_name ?? '—'}</div>
                  <div className="text-[10px] text-mint-600">{s.start_time?.slice(0, 5)}–{s.end_time?.slice(0, 5)} {s.room ? `· ${s.room}` : ''}</div>
                </div>
              ))}
              {slots.filter((s) => s.day_of_week === di + 1).length === 0 && (
                <div className="rounded-xl bg-slate-50 py-4 text-center text-[10px] text-slate-400">—</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
