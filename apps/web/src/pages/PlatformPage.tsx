import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Loading, Modal, Select, StatCard, Table, Toast } from '../components/ui';
import { Building2, GraduationCap, Users, LogOut, Plus, Search } from 'lucide-react';

/** Platform super-admin console: register schools, monitor, suspend/reactivate. */
export default function PlatformPage() {
  const [dash, setDash] = useState<any>(null);
  const [schools, setSchools] = useState<any[] | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [subFor, setSubFor] = useState<any | null>(null);
  const [detailFor, setDetailFor] = useState<any | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const [d, s] = await Promise.all([
      api<any>('GET', '/platform/dashboard'),
      api<{ schools: any[] }>('GET', '/platform/schools'),
    ]);
    // Attach each school's latest subscription status for the table
    const subs = await Promise.allSettled(
      s.schools.map((sc) => api<{ subscription: any }>('GET', `/platform/schools/${sc.code}/subscription`)),
    );
    const enriched = s.schools.map((sc, i) => {
      const r = subs[i] as PromiseFulfilledResult<{ subscription: any }>;
      return { ...sc, sub_status: r.status === 'fulfilled' ? (r.value.subscription?.status ?? null) : null, sub_ends_on: r.status === 'fulfilled' ? (r.value.subscription?.ends_on ?? null) : null };
    });
    setDash(d); setSchools(enriched);
  };
  useEffect(() => { load().catch(() => undefined); }, []);

  const setStatus = async (code: string, status: string) => {
    try {
      await api('PATCH', `/platform/schools/${code}/status`, { status });
      setToast({ msg: `School ${code} is now ${status}`, tone: 'green' });
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); }
  };

  const logout = async () => {
    const { setTokens } = await import('../api');
    setTokens(null, null);
    sessionStorage.removeItem('sis_platform');
    window.location.href = '/platform-login';
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="flex h-16 items-center gap-3 border-b border-slate-200 bg-slate-900 px-5 text-white">
        <img src="/leonesis-icon.png?v=3" alt="" className="h-9 w-9" />
        <div className="text-sm font-bold">LeoneSIS — Platform Administration</div>
        <button onClick={logout} className="ml-auto flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"><LogOut size={14} /> Sign out</button>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 p-5">
        {!dash ? <Loading /> : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Registered schools" value={dash.totalSchools} icon={<Building2 size={20} />} />
              <StatCard label="Active schools" value={dash.schoolsByStatus?.active ?? 0} icon={<Building2 size={20} />} accent="bg-emerald-50 text-emerald-700" />
              <StatCard label="Total students" value={dash.totalStudents} icon={<GraduationCap size={20} />} accent="bg-violet-50 text-violet-700" />
              <StatCard label="Total teachers" value={dash.totalTeachers} icon={<Users size={20} />} accent="bg-amber-50 text-amber-700" />
            </div>

            <Card>
              <CardHeader
                title="Registered schools"
                subtitle="Each school runs on its own isolated database"
                action={<Button onClick={() => setShowRegister(true)}><Plus size={15} /> Register school</Button>}
              />
              {!schools ? <Loading /> : schools.length === 0 ? (
                <EmptyState icon={<Building2 size={20} />} title="No schools yet" subtitle="Register the first school to provision its database." />
              ) : (
                <Table head={['Code', 'School', 'Type', 'Level', 'District', 'Status', 'Subscription', '']}>
                  {schools.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3 font-mono text-xs font-bold text-blue-700">{s.code}</td>
                      <td className="px-5 py-3">
                        <button
                          className="font-semibold text-blue-700 hover:underline"
                          onClick={() => setDetailFor(s)}
                          title="View details and enrolled students"
                        >{s.name}</button>
                      </td>
                      <td className="px-5 py-3 text-xs capitalize text-slate-600">{s.school_type.replace('_', ' ')}</td>
                      <td className="px-5 py-3 text-xs uppercase text-slate-600">{s.education_level}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{s.district ?? '—'}</td>
                      <td className="px-5 py-3">
                        <Badge tone={s.status === 'active' ? 'green' : s.status === 'suspended' ? 'red' : 'slate'}>{s.status}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        {s.sub_status ? <Badge tone={s.sub_status === 'active' ? 'green' : s.sub_status === 'expired' ? 'red' : 'amber'}>{s.sub_status}{s.sub_ends_on ? ` → ${s.sub_ends_on}` : ''}</Badge> : <Badge>none</Badge>}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-2 text-xs">
                          <button className="font-semibold text-slate-500 hover:text-blue-700" onClick={() => setSubFor(s)}>Subscription</button>
                          {s.status === 'active'
                            ? <button className="font-semibold text-red-600 hover:underline" onClick={() => setStatus(s.code, 'suspended')}>Suspend</button>
                            : <button className="font-semibold text-emerald-600 hover:underline" onClick={() => setStatus(s.code, 'active')}>Reactivate</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </>
        )}
      </div>

      {showRegister && <RegisterSchoolModal onClose={() => setShowRegister(false)} onDone={(msg) => { setShowRegister(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {subFor && <SubscriptionModal school={subFor} onClose={() => setSubFor(null)} onDone={(msg) => { setSubFor(null); setToast({ msg, tone: 'green' }); load(); }} />}
      {detailFor && (
        <SchoolDetailModal
          school={detailFor}
          onClose={() => setDetailFor(null)}
          onToast={(msg) => setToast({ msg, tone: 'green' })}
          onDone={(msg) => { setDetailFor(null); setToast({ msg, tone: 'green' }); load(); }}
        />
      )}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function RegisterSchoolModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [f, setF] = useState({
    name: '', registrationNo: '', schoolType: 'private', educationLevel: 'jss',
    address: '', chiefdom: '', district: '', region: 'western_area',
    phone: '', email: '', headteacherName: '',
    adminUsername: '', adminFullName: '', adminEmail: '', adminPassword: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creds, setCreds] = useState<string | null>(null);
  const [logo, setLogo] = useState<File | null>(null);
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
  const setAdmin = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api<any>('POST', '/platform/schools', {
        name: f.name, registrationNo: f.registrationNo || undefined,
        schoolType: f.schoolType, educationLevel: f.educationLevel,
        address: f.address || undefined, chiefdom: f.chiefdom || undefined,
        district: f.district || undefined, region: f.region,
        phone: f.phone || undefined, email: f.email || undefined,
        headteacherName: f.headteacherName || undefined, seedSubjects: true,
        admin: {
          username: f.adminUsername, password: f.adminPassword,
          fullName: f.adminFullName, email: f.adminEmail || undefined,
        },
      });
      let logoNote = '';
      if (logo) {
        try {
          const form = new FormData();
          form.append('logo', logo);
          await api('POST', `/platform/schools/${res.school.code}/logo`, form);
          logoNote = '\nSchool logo uploaded';
        } catch (e: any) { logoNote = `\nLogo upload failed: ${e.message}`; }
      }
      setCreds(`School code: ${res.school.code}\nDatabase: ${res.school.db_name}\nAdministrator: ${res.adminUsername}${logoNote}`);
      onDone(`School "${f.name}" registered with its own database.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Register a new school" onClose={onClose} wide>
      {creds ? (
        <div className="space-y-3">
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
            {creds.split('\n').map((l) => <div key={l} className="font-mono text-xs">{l}</div>)}
          </div>
          <div className="text-xs text-slate-500">The school's dedicated database was created, migrated and seeded. The administrator can sign in immediately.</div>
          <Button onClick={() => window.location.reload()}>Done</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">School details</h4>
          </div>
          <Field label="School name" required><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Atlantic Academy" required /></Field>
          <Field label="Registration number"><Input value={f.registrationNo} onChange={(e) => set('registrationNo', e.target.value)} /></Field>
          <Field label="School type">
            <Select value={f.schoolType} onChange={(e) => set('schoolType', e.target.value)}>
              <option value="government">Government</option>
              <option value="government_assisted">Government-Assisted</option>
              <option value="private">Private</option>
              <option value="mission">Mission</option>
              <option value="community">Community</option>
            </Select>
          </Field>
          <Field label="Education level">
            <Select value={f.educationLevel} onChange={(e) => set('educationLevel', e.target.value)}>
              <option value="pre_primary">Pre-primary</option>
              <option value="primary">Primary</option>
              <option value="jss">Junior Secondary (JSS)</option>
              <option value="sss">Senior Secondary (SSS)</option>
              <option value="jss_sss">JSS + SSS (no Primary)</option>
              <option value="combined">Combined (Primary + JSS + SSS)</option>
            </Select>
          </Field>
          <Field label="Region / Province">
            <Select value={f.region} onChange={(e) => set('region', e.target.value)}>
              <option value="western_area">Western Area</option>
              <option value="northern">Northern Province</option>
              <option value="southern">Southern Province</option>
              <option value="eastern">Eastern Province</option>
            </Select>
          </Field>
          <Field label="District"><Input value={f.district} onChange={(e) => set('district', e.target.value)} placeholder="Western Area Urban" /></Field>
          <Field label="Chiefdom"><Input value={f.chiefdom} onChange={(e) => set('chiefdom', e.target.value)} /></Field>
          <Field label="Address"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+232 ..." /></Field>
          <Field label="Official email"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Headteacher name"><Input value={f.headteacherName} onChange={(e) => set('headteacherName', e.target.value)} /></Field>
          <Field label="School logo" hint="Optional — shown on the login page (JPG/PNG, max 3 MB)">
            <Input type="file" accept="image/*" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
          </Field>

          <div className="sm:col-span-2 mt-2 border-t border-slate-100 pt-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Initial administrator account</h4>
          </div>
          <Field label="Admin full name" required><Input value={f.adminFullName} onChange={(e) => setAdmin('adminFullName', e.target.value)} required /></Field>
          <Field label="Admin username" required hint="Used to sign in"><Input value={f.adminUsername} onChange={(e) => setAdmin('adminUsername', e.target.value)} required /></Field>
          <Field label="Admin email"><Input type="email" value={f.adminEmail} onChange={(e) => setAdmin('adminEmail', e.target.value)} /></Field>
          <Field label="Admin password" required hint="Min 8 characters"><Input type="password" value={f.adminPassword} onChange={(e) => setAdmin('adminPassword', e.target.value)} required minLength={8} /></Field>

          {error && <div className="sm:col-span-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Register school & provision database</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Manage a school's SaaS subscription lifecycle (trial/active/expired). */
function SubscriptionModal({ school, onClose, onDone }: { school: any; onClose: () => void; onDone: (msg: string) => void }) {
  const [sub, setSub] = useState<any | null>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [f, setF] = useState({ status: 'trial', endsOn: '', planId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ subscription: any; plans: any[] }>('GET', `/platform/schools/${school.code}/subscription`).then((d) => {
      setSub(d.subscription);
      setPlans(d.plans ?? []);
      if (d.subscription) setF({ status: d.subscription.status, endsOn: d.subscription.ends_on ?? '', planId: d.subscription.plan_id ?? '' });
    }).catch(() => undefined);
  }, [school.code]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('PATCH', `/platform/schools/${school.code}/subscription`, {
        status: f.status, endsOn: f.endsOn || null, planId: f.planId || null,
      });
      onDone(`Subscription for ${school.name} is now ${f.status}.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Subscription — ${school.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
          {sub
            ? <>Current: <b className="capitalize">{sub.status}</b>{sub.ends_on ? <> · ends {sub.ends_on}</> : ''}{sub.plan_name ? <> · plan {sub.plan_name}</> : ''}</>
            : 'No subscription recorded yet. Schools without a subscription row are unaffected; an "expired" row blocks access.'}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Status">
            <Select value={f.status} onChange={(e) => set('status', e.target.value)}>
              <option value="trial">Trial</option>
              <option value="active">Active (paid)</option>
              <option value="expired">Expired (blocks access)</option>
            </Select>
          </Field>
          <Field label="Ends on"><Input type="date" value={f.endsOn} onChange={(e) => set('endsOn', e.target.value)} /></Field>
        </div>
        {plans.length > 0 && (
          <Field label="Plan">
            <Select value={f.planId} onChange={(e) => set('planId', e.target.value)}>
              <option value="">No plan</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name} — Le {p.price_monthly ?? 0}/mo · max {p.max_students ?? '∞'} students</option>)}
            </Select>
          </Field>
        )}
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save subscription</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Click a school in the list to edit it or browse every enrolled student. */
function SchoolDetailModal({
  school, onClose, onDone, onToast,
}: { school: any; onClose: () => void; onDone: (msg: string) => void; onToast: (msg: string) => void }) {
  const [tab, setTab] = useState<'details' | 'students' | 'users'>('details');
  const [detail, setDetail] = useState<any>(null);
  const [students, setStudents] = useState<any[] | null>(null);
  const [users, setUsers] = useState<any[] | null>(null);
  const [userQuery, setUserQuery] = useState('');
  const [userRole, setUserRole] = useState('');
  const [resetFor, setResetFor] = useState<any | null>(null);
  const [query, setQuery] = useState('');
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<any>('GET', `/platform/schools/${school.code}`).then((d) => {
      setDetail(d);
      setF({
        name: d.school.name ?? '', registrationNo: d.school.registration_no ?? '',
        schoolType: d.school.school_type ?? 'private', educationLevel: d.school.education_level ?? 'combined',
        address: d.school.address ?? '', chiefdom: d.school.chiefdom ?? '', district: d.school.district ?? '',
        region: d.school.region ?? 'western_area', phone: d.school.phone ?? '', email: d.school.email ?? '',
        headteacherName: d.school.headteacher_name ?? '', primaryColor: d.school.primary_color ?? '#1d4ed8',
        secondaryColor: d.school.secondary_color ?? '#0ea5e9', notes: d.school.notes ?? '',
      });
    }).catch((e: any) => setError(e.message));
  }, [school.code]);

  useEffect(() => {
    if (tab !== 'students') return;
    setStudents(null);
    api<{ students: any[] }>('GET', `/platform/schools/${school.code}/students?q=${encodeURIComponent(query)}`)
      .then((d) => setStudents(d.students)).catch((e: any) => setError(e.message));
  }, [tab, school.code, query]);

  useEffect(() => {
    if (tab !== 'users') return;
    setUsers(null);
    api<{ users: any[] }>('GET',
      `/platform/schools/${school.code}/users?q=${encodeURIComponent(userQuery)}&role=${encodeURIComponent(userRole)}`)
      .then((d) => setUsers(d.users)).catch((e: any) => setError(e.message));
  }, [tab, school.code, userQuery, userRole]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('PATCH', `/platform/schools/${school.code}`, {
        ...f,
        registrationNo: f.registrationNo || null, address: f.address || null,
        chiefdom: f.chiefdom || null, district: f.district || null, phone: f.phone || null,
        email: f.email || null, headteacherName: f.headteacherName || null, notes: f.notes || null,
      });
      onDone(`Details saved for ${school.name}.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={`${school.name} (${school.code})`} onClose={onClose} wide>
      <div className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1">
        {(['details', 'students', 'users'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold capitalize ${tab === t ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500'}`}>
            {t}
          </button>
        ))}
      </div>

      {error && <div className="mb-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}

      {tab === 'details' ? (
        !detail ? <Loading /> : (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2 flex flex-wrap gap-2 text-xs text-slate-500">
              <Badge tone="blue">{f.schoolType.replace('_', ' ')}</Badge>
              <Badge tone="slate">{f.educationLevel}</Badge>
              <span>Database: <span className="font-mono">{detail.school.db_name}</span></span>
              {detail.stats && <span>· {detail.stats.students ?? 0} students · {detail.stats.teachers ?? 0} teachers</span>}
            </div>
            <Field label="School name" required><Input value={f.name} onChange={(e) => set('name', e.target.value)} required /></Field>
            <Field label="Registration number"><Input value={f.registrationNo} onChange={(e) => set('registrationNo', e.target.value)} /></Field>
            <Field label="School type">
              <Select value={f.schoolType} onChange={(e) => set('schoolType', e.target.value)}>
                <option value="government">Government</option><option value="government_assisted">Government-Assisted</option>
                <option value="private">Private</option><option value="mission">Mission</option><option value="community">Community</option>
              </Select>
            </Field>
            <Field label="Education level">
              <Select value={f.educationLevel} onChange={(e) => set('educationLevel', e.target.value)}>
                <option value="pre_primary">Pre-primary</option><option value="primary">Primary</option>
                <option value="jss">Junior Secondary (JSS)</option><option value="sss">Senior Secondary (SSS)</option>
                <option value="jss_sss">JSS + SSS (no Primary)</option><option value="combined">Combined (Primary + JSS + SSS)</option>
              </Select>
            </Field>
            <Field label="Region / Province">
              <Select value={f.region} onChange={(e) => set('region', e.target.value)}>
                <option value="western_area">Western Area</option><option value="northern">Northern Province</option>
                <option value="southern">Southern Province</option><option value="eastern">Eastern Province</option>
              </Select>
            </Field>
            <Field label="District"><Input value={f.district} onChange={(e) => set('district', e.target.value)} /></Field>
            <Field label="Chiefdom"><Input value={f.chiefdom} onChange={(e) => set('chiefdom', e.target.value)} /></Field>
            <Field label="Address"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Official email"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Headteacher name"><Input value={f.headteacherName} onChange={(e) => set('headteacherName', e.target.value)} /></Field>
            <Field label="Primary colour"><Input type="color" value={f.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} className="h-10 p-1" /></Field>
            <Field label="Secondary colour"><Input type="color" value={f.secondaryColor} onChange={(e) => set('secondaryColor', e.target.value)} className="h-10 p-1" /></Field>
            <Field label="Notes" hint="Internal platform notes"><Input value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
            <div className="sm:col-span-2 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
              <Button type="submit" loading={busy}>Save changes</Button>
            </div>
          </form>
        )
      ) : tab === 'users' ? (
        <div>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder="Search name, username or email…" className="pl-9" />
            </div>
            <Select value={userRole} onChange={(e) => setUserRole(e.target.value)} className="max-w-[180px]">
              <option value="">All roles</option>
              <option value="admin">Admin</option><option value="teacher">Teacher</option>
              <option value="student">Student</option><option value="parent">Parent</option>
            </Select>
          </div>
          {!users ? <Loading /> : users.length === 0 ? (
            <EmptyState icon={<Users size={20} />} title="No users found" />
          ) : (
            <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200">
              <Table head={['Name', 'Username', 'Role', 'Status', '']}>
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">{u.full_name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{u.username}</td>
                    <td className="px-4 py-2.5"><Badge tone={u.role === 'admin' ? 'blue' : 'slate'}>{u.role}</Badge></td>
                    <td className="px-4 py-2.5"><Badge tone={u.status === 'active' ? 'green' : 'red'}>{u.status}</Badge></td>
                    <td className="px-4 py-2.5 text-right">
                      <button className="text-xs font-semibold text-plum-600 hover:underline" onClick={() => setResetFor(u)}>Reset password</button>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="relative mb-3 max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or admission №…" className="pl-9" />
          </div>
          {!students ? <Loading /> : students.length === 0 ? (
            <EmptyState icon={<GraduationCap size={20} />} title="No students found" subtitle="Enrol students from the school's admin account." />
          ) : (
            <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200">
              <Table head={['Admission №', 'Name', 'Gender', 'Class / Stream / Room', 'Status', 'Portal']}>
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{s.admission_no}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">{s.first_name} {s.last_name}</td>
                    <td className="px-4 py-2.5 text-xs capitalize text-slate-600">{s.gender ?? '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {[s.class_name, s.stream_name, s.room_name].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-2.5"><Badge tone={s.status === 'active' ? 'green' : 'slate'}>{s.status}</Badge></td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{s.portal_username ?? '—'}</td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
        </div>
      )}
      {resetFor && (
        <ResetPasswordModal
          school={school} user={resetFor}
          onClose={() => setResetFor(null)}
          onDone={(msg) => { setResetFor(null); onToast(msg); }}
        />
      )}
    </Modal>
  );
}

/** Platform-wide password reset for any account in a school database. */
function ResetPasswordModal({
  school, user, onClose, onDone,
}: { school: any; user: any; onClose: () => void; onDone: (msg: string) => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('PATCH', `/platform/schools/${school.code}/users/${user.id}/password`, { password });
      onDone(`Password reset for ${user.full_name} (${user.username}).`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Reset password" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-xl bg-plum-50 px-4 py-3 text-xs text-plum-800">
          Resetting <strong>{user.full_name}</strong> ({user.username}) · {user.role} in {school.name}.
          Their existing sessions will be signed out.
        </div>
        <Field label="New password" required hint="At least 8 characters">
          <Input type="text" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </Field>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Reset password</Button>
        </div>
      </form>
    </Modal>
  );
}
