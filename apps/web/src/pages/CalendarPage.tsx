import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, EmptyState, Field, Input, Loading, Modal, Select, Textarea, Toast } from '../components/ui';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';

const TYPE_META: Record<string, { label: string; cls: string }> = {
  holiday: { label: 'Holiday', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  exam: { label: 'Examination', cls: 'bg-red-50 text-red-700 ring-red-100' },
  meeting: { label: 'Meeting', cls: 'bg-violet-50 text-violet-700 ring-violet-100' },
  event: { label: 'Event', cls: 'bg-blue-50 text-blue-700 ring-blue-100' },
  deadline: { label: 'Deadline', cls: 'bg-amber-50 text-amber-700 ring-amber-100' },
};

export default function CalendarPage() {
  const { session } = useAuth();
  const isAdmin = session?.user.role === 'admin';
  const [events, setEvents] = useState<any[] | null>(null);
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const d = await api<{ events: any[] }>('GET', `/school/calendar?from=${year}-01-01&to=${year}-12-31`);
    setEvents(d.events);
  };
  useEffect(() => { load(); }, [year]);

  // Group by month for a readable year view
  const grouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const e of events ?? []) {
      const m = e.start_date.slice(0, 7);
      if (!map.has(m)) map.set(m, []);
      map.get(m)!.push(e);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [events]);

  const remove = async (id: string) => {
    try { await api('DELETE', `/school/calendar/${id}`); setToast({ msg: 'Event removed', tone: 'green' }); load(); }
    catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">School Calendar</h1>
          <p className="text-sm text-slate-500">Holidays, examinations, meetings and key deadlines.</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={year} onChange={(e) => setYear(e.target.value)} className="!w-28">
            {[0, 1, -1].map((d) => <option key={d} value={new Date().getFullYear() + d}>{new Date().getFullYear() + d}</option>)}
          </Select>
          {isAdmin && <Button onClick={() => setShowAdd(true)}><Plus size={15} /> Add event</Button>}
        </div>
      </div>

      {!events ? <Loading /> : events.length === 0 ? (
        <Card><EmptyState icon={<CalendarDays size={22} />} title={`No events in ${year}`} subtitle={isAdmin ? 'Add the first event.' : 'Nothing scheduled yet.'} /></Card>
      ) : (
        <div className="space-y-4">
          {grouped.map(([month, list]) => (
            <Card key={month} className="p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">
                {new Date(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
              </h3>
              <div className="space-y-2">
                {list.map((e) => (
                  <div key={e.id} className={`flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 ring-1 ${TYPE_META[e.event_type]?.cls ?? 'bg-slate-50 text-slate-700 ring-slate-100'}`}>
                    <div className="w-14 text-center">
                      <div className="text-[10px] uppercase text-current opacity-70">{new Date(e.start_date).toLocaleDateString('en-GB', { month: 'short' })}</div>
                      <div className="text-lg font-bold leading-none">{Number(e.start_date.slice(8, 10))}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold">{e.title}</div>
                      {e.description && <div className="mt-0.5 text-[11px] opacity-80">{e.description}</div>}
                      {e.end_date && e.end_date !== e.start_date && (
                        <div className="text-[10px] opacity-60">through {e.end_date}</div>
                      )}
                    </div>
                    <Badge tone="slate" >{TYPE_META[e.event_type]?.label ?? e.event_type}</Badge>
                    {isAdmin && <button onClick={() => remove(e.id)} className="text-current opacity-40 hover:opacity-90"><Trash2 size={14} /></button>}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {showAdd && <AddEventModal onClose={() => setShowAdd(false)} onDone={(msg) => { setShowAdd(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function AddEventModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [f, setF] = useState({ title: '', eventType: 'event', startDate: '', endDate: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('POST', '/school/calendar', {
        title: f.title, eventType: f.eventType, startDate: f.startDate,
        endDate: f.endDate || undefined, description: f.description || undefined,
      });
      onDone('Event added to the calendar.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Add calendar event" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title" required><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Mid-term break" required /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Type">
            <Select value={f.eventType} onChange={(e) => set('eventType', e.target.value)}>
              {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </Field>
          <Field label="Starts" required><Input type="date" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} required /></Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Ends (optional)"><Input type="date" value={f.endDate} onChange={(e) => set('endDate', e.target.value)} /></Field>
        </div>
        <Field label="Description"><Textarea value={f.description} onChange={(e: any) => set('description', e.target.value)} rows={3} /></Field>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Add event</Button>
        </div>
      </form>
    </Modal>
  );
}
