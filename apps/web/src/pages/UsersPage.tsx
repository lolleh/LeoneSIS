import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, Field, Input, Loading, Modal, Select, Table, Toast } from '../components/ui';
import { Plus, Search, ScrollText } from 'lucide-react';

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newCreds, setNewCreds] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (role) params.set('role', role);
    const d = await api<{ users: any[] }>('GET', `/users?${params}`);
    setUsers(d.users);
    setLoading(false);
  };

  useEffect(() => {
    api<{ logs: any[] }>('GET', '/users/audit-logs').then((d) => setLogs(d.logs)).catch(() => undefined);
  }, []);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, role]);

  const toggleStatus = async (u: any) => {
    try {
      await api('PATCH', `/users/${u.id}`, { status: u.status === 'active' ? 'inactive' : 'active' });
      setToast({ msg: `${u.full_name} ${u.status === 'active' ? 'deactivated' : 'activated'}`, tone: 'green' });
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  const resetPw = async (u: any) => {
    const pw = prompt(`New password for ${u.full_name} (min 8 chars):`);
    if (!pw) return;
    try {
      await api('PATCH', `/users/${u.id}`, { password: pw });
      setToast({ msg: 'Password reset', tone: 'green' });
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff & User Accounts</h1>
          <p className="text-sm text-slate-500">Create and manage admin and teacher accounts.</p>
        </div>
        <Button onClick={() => setShowCreate(true)}><Plus size={15} /> New account</Button>
      </div>

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users…" className="pl-9" />
          </div>
          <Select value={role} onChange={(e) => setRole(e.target.value)} className="max-w-[180px]">
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="teacher">Teacher</option>
            <option value="student">Student</option>
            <option value="parent">Parent</option>
          </Select>
        </div>
        {loading ? <Loading /> : (
          <Table head={['Name', 'Username', 'Role', 'Status', 'Last login', '']} empty={users.length === 0}>
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3 font-semibold text-slate-800">{u.full_name}</td>
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{u.username}</td>
                <td className="px-5 py-3"><Badge tone={u.role === 'admin' ? 'blue' : 'slate'}>{u.role}</Badge></td>
                <td className="px-5 py-3"><Badge tone={u.status === 'active' ? 'green' : 'red'}>{u.status}</Badge></td>
                <td className="px-5 py-3 text-xs text-slate-500">{u.last_login_at ? new Date(u.last_login_at).toLocaleString() : '—'}</td>
                <td className="px-5 py-3 text-right text-xs">
                  <button className="mr-3 font-semibold text-slate-500 hover:text-blue-700" onClick={() => resetPw(u)}>Reset password</button>
                  <button className={`font-semibold ${u.status === 'active' ? 'text-red-600 hover:underline' : 'text-emerald-600 hover:underline'}`} onClick={() => toggleStatus(u)}>
                    {u.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader title="Audit log" subtitle="Important administrative actions" action={<ScrollText size={16} className="text-slate-400" />} />
        <div className="max-h-72 overflow-y-auto px-5 pb-4">
          <div className="space-y-1.5">
            {logs.slice(0, 50).map((l) => (
              <div key={l.id} className="flex flex-wrap items-baseline gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span className="font-mono font-semibold text-blue-700">{l.action}</span>
                <span className="text-slate-600">{l.entity} {l.entity_id?.slice(0, 8)}</span>
                <span className="ml-auto text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
            {logs.length === 0 && <div className="py-6 text-center text-xs text-slate-400">No audit records yet</div>}
          </div>
        </div>
      </Card>

      {showCreate && (
        <CreateUserModal onClose={() => setShowCreate(false)} onCreated={(creds) => { setShowCreate(false); setNewCreds(creds); load(); }} />
      )}
      {newCreds && (
        <Modal title="Account created" onClose={() => setNewCreds(null)}>
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">{newCreds}</div>
          <div className="mt-3 text-xs text-slate-500">Share these credentials securely. The user should change the password after first login.</div>
        </Modal>
      )}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: (creds: string) => void }) {
  const [f, setF] = useState({ fullName: '', username: '', email: '', phone: '', role: 'teacher', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api<any>('POST', '/users', {
        fullName: f.fullName, username: f.username, email: f.email || undefined,
        phone: f.phone || undefined, role: f.role, password: f.password,
      });
      onCreated(`${f.role} account created — username: ${res.user.username}, password: (as entered)`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Create user account" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" required><Input value={f.fullName} onChange={(e) => set('fullName', e.target.value)} required /></Field>
        <Field label="Username" required hint="Letters, digits, dot, dash, underscore"><Input value={f.username} onChange={(e) => set('username', e.target.value)} required /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Role">
            <Select value={f.role} onChange={(e) => set('role', e.target.value)}>
              <option value="teacher">Teacher</option>
              <option value="admin">Administrator</option>
            </Select>
          </Field>
          <Field label="Temporary password" required hint="Min 8 characters">
            <Input value={f.password} onChange={(e) => set('password', e.target.value)} required minLength={8} />
          </Field>
        </div>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Create</Button>
        </div>
      </form>
    </Modal>
  );
}
