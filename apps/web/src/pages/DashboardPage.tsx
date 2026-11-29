import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Card, CardHeader, Loading, StatCard, Badge, EmptyState, Select } from '../components/ui';
import {
  Users, GraduationCap, UserRound, CalendarCheck, ClipboardList, BookOpen, AlertTriangle, CheckCircle2, Clock,
  Wallet, Megaphone, ArrowUpRight, NotebookPen, Receipt, CalendarDays, Sparkles,
} from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';

const COLORS = ['#0050c8', '#30a838', '#8fb6fa', '#f59e0b', '#dc2626'];
const money = (v: any) => `SLE ${Number(v ?? 0).toLocaleString()}`;

export default function DashboardPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [homework, setHomework] = useState<any[]>([]);

  useEffect(() => {
    api('GET', '/school/dashboard').then(setData).catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    if (role !== 'student' && role !== 'parent') return;
    api<any>('GET', '/fees/my').then((d) => setInvoices(d.invoices ?? [])).catch(() => setInvoices([]));
    api<any>('GET', '/school/homework').then((d) => setHomework(d.homework ?? [])).catch(() => setHomework([]));
  }, [role]);

  if (err) return <Card soft className="p-6 text-sm text-red-600">{err}</Card>;
  if (!data) return <Loading />;
  const firstName = (session?.user.fullName ?? session?.user.username ?? '').split(' ')[0];

  if (data.role === 'admin') {
    const attToday = Object.fromEntries(data.attendanceToday.map((r: any) => [r.status, r.n]));
    const trend = data.attendanceTrend.map((r: any) => ({ day: new Date(r.d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), pct: Number(r.pct) }));
    const avg = trend.length ? Math.round(trend.reduce((a: any, r: any) => a + r.pct, 0) / trend.length) : 0;
    return (
      <div className="ls-enter space-y-5">
        <PageIntro eyebrow="School Dashboard" title="Welcome Back!" highlight={firstName} subtitle="Here's what's happening at your school today." />

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Active Students" value={data.totals.students} icon={<GraduationCap size={20} />} accent="bg-brand-50 text-brand-700" />
          <StatCard label="Teachers" value={data.totals.teachers} icon={<Users size={20} />} accent="bg-brand-100 text-brand-700" />
          <StatCard label="Parents / Guardians" value={data.totals.parents} icon={<UserRound size={20} />} accent="bg-success-50 text-success-700" />
          <StatCard label="Classes" value={data.totals.classes} icon={<BookOpen size={20} />} accent="bg-success-100 text-success-700" />
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card soft className="lg:col-span-2">
            <CardHeader title="School Performance" subtitle="Present rate, last 30 days" action={<Badge tone="blue">{avg}% average</Badge>} />
            <div className="h-56 px-4 pb-4">
              {trend.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dbe7fa" />
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip />
                    <Line type="monotone" dataKey="pct" stroke="#0050c8" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <EmptyState title="No attendance data yet" />}
            </div>
          </Card>
          <Card soft>
            <CardHeader title="Today's Attendance" />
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
            <CardHeader title="Enrolment by Class" subtitle="Active students per class" />
            <div className="h-56 px-4 pb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.enrolmentByClass}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe7fa" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="n" fill="#0050c8" radius={[6, 6, 0, 0]} name="Students" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <div className="space-y-5">
            <Card soft>
              <CardHeader title="Quick Actions" />
              <div className="grid gap-2 px-5 pb-5">
                <QuickAction to="/students" icon={<UserRound size={17} />} label="Manage students" />
                <QuickAction to="/fees" icon={<Wallet size={17} />} label="Review fee statements" />
                <QuickAction to="/announcements" icon={<Megaphone size={17} />} label="Post announcement" />
              </div>
            </Card>
            <Card soft>
              <CardHeader title="Recent Activities" />
              <div className="space-y-2 px-5 pb-5">
                <ActivityLine icon={<Clock size={15} />} tone="amber" text={`${attToday['late'] ?? 0} students late today`} />
                <ActivityLine icon={<AlertTriangle size={15} />} tone="red" text={`${attToday['absent'] ?? 0} students absent today`} />
                <ActivityLine icon={<ClipboardList size={15} />} tone="blue" text={`${data.pendingResults} result submissions pending review`} />
                {data.announcements.slice(0, 2).map((a: any) => <ActivityLine key={a.id} icon={<Megaphone size={15} />} tone="blue" text={a.title} />)}
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (data.role === 'teacher') {
    return (
      <div className="ls-enter space-y-5">
        <PageIntro eyebrow="Teacher Dashboard" title="Hello," highlight={firstName} subtitle="Your classes and tasks for today." />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Classes assigned" value={data.assignments.length} icon={<BookOpen size={20} />} accent="bg-brand-50 text-brand-700" />
          <StatCard label="Attendance pending" value={data.attendancePending.length} icon={<CalendarCheck size={20} />} accent="bg-success-50 text-success-700" />
          <StatCard label="Draft results" value={data.draftResults} icon={<ClipboardList size={20} />} accent="bg-brand-100 text-brand-700" />
          <StatCard label="Recent conversations" value={data.recentConversations} icon={<Megaphone size={20} />} accent="bg-success-100 text-success-700" />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card soft>
            <CardHeader title="My Classes & Subjects" subtitle="Assignments for this term" />
            <div className="divide-y divide-brand-100 px-5 pb-4">
              {data.assignments.length === 0 && <EmptyState title="No class assignments yet" subtitle="Ask your administrator to assign you to classes." />}
              {data.assignments.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="ls-icon-box h-10 w-10"><BookOpen size={17} /></div>
                    <div>
                      <div className="text-sm font-bold text-brand-800">{a.class_name}</div>
                      <div className="text-xs text-brand-500">{a.subject_name ?? '—'}</div>
                    </div>
                  </div>
                  {a.is_class_teacher && <Badge tone="blue">Class Teacher</Badge>}
                </div>
              ))}
            </div>
          </Card>
          <Card soft>
            <CardHeader title="Attendance Pending" subtitle="Classes not yet marked today" />
            <div className="divide-y divide-brand-100 px-5 pb-4">
              {data.attendancePending.length === 0 && <EmptyState icon={<CheckCircle2 size={20} />} title="All done for today" />}
              {data.attendancePending.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between py-3">
                  <div className="text-sm font-bold text-brand-800">{c.name}</div>
                  <Badge tone="amber">{c.students} students</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (data.role === 'student') {
    return (
      <div className="ls-enter space-y-5">
        <StudentSummary
          data={{ ...data, announcements: data.announcements ?? [] }}
          invoices={invoices}
          homework={homework}
          name={session?.user.fullName ?? firstName}
          className={session?.school?.name ?? 'My School'}
          isParent={false}
        />
      </div>
    );
  }

  return <ParentDashboard data={data} firstName={firstName} invoices={invoices} homework={homework} schoolName={session?.school?.name ?? 'My School'} />;
}

function PageIntro({ eyebrow, title, highlight, subtitle }: { eyebrow: string; title: string; highlight: string; subtitle: string }) {
  return (
    <div className="relative overflow-hidden rounded-[22px] bg-gradient-to-r from-brand-800 via-brand-700 to-brand-600 px-5 py-6 text-white shadow-lg shadow-brand-900/20 sm:px-7">
      <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <div className="relative">
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-200">{eyebrow}</div>
        <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-[28px]">{title} {highlight && <span className="text-brand-200">{highlight}</span>}</h1>
        <p className="mt-1 text-sm text-brand-100/85">{subtitle}</p>
      </div>
    </div>
  );
}

function QuickAction({ to, icon, label }: { to: string; icon: any; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-xl bg-brand-50 px-3 py-2.5 text-xs font-bold text-brand-700 transition hover:bg-brand-100">
      <span className="ls-icon-box h-9 w-9 rounded-lg">{icon}</span>
      <span className="flex-1">{label}</span>
      <ArrowUpRight size={15} />
    </Link>
  );
}

function ActivityLine({ icon, tone, text }: { icon: any; tone: 'blue' | 'amber' | 'red'; text: string }) {
  const tones = {
    blue: 'bg-brand-50 text-brand-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
  }[tone];
  return (
    <div className="flex items-start gap-2.5 text-xs font-medium text-brand-700">
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${tones}`}>{icon}</span>
      <span className="leading-relaxed">{text}</span>
    </div>
  );
}

function StudentSummary({ data, invoices, homework, name, className, isParent }: {
  data: any;
  invoices: any[];
  homework: any[];
  name: string;
  className: string;
  isParent: boolean;
}) {
  const counts = data.attendance?.counts ?? [];
  const present = counts.find((c: any) => c.status === 'present')?.n ?? 0;
  const absent = counts.find((c: any) => c.status === 'absent')?.n ?? 0;
  const late = counts.find((c: any) => c.status === 'late')?.n ?? 0;
  const pct = data.attendance?.pct ?? null;
  const billed = invoices.reduce((a, i) => a + Number(i.amount_due ?? 0), 0);
  const paid = invoices.reduce((a, i) => a + Number(i.amount_paid ?? 0), 0);
  const outstanding = Math.max(0, billed - paid);
  const feeRate = billed ? Math.round((paid / billed) * 100) : 0;
  const payments = invoices.filter((i) => Number(i.amount_paid) > 0).slice(0, 4);
  const subjects: string[] = Array.from(new Set<string>((data.timetable ?? []).map((s: any) => s.subject ?? s.subject_name ?? '').filter((x: string) => Boolean(x)))).slice(0, 6);
  const dayIndex = (new Date().getDay() + 6) % 7 + 1;
  const todaySlots = (data.timetable ?? []).filter((s: any) => s.day_of_week === dayIndex).slice(0, 4);
  const schedule = todaySlots.length ? todaySlots : (data.timetable ?? []).slice(0, 4);
  const todayLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const monthLabel = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <>
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 px-5 py-6 text-white shadow-lg shadow-brand-900/20 sm:px-7">
        <div className="pointer-events-none absolute -bottom-20 -right-10 h-60 w-60 rounded-full bg-success-500/25 blur-2xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold ring-1 ring-white/20">
            {name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'SL'}
          </div>
          <div className="min-w-0">
            {isParent && <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold tracking-wide"><UserRound size={12} /> VIEWING CHILD</div>}
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-[30px]">{name}</h1>
            <div className="mt-0.5 text-sm text-brand-100/90">{className} · {new Date().getFullYear()}/{new Date().getFullYear() + 1} Academic Year</div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {['Term 1', 'Term 2', 'Term 3'].map((t, i) => (
              <span key={t} className={`rounded-full px-3 py-1 text-[11px] font-bold ${i === 0 ? 'bg-white text-brand-800' : 'bg-white/15 text-white'}`}>{t}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Attendance" subtitle="Your attendance this term" action={<Badge tone="green">{pct !== null ? `${pct}% rate` : 'No data'}</Badge>} />
            <div className="px-5 pb-5">
              <div className="mb-3 flex items-end gap-2">
                <div className="ls-stat-value text-4xl">{pct !== null ? `${pct}%` : '—'}</div>
                <div className="mb-1 text-xs font-semibold text-brand-500">Attendance Rate</div>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-brand-100">
                <div className="h-full rounded-full bg-gradient-to-r from-brand-600 to-success-500" style={{ width: `${pct ?? 0}%` }} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <MiniStat icon={<CheckCircle2 size={16} />} label="Present" value={present} tone="green" />
                <MiniStat icon={<AlertTriangle size={16} />} label="Absent" value={absent} tone="red" />
                <MiniStat icon={<Clock size={16} />} label="Late" value={late} tone="amber" />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title={`${monthLabel} Fee Statement`} subtitle="Your latest fee position" action={<Link to="/my-fees" className="text-xs font-bold text-brand-600 hover:underline">View all</Link>} />
            <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
              <div className="rounded-2xl bg-brand-50 p-4">
                <div className="text-[10px] font-bold uppercase tracking-wide text-brand-500">Fee Rate</div>
                <div className="ls-stat-value mt-1 text-2xl">{feeRate}%</div>
              </div>
              <div className="rounded-2xl bg-success-50 p-4">
                <div className="text-[10px] font-bold uppercase tracking-wide text-success-700">Paid</div>
                <div className="mt-1 text-lg font-extrabold text-success-700">{money(paid)}</div>
              </div>
              <div className="rounded-2xl bg-amber-50 p-4">
                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Outstanding</div>
                <div className="mt-1 text-lg font-extrabold text-amber-700">{money(outstanding)}</div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="My Subjects" subtitle="Subjects on your timetable" />
            <div className="grid gap-2 px-5 pb-5 sm:grid-cols-2">
              {subjects.length === 0 && <EmptyState title="No subjects published yet" />}
              {subjects.map((s, i) => (
                <div key={s} className="flex items-center gap-3 rounded-xl bg-brand-50/70 px-3 py-2.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="text-xs font-bold text-brand-800">{s}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Today's Schedule" subtitle={todayLabel} action={<Link to="/timetable" className="text-xs font-bold text-brand-600 hover:underline">Full timetable</Link>} />
            <TimetableGrid slots={schedule} compact />
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Recent Payments" />
            <div className="divide-y divide-brand-100 px-5 pb-4">
              {payments.length === 0 && <EmptyState icon={<Receipt size={20} />} title="No payments recorded yet" />}
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="text-xs font-bold text-brand-800">{p.term_name ?? 'Fee payment'}</div>
                    <div className="text-[10px] text-brand-400">{new Date(p.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                  </div>
                  <div className="text-xs font-extrabold text-success-700">{money(p.amount_paid)}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Homework" subtitle="Recent assignments" />
            <div className="divide-y divide-brand-100 px-5 pb-4">
              {homework.length === 0 && <EmptyState icon={<NotebookPen size={20} />} title="No homework posted" />}
              {homework.slice(0, 4).map((h) => (
                <div key={h.id} className="py-3">
                  <div className="text-xs font-bold text-brand-800">{h.title}</div>
                  <div className="mt-0.5 text-[11px] text-brand-500">{h.subject_name ?? 'General'} · {h.class_name}</div>
                  {h.due_date && <div className="mt-1 text-[10px] font-semibold text-brand-400">Due {new Date(h.due_date).toLocaleDateString()}</div>}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="School Notice" />
            <div className="px-5 pb-5">
              {(data.announcements ?? []).length === 0 ? (
                <EmptyState icon={<Megaphone size={20} />} title="No announcements" />
              ) : (
                <div className="rounded-2xl bg-gradient-to-br from-brand-50 to-white p-4 ring-1 ring-brand-100">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-brand-800"><Sparkles size={14} className="text-brand-600" /> {data.announcements[0].title}</div>
                  <p className="mt-1.5 line-clamp-4 text-[11px] leading-relaxed text-brand-600">{data.announcements[0].body}</p>
                </div>
              )}
              {(data.announcements ?? []).slice(1, 3).map((a: any) => (
                <div key={a.id} className="mt-3 border-t border-brand-100 pt-3 text-xs font-semibold text-brand-700">{a.title}</div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function MiniStat({ icon, label, value, tone }: { icon: any; label: string; value: any; tone: 'green' | 'red' | 'amber' }) {
  const tones = {
    green: 'bg-success-50 text-success-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700',
  }[tone];
  return (
    <div className={`rounded-xl px-3 py-2.5 ${tones}`}>
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide">{icon} {label}</div>
      <div className="mt-1 text-lg font-extrabold">{value}</div>
    </div>
  );
}

function ParentDashboard({ data, firstName, invoices, homework, schoolName }: {
  data: any;
  firstName: string;
  invoices: any[];
  homework: any[];
  schoolName: string;
}) {
  const [view, setView] = useState<any>(data);
  const [selected, setSelected] = useState<string>(data.selectedStudentId ?? data.allChildren?.[0]?.id ?? '');
  const [loading, setLoading] = useState(false);
  const children: any[] = view.children ?? [];
  const allChildren: any[] = view.allChildren ?? [];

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
    <div className="ls-enter space-y-5">
      <PageIntro eyebrow="Parent Dashboard" title="Welcome," highlight={firstName} subtitle="Monitor your children's school life." />
      {allChildren.length > 0 && (
        <Card soft className="flex flex-wrap items-center gap-3 px-5 py-3.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-brand-500">Viewing child</span>
          <Select value={selected} onChange={(e) => choose(e.target.value)} className="w-full min-w-0 sm:w-auto sm:min-w-[240px] sm:max-w-sm">
            {allChildren.map((c) => (
              <option key={c.id} value={c.id}>
                {c.first_name} {c.last_name} — {c.class_name ?? 'No class'}
              </option>
            ))}
          </Select>
          {loading && <span className="text-xs text-brand-400">Loading…</span>}
          <span className="ml-auto text-xs text-brand-400">{allChildren.length} linked child{allChildren.length !== 1 ? 'ren' : ''}</span>
        </Card>
      )}

      {children.length === 0 ? (
        <Card soft><EmptyState icon={<UserRound size={20} />} title="No children linked yet" subtitle="Contact the school office to link your children." /></Card>
      ) : children.map((c: any) => (
        <StudentSummary
          key={c.id}
          data={{ ...c, announcements: view.announcements ?? [] }}
          invoices={invoices}
          homework={homework}
          name={`${c.first_name} ${c.last_name}`}
          className={c.class_name ?? schoolName}
          isParent
        />
      ))}
    </div>
  );
}

export function TimetableGrid({ slots, compact = false }: { slots: any[]; compact?: boolean }) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  if (!slots.length) return <EmptyState icon={<BookOpen size={20} />} title="No timetable published yet" />;
  if (compact) {
    return (
      <div className="divide-y divide-brand-100 px-5 pb-4">
        {slots.map((s: any, i: number) => (
          <div key={i} className="flex items-center gap-3 py-3">
            <div className="w-[86px] shrink-0 text-xs font-bold text-brand-600">{s.start_time?.slice(0, 5)}–{s.end_time?.slice(0, 5)}</div>
            <div className="ls-icon-box h-9 w-9 rounded-lg"><BookOpen size={16} /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-brand-800">{s.subject ?? s.subject_name ?? '—'}</div>
              <div className="text-[10px] text-brand-500">{s.teacher ?? s.room ?? 'Class session'}</div>
            </div>
            <Badge tone="blue">{days[(s.day_of_week ?? 1) - 1] ?? 'Today'}</Badge>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto px-5 pb-5">
      <div className="grid min-w-[720px] grid-cols-5 gap-2 pt-1">
        {days.map((d, di) => (
          <div key={d}>
            <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-500">
              <CalendarDays size={12} /> {d}
            </div>
            <div className="space-y-2">
              {slots.filter((s) => s.day_of_week === di + 1).map((s: any, i: number) => (
                <div key={i} className="rounded-xl bg-brand-50 px-3 py-2 ring-1 ring-brand-100">
                  <div className="text-xs font-bold text-brand-800">{s.subject ?? s.subject_name ?? '—'}</div>
                  <div className="text-[10px] text-brand-500">{s.start_time?.slice(0, 5)}–{s.end_time?.slice(0, 5)} {s.room ? `· ${s.room}` : ''}</div>
                  {s.teacher && <div className="mt-0.5 text-[10px] text-brand-400">{s.teacher}</div>}
                </div>
              ))}
              {slots.filter((s) => s.day_of_week === di + 1).length === 0 && (
                <div className="rounded-xl bg-brand-50/50 py-4 text-center text-[10px] text-brand-400">—</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
