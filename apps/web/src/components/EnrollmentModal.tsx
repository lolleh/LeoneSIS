/**
 * Student enrollment — the full admission workflow for the Sierra Leone
 * 6+3+3 structure. Picks PS / JSS / SSS, filters classes and rooms accordingly,
 * creates the student's portal account, and either creates a parent account
 * (with optional custom credentials) or links a parent who may already have
 * other children.
 */
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Button, Field, Input, Modal, Select } from './ui';

interface ClassOpt { id: string; name: string; level?: string; streams: { id: string; name: string }[] }
interface LevelDef { value: string; short: string; label: string; description: string; classes: string[]; classCount: number; subjectCount: number }
interface ParentOpt { id: string; first_name: string; last_name: string; username: string | null; children?: any[] }
interface RoomOpt { id: string; class_id: string; stream_id: string | null; name: string; stream_name: string | null }
interface SchoolOpt { code: string; name: string; district?: string }

const OTHER_SCHOOL = '__other_school__';

export default function EnrollmentModal({
  classes, onClose, onDone,
}: { classes: ClassOpt[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [levels, setLevels] = useState<LevelDef[]>([]);
  const [parents, setParents] = useState<ParentOpt[]>([]);
  const [schools, setSchools] = useState<SchoolOpt[]>([]);
  const [rooms, setRooms] = useState<RoomOpt[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creds, setCreds] = useState<string[] | null>(null);

  const [f, setF] = useState({
    level: 'primary', classId: '', streamId: '', roomId: '',
    firstName: '', middleName: '', lastName: '', gender: 'female', dateOfBirth: '',
    address: '', phone: '', previousSchoolChoice: '', previousSchoolOther: '',
    createStudentAccount: true, studentUsername: '', studentPassword: '',
    guardianMode: 'new' as 'new' | 'existing' | 'none',
    guardianId: '', guardianFirstName: '', guardianLastName: '',
    guardianRelationship: 'parent', guardianPhone: '', guardianEmail: '',
    createGuardianAccount: true, guardianUsername: '', guardianPassword: '',
  });
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ levels: LevelDef[] }>('GET', '/academics/reference')
      .then((d) => setLevels(d.levels)).catch(() => undefined);
    api<{ guardians: ParentOpt[] }>('GET', '/parents?limit=500')
      .then((d) => setParents(d.guardians)).catch(() => undefined);
    api<{ schools: SchoolOpt[] }>('GET', '/auth/schools')
      .then((d) => setSchools(d.schools)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!f.classId) { setRooms([]); return; }
    api<{ rooms: RoomOpt[] }>('GET', `/academics/rooms?classId=${f.classId}`)
      .then((d) => setRooms(d.rooms)).catch(() => setRooms([]));
  }, [f.classId]);

  // Classes belonging to the chosen category, in curriculum order.
  const levelClasses = useMemo(() => {
    const def = levels.find((l) => l.value === f.level);
    if (!def) return classes;
    return def.classes
      .map((name) => classes.find((c) => c.name.toLowerCase() === name.toLowerCase()))
      .filter((c): c is ClassOpt => !!c);
  }, [levels, f.level, classes]);

  const selectedClass = classes.find((c) => c.id === f.classId);
  const sssStreams = useMemo(() => {
    if (!selectedClass) return [];
    const all = selectedClass.streams ?? [];
    const named = all.filter((s) => ['Science', 'Commerce', 'Art'].includes(s.name));
    return named.length ? named : all;
  }, [selectedClass]);
  const availableRooms = rooms.filter((r) =>
    f.level === 'sss' ? r.stream_id === (f.streamId || null) : r.stream_id === null,
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const previousSchool = f.previousSchoolChoice === OTHER_SCHOOL
        ? f.previousSchoolOther.trim() || undefined
        : schools.find((s) => s.code === f.previousSchoolChoice)?.name;

      const body: any = {
        firstName: f.firstName.trim(), middleName: f.middleName.trim() || undefined,
        lastName: f.lastName.trim(), gender: f.gender, dateOfBirth: f.dateOfBirth || undefined,
        level: f.level, classId: f.classId,
        streamId: f.level === 'sss' ? f.streamId || undefined : undefined,
        roomId: f.roomId || undefined,
        address: f.address.trim() || undefined, phone: f.phone.trim() || undefined,
        previousSchool,
        createStudentAccount: f.createStudentAccount,
        studentUsername: f.createStudentAccount && f.studentUsername.trim() ? f.studentUsername.trim() : undefined,
        studentPassword: f.createStudentAccount && f.studentPassword ? f.studentPassword : undefined,
        guardianMode: f.guardianMode,
      };
      if (f.guardianMode === 'existing') {
        body.guardianId = f.guardianId;
        body.guardianRelationship = f.guardianRelationship;
      } else if (f.guardianMode === 'new') {
        Object.assign(body, {
          guardianFirstName: f.guardianFirstName.trim(),
          guardianLastName: f.guardianLastName.trim(),
          guardianRelationship: f.guardianRelationship,
          guardianPhone: f.guardianPhone.trim() || undefined,
          guardianEmail: f.guardianEmail.trim() || undefined,
          createGuardianAccount: f.createGuardianAccount,
          guardianUsername: f.createGuardianAccount && f.guardianUsername.trim() ? f.guardianUsername.trim() : undefined,
          guardianPassword: f.createGuardianAccount && f.guardianPassword ? f.guardianPassword : undefined,
        });
      }

      const res = await api<any>('POST', '/students/enroll', body);
      const bits: string[] = [`Admission № ${res.student.admission_no} · ${res.className}${res.roomName ? ` · ${res.roomName}` : ''}`];
      if (res.credentials?.username) bits.push(`Student: ${res.credentials.username} / ${res.credentials.password}`);
      if (res.guardianCredentials?.username) bits.push(`Parent: ${res.guardianCredentials.username} / ${res.guardianCredentials.password}`);
      if (f.guardianMode === 'existing') bits.push('Linked to the selected parent account');
      setCreds(bits);
      onDone(`${res.student.first_name} ${res.student.last_name} enrolled in ${res.className}.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const sectionTitle = 'mb-3 border-b border-slate-100 pb-2 text-xs font-bold uppercase tracking-wide text-slate-500';

  return (
    <Modal title="Enrol a new student" onClose={onClose} wide>
      {creds ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
            <div className="mb-2 font-bold">Student enrolled successfully</div>
            {creds.map((line) => <div key={line} className="py-0.5 font-mono text-xs">{line}</div>)}
          </div>
          <p className="text-xs text-slate-500">Copy the credentials now — generated passwords are shown only once.</p>
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          {/* Category */}
          <div>
            <div className={sectionTitle}>1 · School category</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(levels.length ? levels : [
                { value: 'primary', short: 'PS', label: 'Primary School', description: 'Class 1 – Class 6' },
                { value: 'jss', short: 'JSS', label: 'Junior Secondary', description: 'JSS 1 – JSS 3' },
                { value: 'sss', short: 'SSS', label: 'Senior Secondary', description: 'SSS 1 – SSS 3' },
              ]).map((l) => (
                <button
                  key={l.value}
                  type="button"
                  onClick={() => { set('level', l.value); set('classId', ''); set('streamId', ''); set('roomId', ''); }}
                  className={`rounded-xl border p-3 text-left transition ${f.level === l.value
                    ? 'border-mint-500 bg-mint-50 ring-2 ring-mint-500/20'
                    : 'border-slate-200 hover:border-mint-300 hover:bg-slate-50'}`}
                >
                  <div className="text-sm font-bold text-slate-800">{l.short} <span className="font-medium text-slate-500">· {l.label}</span></div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{l.description}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Student details */}
          <div>
            <div className={sectionTitle}>2 · Student details</div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="First name" required><Input value={f.firstName} onChange={(e) => set('firstName', e.target.value)} required /></Field>
              <Field label="Middle name"><Input value={f.middleName} onChange={(e) => set('middleName', e.target.value)} /></Field>
              <Field label="Last name" required><Input value={f.lastName} onChange={(e) => set('lastName', e.target.value)} required /></Field>
              <Field label="Gender">
                <Select value={f.gender} onChange={(e) => set('gender', e.target.value)}>
                  <option value="female">Female</option><option value="male">Male</option>
                </Select>
              </Field>
              <Field label="Date of birth"><Input type="date" value={f.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} /></Field>
              <Field label={`Admit to ${f.level.toUpperCase()} class`} required>
                <Select value={f.classId} onChange={(e) => { set('classId', e.target.value); set('streamId', ''); set('roomId', ''); }} required>
                  <option value="">— Select class —</option>
                  {levelClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              {f.level === 'sss' && selectedClass && sssStreams.length > 0 && (
                <Field label="Stream" required>
                  <Select value={f.streamId} onChange={(e) => { set('streamId', e.target.value); set('roomId', ''); }} required>
                    <option value="">— Select stream —</option>
                    {sssStreams.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </Field>
              )}
              {f.classId && (
                <Field label="Room" required hint="Every class and stream has at least two rooms">
                  <Select value={f.roomId} onChange={(e) => set('roomId', e.target.value)} required>
                    <option value="">— Select room —</option>
                    {availableRooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </Select>
                </Field>
              )}
              <Field label="Home address"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
              <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
              <Field label="Previous school">
                <Select
                  value={f.previousSchoolChoice}
                  onChange={(e) => set('previousSchoolChoice', e.target.value)}
                >
                  <option value="">— No previous school —</option>
                  <optgroup label="Schools on LeoneSIS">
                    {schools.map((s) => <option key={s.code} value={s.code}>{s.name}{s.district ? ` · ${s.district}` : ''}</option>)}
                  </optgroup>
                  <option value={OTHER_SCHOOL}>Other School…</option>
                </Select>
              </Field>
              {f.previousSchoolChoice === OTHER_SCHOOL && (
                <Field label="Name of previous school" required>
                  <Input value={f.previousSchoolOther} onChange={(e) => set('previousSchoolOther', e.target.value)}
                    placeholder="Type the school's full name" required />
                </Field>
              )}
            </div>
          </div>

          {/* Student account */}
          <div>
            <div className={sectionTitle}>3 · Student portal account</div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={f.createStudentAccount} onChange={(e) => set('createStudentAccount', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
              Create a login for this student
              <span className="font-normal text-slate-400">(leave the fields blank to auto-generate)</span>
            </label>
            {f.createStudentAccount && (
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Username" hint="Letters, digits, dot, dash or underscore"><Input value={f.studentUsername} onChange={(e) => set('studentUsername', e.target.value)} placeholder="auto-generated" /></Field>
                <Field label="Password" hint="At least 8 characters"><Input value={f.studentPassword} onChange={(e) => set('studentPassword', e.target.value)} placeholder="auto-generated" minLength={8} /></Field>
              </div>
            )}
          </div>

          {/* Parent / guardian */}
          <div>
            <div className={sectionTitle}>4 · Parent / guardian</div>
            <div className="mb-3 flex flex-wrap gap-2">
              {([['new', 'New parent'], ['existing', 'Existing parent'], ['none', 'No parent']] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => set('guardianMode', mode)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${f.guardianMode === mode
                    ? 'bg-plum-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {f.guardianMode === 'new' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Parent first name" required><Input value={f.guardianFirstName} onChange={(e) => set('guardianFirstName', e.target.value)} required /></Field>
                <Field label="Parent last name" required><Input value={f.guardianLastName} onChange={(e) => set('guardianLastName', e.target.value)} required /></Field>
                <Field label="Relationship">
                  <Select value={f.guardianRelationship} onChange={(e) => set('guardianRelationship', e.target.value)}>
                    <option value="parent">Parent</option><option value="mother">Mother</option><option value="father">Father</option>
                    <option value="guardian">Guardian</option><option value="stepmother">Stepmother</option><option value="stepfather">Stepfather</option>
                  </Select>
                </Field>
                <Field label="Phone"><Input value={f.guardianPhone} onChange={(e) => set('guardianPhone', e.target.value)} /></Field>
                <Field label="Email"><Input type="email" value={f.guardianEmail} onChange={(e) => set('guardianEmail', e.target.value)} /></Field>
              </div>
            )}
            {f.guardianMode === 'new' && (
              <div className="mt-4 rounded-xl border border-plum-100 bg-plum-50/40 p-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={f.createGuardianAccount} onChange={(e) => set('createGuardianAccount', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
                  Create a parent portal account
                  <span className="font-normal text-slate-400">(blank fields = auto-generated)</span>
                </label>
                {f.createGuardianAccount && (
                  <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Parent username" hint="Letters, digits, dot, dash or underscore"><Input value={f.guardianUsername} onChange={(e) => set('guardianUsername', e.target.value)} placeholder="auto-generated" /></Field>
                    <Field label="Parent password" hint="At least 8 characters"><Input value={f.guardianPassword} onChange={(e) => set('guardianPassword', e.target.value)} placeholder="auto-generated" minLength={8} /></Field>
                  </div>
                )}
              </div>
            )}
            {f.guardianMode === 'existing' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Select parent" required hint="A parent can be linked to several children">
                  <Select value={f.guardianId} onChange={(e) => set('guardianId', e.target.value)} required>
                    <option value="">— Select parent —</option>
                    {parents.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.first_name} {p.last_name}{p.username ? ` (${p.username})` : ' · no portal account'}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Relationship to student">
                  <Select value={f.guardianRelationship} onChange={(e) => set('guardianRelationship', e.target.value)}>
                    <option value="parent">Parent</option><option value="mother">Mother</option><option value="father">Father</option>
                    <option value="guardian">Guardian</option>
                  </Select>
                </Field>
              </div>
            )}
            {f.guardianMode === 'none' && (
              <p className="text-xs text-slate-500">You can link a parent later from the Parents page.</p>
            )}
          </div>

          {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Enrol student</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
