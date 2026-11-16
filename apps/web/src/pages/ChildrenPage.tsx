import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Card, CardHeader, EmptyState, Loading, Table } from '../components/ui';
import { UserRound, CalendarCheck } from 'lucide-react';

/** Parent view: children, attendance and linked library access. */
export default function ChildrenPage() {
  const [children, setChildren] = useState<any[] | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [detailData, setDetailData] = useState<any | null>(null);

  useEffect(() => {
    api<{ children: any[] }>('GET', '/parents/children').then((d) => setChildren(d.children));
  }, []);

  const openChild = async (id: string) => {
    setDetail(id);
    setDetailData(null);
    const d = await api<any>('GET', `/students/${id}`);
    setDetailData(d);
  };

  if (!children) return <Loading />;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Children</h1>
        <p className="text-sm text-slate-500">Attendance and profiles of your registered children.</p>
      </div>

      {children.length === 0 ? (
        <Card><EmptyState icon={<UserRound size={22} />} title="No children linked" subtitle="Ask the school office to link your children to your account." /></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {children.map((c) => (
            <Card key={c.id} className="p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700">
                  {c.first_name[0]}{c.last_name[0]}
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">{c.first_name} {c.last_name}</div>
                  <div className="text-xs text-slate-500">{c.class_name ?? '—'}{c.stream_name ? ` · ${c.stream_name}` : ''} · {c.admission_no}</div>
                </div>
                <Badge tone="green">{c.relationship}</Badge>
                <button className="ml-auto text-xs font-semibold text-blue-700 hover:underline" onClick={() => openChild(c.id)}>View attendance →</button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {detail && (
        <Card>
          <CardHeader title="Attendance history" subtitle={children.find((c) => c.id === detail)?.first_name} />
          {!detailData ? <Loading /> : detailData.history?.length === 0 ? (
            <EmptyState icon={<CalendarCheck size={20} />} title="No attendance records yet" />
          ) : (
            <Table head={['Date', 'Session', 'Status', 'Note']}>
              {(detailData.history ?? []).map((h: any, i: number) => (
                <tr key={i}>
                  <td className="px-5 py-2.5 text-xs font-medium text-slate-700">{h.attendance_date}</td>
                  <td className="px-5 py-2.5 text-xs capitalize text-slate-500">{h.session}</td>
                  <td className="px-5 py-2.5"><Badge tone={h.status === 'present' ? 'green' : h.status === 'absent' ? 'red' : 'amber'}>{h.status}</Badge></td>
                  <td className="px-5 py-2.5 text-xs text-slate-500">{h.note ?? ''}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
