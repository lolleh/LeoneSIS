import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { TimetableGrid } from './DashboardPage';
import { Button, Card, CardHeader, Field, Input, Loading, Modal, Select, Table, Toast } from '../components/ui';
import { Plus, Trash2 } from 'lucide-react';

export default function TimetablePage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const isAdmin = role === 'admin';
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState('');
  const [slots, setSlots] = useState<any[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  useEffect(() => {
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => {
      setClasses(d.classes);
      if (d.classes[0]) setClassId(d.classes[0].id);
    });
  }, []);

  useEffect(() => {
    setSlots(null);
    api<{ slots: any[] }>('GET', `/school/timetable${classId ? `?classId=${classId}` : ''}`).then((d) => setSlots(d.slots));
  }, [classId]);

  const removeSlot = async (id: string) => {
    await api('DELETE', `/school/timetable/${id}`);
    setToast({ msg: 'Slot removed', tone: 'green' });
    api<{ slots: any[] }>('GET', `/school/timetable?classId=${classId}`).then((d) => setSlots(d.slots));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Timetable</h1>
          <p className="text-sm text-slate-500">{isAdmin ? 'Weekly class schedule with teacher conflict prevention.' : 'Your teaching schedule.'}</p>
        </div>
        {isAdmin && <Button onClick={() => setShowAdd(true)}><Plus size={15} /> Add lesson</Button>}
      </div>

      {isAdmin && (
        <div className="w-56">
          <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
      )}

      <Card>
        <CardHeader title={isAdmin ? classes.find((c) => c.id === classId)?.name ?? 'Timetable' : 'My lessons'} />
        {!slots ? <Loading /> : slots.length === 0 ? (
          <div className="px-5 pb-6 text-sm text-slate-500">No lessons scheduled yet.</div>
        ) : (
          <>
            <TimetableGrid slots={slots} />
            {isAdmin && (
              <div className="border-t border-slate-100">
                <Table head={['Day', 'Time', 'Subject', 'Teacher', 'Room', '']}>
                  {slots.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-2.5 text-xs">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][s.day_of_week - 1]}</td>
                      <td className="px-5 py-2.5 text-xs font-mono">{s.start_time?.slice(0, 5)}–{s.end_time?.slice(0, 5)}</td>
                      <td className="px-5 py-2.5 text-xs">{s.subject_name ?? '—'}</td>
                      <td className="px-5 py-2.5 text-xs">{s.teacher_name ?? '—'}</td>
                      <td className="px-5 py-2.5 text-xs">{s.room ?? '—'}</td>
                      <td className="px-5 py-2.5 text-right"><button onClick={() => removeSlot(s.id)} className="text-red-500"><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
          </>
        )}
      </Card>

      {showAdd && (
        <AddSlotModal classes={classes} classId={classId} onClose={() => setShowAdd(false)} onDone={(msg) => {
          setShowAdd(false); setToast({ msg, tone: 'green' });
          api<{ slots: any[] }>('GET', `/school/timetable?classId=${classId}`).then((d) => setSlots(d.slots));
        }} />
      )}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function AddSlotModal({ classes, classId, onClose, onDone }: { classes: any[]; classId: string; onClose: () => void; onDone: (msg: string) => void }) {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [f, setF] = useState({ classId, subjectId: '', teacherId: '', dayOfWeek: 1, startTime: '08:00', endTime: '08:45', room: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ subjects: any[] }>('GET', '/academics/subjects').then((d) => setSubjects(d.subjects));
    api<{ teachers: any[] }>('GET', '/users/teachers').then((d) => setTeachers(d.teachers));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('POST', '/school/timetable', {
        classId: f.classId, subjectId: f.subjectId || null, teacherId: f.teacherId || null,
        dayOfWeek: Number(f.dayOfWeek), startTime: f.startTime, endTime: f.endTime, room: f.room || undefined,
      });
      onDone('Lesson added to the timetable.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Add timetable lesson" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Class">
          <Select value={f.classId} onChange={(e) => set('classId', e.target.value)} required>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Day">
          <Select value={f.dayOfWeek} onChange={(e) => set('dayOfWeek', e.target.value)}>
            <option value="1">Monday</option><option value="2">Tuesday</option><option value="3">Wednesday</option>
            <option value="4">Thursday</option><option value="5">Friday</option>
          </Select>
        </Field>
        <Field label="Subject">
          <Select value={f.subjectId} onChange={(e) => set('subjectId', e.target.value)}>
            <option value="">— Break / Assembly —</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Teacher">
          <Select value={f.teacherId} onChange={(e) => set('teacherId', e.target.value)}>
            <option value="">— None —</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
          </Select>
        </Field>
        <Field label="Start time"><Input type="time" value={f.startTime} onChange={(e) => set('startTime', e.target.value)} required /></Field>
        <Field label="End time"><Input type="time" value={f.endTime} onChange={(e) => set('endTime', e.target.value)} required /></Field>
        <Field label="Room"><Input value={f.room} onChange={(e) => set('room', e.target.value)} placeholder="Block A" /></Field>
        {error && <div className="sm:col-span-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="sm:col-span-2 flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Add lesson</Button>
        </div>
      </form>
    </Modal>
  );
}
