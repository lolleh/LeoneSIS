import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Loading, Modal, Select, Textarea, Toast } from '../components/ui';
import { BookOpen, Plus, Trash2, CalendarDays } from 'lucide-react';

export default function HomeworkPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const canPost = role === 'teacher' || role === 'admin';
  const [items, setItems] = useState<any[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const d = await api<{ homework: any[] }>('GET', '/homework');
    setItems(d.homework);
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Homework</h1>
          <p className="text-sm text-slate-500">
            {canPost ? 'Post homework for your assigned classes; students with portal accounts are notified.' : 'Homework posted for your class.'}
          </p>
        </div>
        {canPost && <Button onClick={() => setShowCreate(true)}><Plus size={15} /> Post homework</Button>}
      </div>

      {!items ? <Loading /> : items.length === 0 ? (
        <Card><EmptyState icon={<BookOpen size={22} />} title="No homework yet" subtitle={canPost ? 'Post the first assignment.' : 'Check back soon.'} /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((h) => {
            const overdue = h.due_date && h.due_date < new Date().toISOString().slice(0, 10);
            return (
              <Card key={h.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{h.title}</h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <Badge tone="blue">{h.class_name}</Badge>
                      {h.subject_name && <span>{h.subject_name}</span>}
                      <span>· {h.teacher_name ?? '—'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {h.due_date && (
                      <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${overdue ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                        <CalendarDays size={12} /> Due {h.due_date}{overdue ? ' (overdue)' : ''}
                      </span>
                    )}
                    {canPost && (
                      <button
                        className="text-slate-300 hover:text-red-500"
                        title="Delete"
                        onClick={async () => { try { await api('DELETE', `/homework/${h.id}`); setToast({ msg: 'Homework deleted', tone: 'green' }); load(); } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } }}
                      ><Trash2 size={14} /></button>
                    )}
                  </div>
                </div>
                {h.description && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{h.description}</p>}
              </Card>
            );
          })}
        </div>
      )}

      {showCreate && <CreateModal onClose={() => setShowCreate(false)} onDone={(msg) => { setShowCreate(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function CreateModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [f, setF] = useState({ classId: '', subjectId: '', title: '', description: '', dueDate: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => {
      setClasses(d.classes);
      if (d.classes[0]) setF((s) => ({ ...s, classId: d.classes[0].id }));
    });
    api<{ subjects: any[] }>('GET', '/academics/subjects').then((d) => setSubjects(d.subjects));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('POST', '/homework', {
        classId: f.classId, subjectId: f.subjectId || null, title: f.title,
        description: f.description || undefined, dueDate: f.dueDate || undefined,
      });
      onDone('Homework posted — students with portal accounts were notified.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Post homework" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Class" required>
            <Select value={f.classId} onChange={(e) => set('classId', e.target.value)} required>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Subject">
            <Select value={f.subjectId} onChange={(e) => set('subjectId', e.target.value)}>
              <option value="">— General —</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Title" required><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Exercise 3: fractions" required /></Field>
        <Field label="Instructions"><Textarea value={f.description} onChange={(e: any) => set('description', e.target.value)} rows={4} /></Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></Field>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Post homework</Button>
        </div>
      </form>
    </Modal>
  );
}
