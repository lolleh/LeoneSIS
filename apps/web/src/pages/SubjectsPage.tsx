/**
 * Catalogue of subjects offered in Sierra Leonean primary, junior secondary
 * and senior secondary schools, plus the canonical 6+3+3 class structure.
 * Schools can seed missing subjects/classes; everything is idempotent.
 */
import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, Loading, Toast } from '../components/ui';
import { BookOpen, CheckCircle2, Layers, Plus } from 'lucide-react';

interface LevelDef { value: string; short: string; label: string; description: string; classes: string[]; classCount: number; subjectCount: number }
interface SubjectRef { code: string; name: string; core?: boolean }

export default function SubjectsPage() {
  const [levels, setLevels] = useState<LevelDef[]>([]);
  const [catalogue, setCatalogue] = useState<Record<string, SubjectRef[]>>({});
  const [schoolSubjects, setSchoolSubjects] = useState<any[]>([]);
  const [classCounts, setClassCounts] = useState<Record<string, number>>({});
  const [active, setActive] = useState('primary');
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    try {
      const [ref, subs, cls] = await Promise.all([
        api<{ levels: LevelDef[]; subjects: Record<string, SubjectRef[]> }>('GET', '/academics/reference'),
        api<{ subjects: any[] }>('GET', '/academics/subjects'),
        api<{ classes: any[] }>('GET', '/academics/classes'),
      ]);
      setLevels(ref.levels);
      setCatalogue(ref.subjects);
      setSchoolSubjects(subs.subjects);
      const counts: Record<string, number> = {};
      for (const c of cls.classes) counts[c.level] = (counts[c.level] ?? 0) + 1;
      setClassCounts(counts);
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const seedStructure = async () => {
    setBusy('classes');
    try {
      const r = await api<{ created: number }>('POST', '/academics/classes/seed', {});
      setToast({ msg: r.created ? `Created ${r.created} standard class${r.created > 1 ? 'es' : ''}` : 'Class structure already complete', tone: 'green' });
      await load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
    finally { setBusy(''); }
  };

  const seedSubjects = async (subjectLevels: string[]) => {
    setBusy(subjectLevels.join(','));
    try {
      const r = await api<{ added: number; linked: number }>('POST', '/academics/subjects/seed', { levels: subjectLevels });
      setToast({
        msg: `Added ${r.added} subject${r.added === 1 ? '' : 's'}, linked to ${r.linked} class–subject pairs`,
        tone: 'green',
      });
      await load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
    finally { setBusy(''); }
  };

  const knownCodes = new Set(schoolSubjects.map((s) => s.code).filter(Boolean));
  const current = catalogue[active] ?? [];
  const currentLevel = levels.find((l) => l.value === active);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Subjects &amp; School Structure</h1>
        <p className="text-sm text-slate-500">Sierra Leone's 6+3+3 system — PS, JSS and SSS — with the subjects offered at each level.</p>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint-50 text-mint-700"><Layers size={20} /></span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Standard class structure</h2>
              <p className="text-xs text-slate-500">Primary · Class 1–6 &nbsp;|&nbsp; JSS 1–3 &nbsp;|&nbsp; SSS 1–3</p>
            </div>
          </div>
          <Button variant="secondary" onClick={seedStructure} loading={busy === 'classes'}>
            <Plus size={15} /> Create missing classes
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {levels.map((l) => {
            const n = classCounts[l.value] ?? 0;
            return (
              <div key={l.value} className={`rounded-xl border p-3 ${n >= l.classCount ? 'border-mint-200 bg-mint-50/60' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">{l.short} · {l.label}</span>
                  {n >= l.classCount ? <CheckCircle2 size={16} className="text-mint-600" /> : <Badge tone="amber">{n}/{l.classCount}</Badge>}
                </div>
                <div className="mt-1 text-xs text-slate-500">{l.classes.join(' · ')}</div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex items-center gap-2">
            <BookOpen size={17} className="text-plum-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Subject catalogue</h2>
              <p className="text-xs text-slate-500">{schoolSubjects.length} subjects currently in your school</p>
            </div>
          </div>
          <Button onClick={() => seedSubjects(levels.map((l) => l.value))} loading={busy === levels.map((l) => l.value).join(',')}>
            <Plus size={15} /> Add all catalogue subjects
          </Button>
        </div>

        <div className="flex gap-2 border-b border-slate-100 px-4 py-3">
          {levels.map((l) => (
            <button
              key={l.value}
              onClick={() => setActive(l.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${active === l.value
                ? 'bg-plum-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {l.short} <span className="font-normal opacity-80">· {l.classCount} classes</span>
            </button>
          ))}
        </div>

        {!currentLevel ? <Loading /> : (
          <div className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{currentLevel.label}</h3>
                <p className="text-xs text-slate-500">{currentLevel.description} · {current.length} subjects</p>
              </div>
              <Button variant="secondary" onClick={() => seedSubjects([active])} loading={busy === active}>
                <Plus size={15} /> Add these {currentLevel.short} subjects
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {current.map((s) => {
                const present = knownCodes.has(s.code);
                return (
                  <div key={s.code} className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 ${present ? 'border-mint-200 bg-mint-50/50' : 'border-slate-200'}`}>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold ${present ? 'bg-mint-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      {s.code}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">{s.name}</span>
                    {s.core && <Badge tone="blue">Core</Badge>}
                    {present && <CheckCircle2 size={15} className="shrink-0 text-mint-600" />}
                  </div>
                );
              })}
            </div>
            <p className="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
              This is a starter catalogue based on the national curriculum and WAEC examination subjects.
              Confirm the exact list against your school's current Ministry of Education requirements;
              you can add or remove subjects under Academics → Subjects at any time.
            </p>
          </div>
        )}
      </Card>

      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}
