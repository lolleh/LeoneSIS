import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Loading, Modal, Select, Table, Toast } from '../components/ui';
import { ClipboardList, Plus, Send, CheckCircle2, Megaphone } from 'lucide-react';

const TYPE_LABELS: Record<string, string> = {
  test: 'Class Test', ca: 'Continuous Assessment', assignment: 'Assignment',
  midterm: 'Midterm Exam', exam: 'End-of-Term Exam', mock: 'Mock Exam', external: 'External (NPSE/BECE/WASSCE)',
};

export default function ExamsPage() {
  const { session } = useAuth();
  const role = session?.user.role ?? 'admin';
  const [mode, setMode] = useState<'configure' | 'enter' | 'review'>('enter');
  const modes = role === 'admin'
    ? [['configure', 'Configure'], ['enter', 'Enter results'], ['review', 'Review & publish']]
    : [['enter', 'Enter results']];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Examinations & Grades</h1>
        <p className="text-sm text-slate-500">Draft → Submit → Approve → Publish. Students & parents see published results only.</p>
      </div>
      <div className="flex w-fit gap-1 rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200">
        {modes.map(([m, label]) => (
          <button key={m} onClick={() => setMode(m as any)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${mode === m ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'configure' && <ConfigureTab />}
      {mode === 'enter' && <EnterTab />}
      {mode === 'review' && <ReviewTab />}
    </div>
  );
}

// ── Configure: assessment definitions + grading scale ──────────────────────
function ConfigureTab() {
  const [terms, setTerms] = useState<any[]>([]);
  const [defs, setDefs] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [f, setF] = useState({ termId: '', name: '', type: 'test', maxMarks: 20, weight: 40, subjectId: '', classId: '' });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const [t, s, c] = await Promise.all([
      api<{ terms: any[] }>('GET', '/academics/terms'),
      api<{ subjects: any[] }>('GET', '/academics/subjects'),
      api<{ classes: any[] }>('GET', '/academics/classes'),
    ]);
    setTerms(t.terms); setSubjects(s.subjects); setClasses(c.classes);
    if (t.terms[0]) {
      setF((prev) => ({ ...prev, termId: prev.termId || t.terms[0].id }));
      const d = await api<{ definitions: any[] }>('GET', `/exams/definitions?termId=${t.terms[0].id}`);
      setDefs(d.definitions);
    }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!f.termId) return;
    api<{ definitions: any[] }>('GET', `/exams/definitions?termId=${f.termId}`).then((d) => setDefs(d.definitions));
  }, [f.termId]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await api('POST', '/exams/definitions', {
        termId: f.termId, name: f.name, type: f.type, maxMarks: Number(f.maxMarks), weight: Number(f.weight),
        subjectId: f.subjectId || null, classId: f.classId || null,
      });
      setF((s) => ({ ...s, name: '' }));
      const d = await api<{ definitions: any[] }>('GET', `/exams/definitions?termId=${f.termId}`);
      setDefs(d.definitions);
      setToast({ msg: 'Assessment added', tone: 'green' });
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } finally { setBusy(false); }
  };
  const remove = async (id: string) => { await api('DELETE', `/exams/definitions/${id}`); setDefs((d) => d.filter((x) => x.id !== id)); };

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Assessment categories" subtitle="Weighted contribution to the term score" />
        <div className="border-b border-slate-100 p-4">
          <Field label="Academic term">
            <Select value={f.termId} onChange={(e) => setF((s) => ({ ...s, termId: e.target.value }))}>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
            </Select>
          </Field>
        </div>
        <Table head={['Name', 'Type', 'Max', 'Weight', 'Subject', 'Class', '']} empty={defs.length === 0}>
          {defs.map((d) => (
            <tr key={d.id}>
              <td className="px-5 py-3 font-semibold text-slate-800">{d.name}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{TYPE_LABELS[d.type]}</td>
              <td className="px-5 py-3 text-xs">{d.max_marks}</td>
              <td className="px-5 py-3 text-xs font-bold text-blue-700">{d.weight}%</td>
              <td className="px-5 py-3 text-xs text-slate-500">{d.subject_name ?? 'All'}</td>
              <td className="px-5 py-3 text-xs text-slate-500">{d.class_name ?? 'All'}</td>
              <td className="px-5 py-3 text-right"><button onClick={() => remove(d.id)} className="text-red-500 hover:underline"><Plus size={12} className="rotate-45" /></button></td>
            </tr>
          ))}
        </Table>
        <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4">
          <div className="w-36"><Field label="Name"><Input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="Test 1" required /></Field></div>
          <div className="w-44">
            <Field label="Type">
              <Select value={f.type} onChange={(e) => setF((s) => ({ ...s, type: e.target.value }))}>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
          </div>
          <div className="w-20"><Field label="Max"><Input type="number" value={f.maxMarks} onChange={(e) => setF((s) => ({ ...s, maxMarks: Number(e.target.value) }))} /></Field></div>
          <div className="w-20"><Field label="Weight %"><Input type="number" value={f.weight} onChange={(e) => setF((s) => ({ ...s, weight: Number(e.target.value) }))} /></Field></div>
          <div className="w-44">
            <Field label="Subject">
              <Select value={f.subjectId} onChange={(e) => setF((s) => ({ ...s, subjectId: e.target.value }))}>
                <option value="">All subjects</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="w-36">
            <Field label="Class">
              <Select value={f.classId} onChange={(e) => setF((s) => ({ ...s, classId: e.target.value }))}>
                <option value="">All classes</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
          <Button type="submit" loading={busy}><Plus size={14} /> Add</Button>
        </form>
      </Card>
      <GradingScaleCard />
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function GradingScaleCard() {
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);
  const load = async () => { const d = await api<{ boundaries: any[] }>('GET', '/exams/grade-boundaries'); setRows(d.boundaries); };
  useEffect(() => { load(); }, []);
  const update = (i: number, key: string, v: any) => setRows((r) => r.map((x, j) => (i === j ? { ...x, [key]: v } : x)));
  const save = async () => {
    setBusy(true);
    try {
      await api('PUT', '/exams/grade-boundaries', {
        boundaries: rows.map((r) => ({
          grade: r.grade, minPct: Number(r.min_pct), maxPct: Number(r.max_pct),
          points: r.points ? Number(r.points) : undefined, remark: r.remark ?? undefined,
        })),
      });
      setToast({ msg: 'Grading scale saved', tone: 'green' });
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } finally { setBusy(false); }
  };
  return (
    <Card>
      <CardHeader title="Grading scale" subtitle="Editable per school (WAEC-style default)" />
      <div className="space-y-2 px-5 pb-3">
        {rows.map((r, i) => (
          <div key={r.id} className="flex items-center gap-2">
            <Input value={r.grade} onChange={(e) => update(i, 'grade', e.target.value)} className="!w-14 text-center font-bold" />
            <Input type="number" value={r.min_pct} onChange={(e) => update(i, 'min_pct', e.target.value)} className="!w-20" />
            <span className="text-xs text-slate-400">to</span>
            <Input type="number" value={r.max_pct} onChange={(e) => update(i, 'max_pct', e.target.value)} className="!w-20" />
            <Input value={r.remark ?? ''} onChange={(e) => update(i, 'remark', e.target.value)} className="flex-1 text-xs" placeholder="Remark" />
          </div>
        ))}
      </div>
      <div className="border-t border-slate-100 p-4"><Button onClick={save} loading={busy}>Save scale</Button></div>
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </Card>
  );
}

