import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, EmptyState, Field, Input, Loading, Modal, Select, Textarea, Toast } from '../components/ui';
import { Megaphone, Plus } from 'lucide-react';

export default function AnnouncementsPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const [items, setItems] = useState<any[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const d = await api<{ announcements: any[] }>('GET', '/comms/announcements');
    setItems(d.announcements);
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Announcements</h1>
          <p className="text-sm text-slate-500">School-wide and class notices.</p>
        </div>
        {(role === 'admin' || role === 'teacher') && <Button onClick={() => setShowCreate(true)}><Plus size={15} /> New announcement</Button>}
      </div>

      {!items ? <Loading /> : items.length === 0 ? (
        <Card><EmptyState icon={<Megaphone size={22} />} title="No announcements" /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((a) => (
            <Card key={a.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{a.title}</h3>
                <div className="flex gap-1.5">
                  <Badge tone="blue">{a.audience === 'class' ? `Class: ${a.class_name ?? ''}` : a.audience}</Badge>
                  <span className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{a.body}</p>
              <div className="mt-2 text-[10px] text-slate-400">Posted by {a.created_by_name ?? 'School'}</div>
            </Card>
          ))}
        </div>
      )}

      {showCreate && <CreateModal onClose={() => setShowCreate(false)} onDone={(msg) => { setShowCreate(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function CreateModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const { session } = useAuth();
  const role = session?.user.role;
  const [classes, setClasses] = useState<any[]>([]);
  const [f, setF] = useState({ title: '', body: '', audience: 'all', classId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => setClasses(d.classes)).catch(() => undefined);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('POST', '/comms/announcements', {
        title: f.title, body: f.body, audience: f.audience, classId: f.classId || undefined,
      });
      onDone('Announcement published.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const audiences = role === 'teacher'
    ? [['class', 'A specific class'], ['students', 'All students']]
    : [['all', 'Everyone'], ['students', 'All students'], ['parents', 'All parents'], ['teachers', 'All teachers'], ['class', 'A specific class']];

  return (
    <Modal title="Publish announcement" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title" required><Input value={f.title} onChange={(e) => set('title', e.target.value)} required /></Field>
        <Field label="Message" required><Textarea value={f.body} onChange={(e: any) => set('body', e.target.value)} rows={5} required /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Audience">
            <Select value={f.audience} onChange={(e) => set('audience', e.target.value)}>
              {audiences.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          {f.audience === 'class' && (
            <Field label="Class" required>
              <Select value={f.classId} onChange={(e) => set('classId', e.target.value)} required>
                <option value="">Select class…</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Publish</Button>
        </div>
      </form>
    </Modal>
  );
}
