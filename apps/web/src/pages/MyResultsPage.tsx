import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, CardHeader, EmptyState, Loading, Select, Table } from '../components/ui';
import { ClipboardList, Printer } from 'lucide-react';

/** Published results + printable report card (student / parent / admin). */
export default function MyResultsPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const [studentId, setStudentId] = useState<string | null>(null);
  const [children, setChildren] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [termId, setTermId] = useState('');
  const [card, setCard] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  // Determine whose results to show
  useEffect(() => {
    (async () => {
      if (role === 'student') {
        const me = await api<any>('GET', '/auth/me');
        setStudentId(me.student?.id ?? null);
      } else if (role === 'parent') {
        const d = await api<{ children: any[] }>('GET', '/parents/children');
        setChildren(d.children);
        if (d.children[0]) setStudentId(d.children[0].id);
      } else {
        setStudentId('self');
      }
      const t = await api<{ terms: any[] }>('GET', '/academics/terms');
      setTerms(t.terms);
      if (t.terms[0]) setTermId(t.terms[0].id);
    })().catch(() => setLoading(false));
  }, [role]);

  useEffect(() => {
    if (!studentId || !termId) return;
    setLoading(true);
    api<any>('GET', `/exams/report-card/${studentId}?termId=${termId}`)
      .then(setCard)
      .catch(() => setCard(null))
      .finally(() => setLoading(false));
  }, [studentId, termId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{role === 'parent' ? 'Children\'s results' : 'My results'}</h1>
          <p className="text-sm text-slate-500">Only published results appear here.</p>
        </div>
        <Button variant="secondary" onClick={() => window.print()}><Printer size={15} /> Print report card</Button>
      </div>

      {role === 'parent' && children.length > 0 && (
        <div className="w-64">
          <Select value={studentId ?? ''} onChange={(e) => setStudentId(e.target.value)}>
            {children.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name} — {c.class_name ?? ''}</option>)}
          </Select>
        </div>
      )}

      <div className="w-64">
        <Select value={termId} onChange={(e) => setTermId(e.target.value)}>
          {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
        </Select>
      </div>

      {loading ? <Loading /> : !card ? (
        <Card><EmptyState icon={<ClipboardList size={22} />} title="No published results yet" subtitle="Results appear here once the school publishes them." /></Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Report card header */}
          <div className="border-b-4 border-blue-700 px-6 py-5 text-center" style={{ borderColor: session?.school.primaryColor }}>
            <div className="text-lg font-extrabold uppercase tracking-wide text-slate-900">{session?.school.name}</div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Terminal Report Sheet</div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-b border-slate-100 bg-slate-50 px-6 py-4 text-xs sm:grid-cols-4">
            <Info k="Student" v={card.student.name} />
            <Info k="Admission №" v={card.student.admissionNo} />
            <Info k="Class" v={card.student.className ?? '—'} />
            <Info k="Overall average" v={card.overallAverage !== null ? `${card.overallAverage}%` : '—'} />
            {card.grade && <Info k="Grade" v={`${card.grade.grade} — ${card.grade.remark}`} />}
            {card.rank !== null && <Info k="Position in class" v={`${card.rank}${['st','nd','rd'][card.rank-1] ?? 'th'}`} />}
            {card.classAverage !== null && <Info k="Class average" v={`${card.classAverage}%`} />}
          </div>

          <Table head={['Subject', 'Term score', 'Grade', 'Remark']} empty={card.subjects.length === 0}>
            {card.subjects.map((s: any, i: number) => (
              <tr key={i}>
                <td className="px-5 py-3 font-semibold text-slate-800">{s.subject}</td>
                <td className="px-5 py-3 font-bold text-slate-900">{s.termScore !== null ? `${s.termScore}%` : '—'}</td>
                <td className="px-5 py-3">{s.grade ? <Badge tone={['A','B'].includes(s.grade) ? 'green' : s.grade === 'F' ? 'red' : 'blue'}>{s.grade}</Badge> : '—'}</td>
                <td className="px-5 py-3 text-xs text-slate-500">{s.remark ?? ''}</td>
              </tr>
            ))}
          </Table>

          {(card.comments ?? []).length > 0 && (
            <div className="space-y-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
              {card.comments.map((c: any) => (
                <div key={c.id} className="text-xs text-slate-600">
                  <span className="font-bold text-slate-800">{c.subject_name ? `${c.subject_name} — ` : 'Head teacher: '}</span>
                  {c.comment}
                  {c.subject_name && c.teacher_name ? ` (${c.teacher_name})` : ''}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{k}</div>
      <div className="mt-0.5 font-semibold text-slate-800">{v}</div>
    </div>
  );
}
