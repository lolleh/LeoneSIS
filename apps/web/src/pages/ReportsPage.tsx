import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Card, CardHeader, EmptyState, Field, Loading, Select, Table } from '../components/ui';
import { BarChart3, TrendingUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

/** Examination analytics: per-student ranking and per-subject performance. */
export default function ReportsPage() {
  const [classes, setClasses] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [classId, setClassId] = useState('');
  const [termId, setTermId] = useState('');
  const [ranking, setRanking] = useState<any[] | null>(null);
  const [subjects, setSubjects] = useState<any[] | null>(null);

  useEffect(() => {
    Promise.all([
      api<{ classes: any[] }>('GET', '/academics/classes'),
      api<{ terms: any[] }>('GET', '/academics/terms'),
    ]).then(([c, t]) => {
      setClasses(c.classes);
      setTerms(t.terms);
      if (c.classes[0]) setClassId(c.classes[0].id);
      const cur = t.terms.find((x) => x.is_current) ?? t.terms[0];
      if (cur) setTermId(cur.id);
    });
  }, []);

  useEffect(() => {
    if (!classId || !termId) return;
    setRanking(null); setSubjects(null);
    Promise.all([
      api<{ summary: any[] }>('GET', `/exams/class-summary/${classId}?termId=${termId}`),
      api<{ subjects: any[] }>('GET', `/exams/subject-summary/${classId}?termId=${termId}`),
    ]).then(([r, s]) => { setRanking(r.summary); setSubjects(s.subjects); }).catch(() => { setRanking([]); setSubjects([]); });
  }, [classId, termId]);

  const className = classes.find((c) => c.id === classId)?.name ?? '';
  const classAvg = ranking?.length
    ? Math.round((ranking.reduce((a, r) => a + (r.avg_pct ?? 0), 0) / ranking.length) * 10) / 10
    : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Performance Analytics</h1>
        <p className="text-sm text-slate-500">Examination analysis per class — approved & published results only.</p>
      </div>

      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="w-52">
          <Field label="Class">
            <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="w-56">
          <Field label="Term">
            <Select value={termId} onChange={(e) => setTermId(e.target.value)}>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
            </Select>
          </Field>
        </div>
        {classAvg !== null && (
          <div className="ml-auto rounded-xl bg-blue-50 px-4 py-3 text-sm">
            <span className="text-xs text-blue-700">Class average</span>
            <div className="text-lg font-bold text-blue-900">{classAvg}%</div>
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Class ranking — ${className}`} subtitle="Weighted term average" />
          {!ranking ? <Loading /> : ranking.length === 0 ? (
            <EmptyState icon={<BarChart3 size={20} />} title="No approved results yet" subtitle="Enter and approve results for this class first." />
          ) : (
            <Table head={['Pos', 'Student', 'Average', 'Grade']}>
              {ranking.map((r) => (
                <tr key={r.admission_no}>
                  <td className="px-5 py-2.5">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${r.rank === 1 ? 'bg-amber-100 text-amber-700' : r.rank === 2 ? 'bg-slate-200 text-slate-700' : r.rank === 3 ? 'bg-orange-100 text-orange-700' : 'bg-slate-50 text-slate-500'}`}>
                      {r.rank}
                    </span>
                  </td>
                  <td className="px-5 py-2.5">
                    <div className="text-sm font-semibold text-slate-800">{r.first_name} {r.last_name}</div>
                    <div className="font-mono text-[10px] text-slate-400">{r.admission_no}</div>
                  </td>
                  <td className="px-5 py-2.5 font-bold text-slate-900">{r.avg_pct !== null ? `${Number(r.avg_pct).toFixed(1)}%` : '—'}</td>
                  <td className="px-5 py-2.5"><GradeBadge pct={r.avg_pct} /></td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Subject performance" subtitle="Average weighted score per subject" />
            {!subjects ? <Loading /> : subjects.length === 0 ? (
              <EmptyState icon={<TrendingUp size={20} />} title="No subject data yet" />
            ) : (
              <div className="h-64 px-4 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjects.map((s) => ({ name: s.subject, avg: s.avg_pct }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip />
                    <Bar dataKey="avg" fill="#2563eb" radius={[6, 6, 0, 0]} name="Average %" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {subjects && subjects.length > 0 && (
            <Card>
              <CardHeader title="Grade distribution by subject" subtitle="WAEC-style grade bands" />
              <Table head={['Subject', 'Avg', 'A', 'B', 'C', 'D', 'F']}>
                {subjects.map((s) => (
                  <tr key={s.subject_id}>
                    <td className="px-5 py-2.5 text-sm font-semibold text-slate-800">{s.subject}</td>
                    <td className="px-5 py-2.5 text-xs font-bold">{s.avg_pct}%</td>
                    <td className="px-5 py-2.5 text-center text-xs">{s.grade_a}</td>
                    <td className="px-5 py-2.5 text-center text-xs">{s.grade_b}</td>
                    <td className="px-5 py-2.5 text-center text-xs">{s.grade_c}</td>
                    <td className="px-5 py-2.5 text-center text-xs">{s.grade_d}</td>
                    <td className="px-5 py-2.5 text-center text-xs text-red-600">{s.grade_f}</td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export function GradeBadge({ pct }: { pct: number | null }) {
  if (pct === null || pct === undefined) return <Badge>—</Badge>;
  const p = Number(pct);
  const g = p >= 80 ? 'A' : p >= 70 ? 'B' : p >= 60 ? 'C' : p >= 50 ? 'D' : p >= 40 ? 'E' : 'F';
  const tone = p >= 70 ? 'green' : p >= 50 ? 'blue' : p >= 40 ? 'amber' : 'red';
  return <Badge tone={tone}>{g}</Badge>;
}
