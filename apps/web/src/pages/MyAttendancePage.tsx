/** Student's own attendance history — the "My Attendance" nav destination. */
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Card, CardHeader, EmptyState, Loading, Table } from '../components/ui';
import { CalendarCheck } from 'lucide-react';

export default function MyAttendancePage() {
  const { session } = useAuth();
  const studentId = session?.student?.id;
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!studentId) return;
    api<any>('GET', `/attendance/student/${studentId}`)
      .then(setData).catch((e: any) => setError(e.message));
  }, [studentId]);

  if (error) return <Card className="p-6 text-sm text-red-600">{error}</Card>;
  if (!studentId || !data) return <Loading />;

  const counts: Array<{ status: string; n: number }> = data.counts ?? [];
  const total = counts.reduce((a, c) => a + c.n, 0);
  const present = counts.find((c) => c.status === 'present')?.n ?? 0;
  const pct = total ? Math.round((present / total) * 1000) / 10 : null;
  const tone = (s: string) => s === 'present' ? 'green' : s === 'absent' ? 'red' : s === 'late' ? 'amber' : 'slate';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Attendance</h1>
        <p className="text-sm text-slate-500">Your daily attendance record and summary.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <div className="text-2xl font-bold text-mint-700">{pct !== null ? `${pct}%` : '—'}</div>
          <div className="text-xs font-medium text-slate-500">Present rate</div>
        </Card>
        {['present', 'absent', 'late'].map((s) => (
          <Card key={s} className="p-5">
            <div className="text-2xl font-bold text-slate-900">{counts.find((c) => c.status === s)?.n ?? 0}</div>
            <div className="text-xs font-medium capitalize text-slate-500">{s} days</div>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="Attendance history" subtitle="Most recent records first" />
        <Table
          head={['Date', 'Session', 'Class', 'Subject', 'Status', 'Note']}
          empty={(data.history ?? []).length === 0}
        >
          {(data.history ?? []).map((h: any, i: number) => (
            <tr key={`${h.attendance_date}-${h.session}-${i}`} className="hover:bg-slate-50/60">
              <td className="px-5 py-3 text-xs font-medium text-slate-800">
                {new Date(h.attendance_date).toLocaleDateString()}
              </td>
              <td className="px-5 py-3 text-xs capitalize text-slate-600">{h.session}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{h.class_name ?? '—'}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{h.subject_name ?? '—'}</td>
              <td className="px-5 py-3"><Badge tone={tone(h.status) as any}>{h.status}</Badge></td>
              <td className="px-5 py-3 text-xs text-slate-500">{h.note ?? '—'}</td>
            </tr>
          ))}
        </Table>
        {(data.history ?? []).length === 0 && (
          <div className="px-5 pb-5"><EmptyState icon={<CalendarCheck size={20} />} title="No attendance records yet" /></div>
        )}
      </Card>
    </div>
  );
}
