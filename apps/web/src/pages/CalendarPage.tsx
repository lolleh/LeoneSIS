import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, EmptyState, Field, Input, Loading, Modal, Select, Textarea, Toast } from '../components/ui';
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, List, Plus, Trash2 } from 'lucide-react';

const TYPE_META: Record<string, { label: string; cls: string; dot: string }> = {
  holiday: { label: 'Holiday', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-100', dot: 'bg-emerald-500' },
  exam: { label: 'Examination', cls: 'bg-red-50 text-red-700 ring-red-100', dot: 'bg-red-500' },
  meeting: { label: 'Meeting', cls: 'bg-violet-50 text-violet-700 ring-violet-100', dot: 'bg-violet-500' },
  event: { label: 'Event', cls: 'bg-blue-50 text-blue-700 ring-blue-100', dot: 'bg-blue-500' },
  deadline: { label: 'Deadline', cls: 'bg-amber-50 text-amber-700 ring-amber-100', dot: 'bg-amber-500' },
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function dateKey(v: any): string {
  if (!v) return '';
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function monthMatrix(year: number, month: number) {
  const first = new Date(year, month, 1);
  // Monday-start index (0=Mon..6=Sun)
  const startOffset = (first.getDay() + 6) % 7;
  const total = daysInMonth(year, month);
  const cells: Array<{ date: string; day: number } | null> = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= total; d++) {
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ date, day: d });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: typeof cells[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export default function CalendarPage() {
  const { session } = useAuth();
  const isAdmin = session?.user.role === 'admin';
  const now = new Date();
  const [events, setEvents] = useState<any[] | null>(null);
  const [year, setYear] = useState(now.getFullYear().toString());
  const [view, setView] = useState<'calendar' | 'details'>('calendar');
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const yearNum = Number(year);

  const load = async () => {
    const d = await api<{ events: any[] }>('GET', `/school/calendar?from=${year}-01-01&to=${year}-12-31`);
    setEvents(d.events);
  };
  useEffect(() => { load(); }, [year]);

  // Keep selected month sensible when year changes
  useEffect(() => {
    if (yearNum === now.getFullYear()) {
      // keep current month selection if possible; no forced reset
    }
  }, [yearNum]);

  const grouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const e of events ?? []) {
      const m = dateKey(e.start_date).slice(0, 7);
      if (!map.has(m)) map.set(m, []);
      map.get(m)!.push(e);
    }
    for (const list of map.values()) list.sort((a, b) => dateKey(a.start_date).localeCompare(dateKey(b.start_date)));
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [events]);

  const eventsForDate = useMemo(() => {
    const cache = new Map<string, any[]>();
    return (date: string) => {
      if (cache.has(date)) return cache.get(date)!;
      const list = (events ?? []).filter((e) => {
        const start = dateKey(e.start_date);
        const end = dateKey(e.end_date || e.start_date);
        return start <= date && date <= end;
      });
      list.sort((a, b) => dateKey(a.start_date).localeCompare(dateKey(b.start_date)) || String(a.title).localeCompare(String(b.title)));
      cache.set(date, list);
      return list;
    };
  }, [events]);

  const weeks = useMemo(() => monthMatrix(yearNum, month), [yearNum, month]);

  const remove = async (id: string) => {
    try { await api('DELETE', `/school/calendar/${id}`); setToast({ msg: 'Event removed', tone: 'green' }); load(); }
    catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  const shiftMonth = (delta: number) => {
    let y = yearNum;
    let m = month + delta;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    const current = now.getFullYear();
    const allowed = new Set([current - 1, current, current + 1]);
    if (!allowed.has(y)) return;
    setYear(String(y));
    setMonth(m);
    setSelectedDay(null);
  };

  const monthLabel = new Date(yearNum, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const selectedEvents = selectedDay ? eventsForDate(selectedDay) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">School Calendar</h1>
          <p className="text-sm text-slate-500">Holidays, examinations, meetings and key deadlines.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200">
            <button
              onClick={() => setView('calendar')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${view === 'calendar' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <LayoutGrid size={14} /> Calendar
            </button>
            <button
              onClick={() => setView('details')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${view === 'details' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <List size={14} /> Details
            </button>
          </div>
          <Select value={year} onChange={(e) => { setYear(e.target.value); setSelectedDay(null); }} className="!w-28">
            {[0, 1, -1].map((d) => <option key={d} value={new Date().getFullYear() + d}>{new Date().getFullYear() + d}</option>)}
          </Select>
          {isAdmin && <Button onClick={() => setShowAdd(true)}><Plus size={15} /> Add event</Button>}
        </div>
      </div>

      {!events ? <Loading /> : view === 'calendar' ? (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <button onClick={() => shiftMonth(-1)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Previous month"><ChevronLeft size={18} /></button>
              <div className="text-sm font-bold text-slate-900">{monthLabel}</div>
              <button onClick={() => shiftMonth(1)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Next month"><ChevronRight size={18} /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {WEEKDAYS.map((d) => (
                <div key={d} className="px-1 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-slate-400">{d}</div>
              ))}
              {weeks.flat().map((cell, i) => {
                if (!cell) return <div key={`e-${i}`} className="min-h-[88px] rounded-xl bg-slate-50/60 sm:min-h-[104px]" />;
                const dayEvents = eventsForDate(cell.date);
                const isToday = cell.date === todayKey;
                const isSelected = cell.date === selectedDay;
                return (
                  <button
                    key={cell.date}
                    onClick={() => setSelectedDay(cell.date === selectedDay ? null : cell.date)}
                    className={`min-h-[88px] rounded-xl border p-1.5 text-left transition sm:min-h-[104px] sm:p-2 ${isSelected ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-200' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'} ${isToday ? 'ring-1 ring-blue-300' : ''}`}
                  >
                    <div className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${isToday ? 'bg-blue-700 text-white' : 'text-slate-700'}`}>{cell.day}</div>
                    <div className="space-y-0.5">
                      {dayEvents.slice(0, 3).map((e) => (
                        <div key={e.id} className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${TYPE_META[e.event_type]?.cls ?? 'bg-slate-50 text-slate-700 ring-slate-100'}`} title={e.title}>
                          {e.title}
                        </div>
                      ))}
                      {dayEvents.length > 3 && <div className="px-1 text-[10px] font-semibold text-slate-500">+{dayEvents.length - 3} more</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="p-5">
            {!selectedDay ? (
              <div className="text-sm text-slate-500">Select a day to view event details.</div>
            ) : (
              <div>
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  {new Date(`${selectedDay}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </h3>
                {selectedEvents.length === 0 ? (
                  <div className="text-sm text-slate-500">No events on this day.</div>
                ) : (
                  <div className="space-y-2">
                    {selectedEvents.map((e) => (
                      <div key={e.id} className={`flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 ring-1 ${TYPE_META[e.event_type]?.cls ?? 'bg-slate-50 text-slate-700 ring-slate-100'}`}>
                        <span className={`h-2.5 w-2.5 rounded-full ${TYPE_META[e.event_type]?.dot ?? 'bg-slate-400'}`} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold">{e.title}</div>
                          {e.description && <div className="mt-0.5 text-[11px] opacity-80">{e.description}</div>}
                          {dateKey(e.end_date || e.start_date) !== dateKey(e.start_date) && (
                            <div className="text-[10px] opacity-60">{dateKey(e.start_date)} to {dateKey(e.end_date)}</div>
                          )}
                        </div>
                        <Badge tone="slate">{TYPE_META[e.event_type]?.label ?? e.event_type}</Badge>
                        {isAdmin && <button onClick={() => remove(e.id)} className="text-current opacity-40 hover:opacity-90"><Trash2 size={14} /></button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      ) : events.length === 0 ? (
        <Card><EmptyState icon={<CalendarDays size={22} />} title={`No events in ${year}`} subtitle={isAdmin ? 'Add the first event.' : 'Nothing scheduled yet.'} /></Card>
      ) : (
        <div className="space-y-4">
          {grouped.map(([monthKey, list]) => (
            <Card key={monthKey} className="p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">
                {new Date(`${monthKey}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
              </h3>
              <div className="space-y-2">
                {list.map((e) => (
                  <div key={e.id} className={`flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 ring-1 ${TYPE_META[e.event_type]?.cls ?? 'bg-slate-50 text-slate-700 ring-slate-100'}`}>
                    <div className="w-14 text-center">
                      <div className="text-[10px] uppercase text-current opacity-70">{new Date(e.start_date).toLocaleDateString('en-GB', { month: 'short' })}</div>
                      <div className="text-lg font-bold leading-none">{Number(dateKey(e.start_date).slice(8, 10))}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold">{e.title}</div>
                      {e.description && <div className="mt-0.5 text-[11px] opacity-80">{e.description}</div>}
                      {e.end_date && dateKey(e.end_date) !== dateKey(e.start_date) && (
                        <div className="text-[10px] opacity-60">through {dateKey(e.end_date)}</div>
                      )}
                    </div>
                    <Badge tone="slate">{TYPE_META[e.event_type]?.label ?? e.event_type}</Badge>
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