// ── Enter results ──────────────────────────────────────────────────────────
function EnterTab() {
  const [terms, setTerms] = useState<any[]>([]);
  const [termId, setTermId] = useState('');
  const [defs, setDefs] = useState<any[]>([]);
  const [selDef, setSelDef] = useState<string>('');
  const [sheet, setSheet] = useState<any>(null);
  const [scores, setScores] = useState<Record<string, { score: string; comment: string }>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  useEffect(() => {
    api<{ terms: any[] }>('GET', '/academics/terms').then((d) => { setTerms(d.terms); if (d.terms[0]) setTermId(d.terms[0].id); });
  }, []);
  useEffect(() => {
    if (!termId) return;
    api<{ definitions: any[] }>('GET', `/exams/definitions?termId=${termId}`).then((d) => { setDefs(d.definitions); setSelDef(''); setSheet(null); });
  }, [termId]);

  const openSheet = async (id: string) => {
    setSelDef(id);
    setSheet(null);
    const d = await api<any>('GET', `/exams/sheets/${id}`);
    setSheet(d);
    const m: Record<string, { score: string; comment: string }> = {};
    for (const s of d.students) m[s.id] = { score: s.result?.score ?? '', comment: s.result?.comment ?? '' };
    setScores(m);
  };

  const save = async (action: 'draft' | 'submit') => {
    if (!sheet) return;
    setBusy(true);
    try {
      await api('POST', '/exams/entries', {
        assessmentId: selDef, action,
        scores: sheet.students.map((s: any) => ({
          studentId: s.id,
          score: scores[s.id]?.score === '' ? null : Number(scores[s.id]?.score),
          comment: scores[s.id]?.comment || undefined,
        })),
      });
      setToast({ msg: action === 'submit' ? 'Results submitted for review' : 'Draft saved', tone: 'green' });
      openSheet(selDef);
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="w-56">
          <Field label="Term">
            <Select value={termId} onChange={(e) => setTermId(e.target.value)}>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="min-w-[240px] flex-1">
          <Field label="Assessment">
            <Select value={selDef} onChange={(e) => openSheet(e.target.value)}>
              <option value="">Select assessment…</option>
              {defs.map((d) => <option key={d.id} value={d.id}>{d.name} ({TYPE_LABELS[d.type]}) {d.subject_name ? `· ${d.subject_name}` : ''}</option>)}
            </Select>
          </Field>
        </div>
      </Card>

      {!sheet ? (
        <Card><EmptyState icon={<ClipboardList size={20} />} title="Select an assessment" subtitle="Choose a term and an assessment to enter scores." /></Card>
      ) : (
        <Card>
          <CardHeader
            title={`${sheet.definition.name} — max ${sheet.definition.max_marks} marks`}
            subtitle={`${sheet.definition.term_name}${sheet.definition.subject_name ? ` · ${sheet.definition.subject_name}` : ''}`}
            action={
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => save('draft')} loading={busy}>Save draft</Button>
                <Button onClick={() => save('submit')} loading={busy}><Send size={14} /> Submit for review</Button>
              </div>
            }
          />
          <Table head={['Student', 'Score', 'Comment', 'Status']} empty={sheet.students.length === 0}>
            {sheet.students.map((s: any) => (
              <tr key={s.id}>
                <td className="px-5 py-3">
                  <div className="font-semibold text-slate-800">{s.first_name} {s.last_name}</div>
                  <div className="font-mono text-[10px] text-slate-400">{s.admission_no}</div>
                </td>
                <td className="px-5 py-3">
                  <Input
                    type="number"
                    min={0}
                    max={Number(sheet.definition.max_marks)}
                    value={scores[s.id]?.score ?? ''}
                    onChange={(e) => setScores((m) => ({ ...m, [s.id]: { ...m[s.id], score: e.target.value } }))}
                    className="!w-24"
                  />
                </td>
                <td className="px-5 py-3">
                  <Input
                    value={scores[s.id]?.comment ?? ''}
                    onChange={(e) => setScores((m) => ({ ...m, [s.id]: { ...m[s.id], comment: e.target.value } }))}
                    placeholder="Optional remark"
                  />
                </td>
                <td className="px-5 py-3">
                  {s.result ? <Badge tone={s.result.status === 'published' ? 'green' : s.result.status === 'submitted' ? 'amber' : 'slate'}>{s.result.status}</Badge> : <Badge>Not entered</Badge>}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

// ── Review & publish (admin) ───────────────────────────────────────────────
function ReviewTab() {
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const d = await api<{ pending: any[] }>('GET', '/exams/pending');
    setPending(d.pending); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const act = async (id: string, action: 'approve' | 'reject' | 'publish') => {
    try {
      if (action === 'publish') {
        await api('POST', `/exams/definitions/${id}/publish`);
        setToast({ msg: 'Results published — now visible to students & parents', tone: 'green' });
      } else {
        await api('POST', `/exams/definitions/${id}/approve`, { action });
        setToast({ msg: action === 'approve' ? 'Approved' : 'Returned to draft', tone: 'green' });
      }
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  if (loading) return <Loading />;
  return (
    <Card>
      <CardHeader title="Pending submissions" subtitle="Teacher results awaiting administrative review" />
      {pending.length === 0 ? (
        <EmptyState icon={<CheckCircle2 size={20} />} title="Nothing awaiting review" />
      ) : (
        <Table head={['Assessment', 'Type', 'Class / Subject', 'Term', 'Pending', '']}>
          {pending.map((p) => (
            <tr key={p.id}>
              <td className="px-5 py-3 font-semibold text-slate-800">{p.name}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{TYPE_LABELS[p.type]}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{p.class_name ?? 'All'} · {p.subject_name ?? 'All'}</td>
              <td className="px-5 py-3 text-xs text-slate-600">{p.term_name}</td>
              <td className="px-5 py-3"><Badge tone="amber">{p.pending_count} scores</Badge></td>
              <td className="px-5 py-3 text-right">
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => act(p.id, 'reject')}>Reject</Button>
                  <Button variant="secondary" onClick={() => act(p.id, 'approve')}><CheckCircle2 size={14} /> Approve</Button>
                  <Button onClick={() => act(p.id, 'publish')}><Megaphone size={14} /> Publish</Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </Card>
  );
}
