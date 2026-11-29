import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, Field, Input, Loading, Modal, Select, Table, Toast } from '../components/ui';
import { Plus, Search } from 'lucide-react';

export default function ParentsPage() {
  const [guardians, setGuardians] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [linkGuardian, setLinkGuardian] = useState<any | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    setLoading(true);
    const d = await api<{ guardians: any[] }>('GET', `/parents?q=${encodeURIComponent(q)}`);
    setGuardians(d.guardians);
    setLoading(false);
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Parents & Guardians</h1>
          <p className="text-sm text-slate-500">Guardians can be linked to multiple children.</p>
        </div>
        <Button onClick={() => setShowCreate(true)}><Plus size={15} /> New guardian</Button>
      </div>

      <Card>
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guardians…" className="pl-9" />
          </div>
        </div>
        {loading ? <Loading /> : (
          <Table head={['Name', 'Contact', 'Children', 'Portal account', '']} empty={guardians.length === 0}>
            {guardians.map((g) => (
              <tr key={g.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3 font-semibold text-slate-800">{g.first_name} {g.last_name}</td>
                <td className="px-5 py-3 text-xs text-slate-600">{g.phone ?? '—'}<br />{g.email ?? ''}</td>
                <td className="px-5 py-3 text-xs text-slate-600">
                  {(g.children ?? []).map((c: any) => (
                    <div key={c.id}>{c.name} <span className="font-mono text-[10px] text-slate-400">{c.admission_no}</span></div>
                  ))}
                  {(g.children ?? []).length === 0 && '—'}
                </td>
                <td className="px-5 py-3">
                  {g.username ? <Badge tone="green">{g.username}</Badge> : <Badge>None</Badge>}
                </td>
                <td className="px-5 py-3 text-right">
                  <button
                    className="mr-3 text-xs font-semibold text-plum-600 hover:underline"
                    onClick={() => setLinkGuardian(g)}
                  >Link student</button>
                  {!g.user_id && (
                    <button
                      className="text-xs font-semibold text-blue-700 hover:underline"
                      onClick={async () => {
                        try {
                          const r = await api<any>('POST', `/parents/${g.id}/account`);
                          setToast({ msg: `Account created — ${r.credentials.username}`, tone: 'green' });
                          load();
                        } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
                      }}
                    >Create portal account</button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {showCreate && <CreateGuardianModal onClose={() => setShowCreate(false)} onDone={(msg) => { setShowCreate(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {linkGuardian && (
        <LinkStudentModal
          guardian={linkGuardian}
          onClose={() => setLinkGuardian(null)}
          onDone={(msg) => { setLinkGuardian(null); setToast({ msg, tone: 'green' }); load(); }}
        />
      )}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function CreateGuardianModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [f, setF] = useState({
    firstName: '', lastName: '', phone: '', email: '', address: '',
    createAccount: false, username: '', password: '',
  });
  const [students, setStudents] = useState<any[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creds, setCreds] = useState<string | null>(null);
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ students: any[] }>('GET', '/students?limit=200').then((d) => setStudents(d.students));
  }, []);

  const toggle = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id); else s.add(id);
    setSelected(s);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api<any>('POST', '/parents', {
        firstName: f.firstName, lastName: f.lastName, phone: f.phone || undefined,
        email: f.email || undefined, address: f.address || undefined,
        createAccount: f.createAccount,
        username: f.createAccount && f.username.trim() ? f.username.trim() : undefined,
        password: f.createAccount && f.password ? f.password : undefined,
        studentIds: [...selected],
      });
      setCreds(res.credentials ? `Portal account — username: ${res.credentials.username} · password: ${res.credentials.password}` : null);
      onDone(`Guardian ${res.guardian.first_name} ${res.guardian.last_name} created.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Create guardian" onClose={onClose} wide>
      {creds ? (
        <div className="space-y-3">
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">{creds}</div>
          <Button onClick={() => window.location.reload()}>Done</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" required><Input value={f.firstName} onChange={(e) => set('firstName', e.target.value)} required /></Field>
          <Field label="Last name" required><Input value={f.lastName} onChange={(e) => set('lastName', e.target.value)} required /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Address"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <label className="flex items-center gap-2 self-end text-xs font-medium text-slate-600">
            <input type="checkbox" checked={f.createAccount} onChange={(e) => set('createAccount', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
            Create parent portal account
          </label>
          {f.createAccount && (
            <>
              <Field label="Parent username" hint="Leave blank to auto-generate">
                <Input value={f.username} onChange={(e) => set('username', e.target.value)} placeholder="auto-generated" />
              </Field>
              <Field label="Parent password" hint="At least 8 characters — blank to auto-generate">
                <Input value={f.password} onChange={(e) => set('password', e.target.value)} placeholder="auto-generated" minLength={8} />
              </Field>
            </>
          )}
          <div className="col-span-full">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Link children</h4>
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {students.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                  <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} className="h-3.5 w-3.5 rounded border-slate-300" />
                  <span className="font-medium text-slate-700">{s.first_name} {s.last_name}</span>
                  <span className="font-mono text-[10px] text-slate-400">{s.admission_no}</span>
                  <span className="ml-auto text-slate-400">{s.class_name ?? ''}</span>
                </label>
              ))}
            </div>
          </div>
          {error && <div className="col-span-full rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
          <div className="col-span-full flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Create guardian</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Link existing students to an existing parent (a parent may have many children). */
function LinkStudentModal({
  guardian, onClose, onDone,
}: { guardian: any; onClose: () => void; onDone: (msg: string) => void }) {
  const [students, setStudents] = useState<any[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [relationship, setRelationship] = useState('parent');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ students: any[] }>('GET', '/students?limit=500')
      .then((d) => setStudents(d.students)).catch((e: any) => setError(e.message));
  }, []);

  const linkedIds = new Set((guardian.children ?? []).map((c: any) => c.id));
  const available = students.filter((s) => !linkedIds.has(s.id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected.size) { setError('Select at least one student'); return; }
    setBusy(true); setError('');
    try {
      for (const id of selected) {
        await api('POST', `/students/${id}/guardians`, { guardianId: guardian.id, relationship });
      }
      onDone(`Linked ${selected.size} student${selected.size > 1 ? 's' : ''} to ${guardian.first_name} ${guardian.last_name}.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Link students to parent" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-xl bg-plum-50 px-4 py-3 text-sm text-plum-800">
          Linking children to <strong>{guardian.first_name} {guardian.last_name}</strong>
          {guardian.username ? ` (${guardian.username})` : ''}.
        </div>
        <Field label="Relationship">
          <Select value={relationship} onChange={(e) => setRelationship(e.target.value)}>
            <option value="parent">Parent</option><option value="mother">Mother</option><option value="father">Father</option>
            <option value="guardian">Guardian</option><option value="stepmother">Stepmother</option><option value="stepfather">Stepfather</option>
          </Select>
        </Field>
        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Select students</div>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
            {available.length === 0 && <div className="px-2 py-6 text-center text-xs text-slate-400">No unlinked students found</div>}
            {available.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} className="h-3.5 w-3.5 rounded border-slate-300" />
                <span className="font-medium text-slate-700">{s.first_name} {s.last_name}</span>
                <span className="font-mono text-[10px] text-slate-400">{s.admission_no}</span>
                <span className="ml-auto text-slate-400">{s.class_name ?? ''}{s.room_name ? ` · ${s.room_name}` : ''}</span>
              </label>
            ))}
          </div>
          {linkedIds.size > 0 && (
            <p className="mt-2 text-[11px] text-slate-400">
              Already linked: {(guardian.children ?? []).map((c: any) => c.name).join(', ')}
            </p>
          )}
        </div>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Link {selected.size || ''} student{selected.size === 1 ? '' : 's'}</Button>
        </div>
      </form>
    </Modal>
  );
}
