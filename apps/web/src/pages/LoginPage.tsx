import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { Button, Card, Field, Input } from '../components/ui';
import { ChevronDown, Eye, EyeOff, Search, ShieldCheck, BookOpen, Users, Globe, Loader2 } from 'lucide-react';

interface SchoolOption { code: string; name: string; logo_path: string | null; primary_color: string; education_level: string; district: string }

export default function LoginPage() {
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [selected, setSelected] = useState<SchoolOption | null>(null);
  const [query, setQuery] = useState('');
  const [dropOpen, setDropOpen] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    api<{ schools: SchoolOption[] }>('GET', '/auth/schools').then((d) => setSchools(d.schools)).catch(() => undefined);
    const stored = localStorage.getItem('sis_school_code');
    const prefill = stored ? schools.find((s) => s.code === stored) : null;
    if (prefill) setSelected(prefill);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!dropRef.current?.contains(e.target as Node)) setDropOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const filtered = useMemo(
    () => schools.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(query.toLowerCase())).slice(0, 8),
    [schools, query],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selected) { setError('Please select your school.'); return; }
    setBusy(true);
    try {
      if (remember) localStorage.setItem('sis_school_code', selected.code);
      else localStorage.removeItem('sis_school_code');
      await login(selected.code, identifier.trim(), password);
      nav('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const accent = selected?.primary_color ?? '#1d4ed8';

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 lg:flex-row">
      {/* Brand / marketing panel */}
      <div className="relative hidden flex-1 flex-col justify-between overflow-hidden p-12 lg:flex">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-10 right-0 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative flex items-center gap-4 text-white">
          <img src="/nextsis-icon.png" alt="NextSIS" className="h-20 w-20 rounded-2xl shadow-lg ring-1 ring-white/15" />
          <div>
            <div className="text-2xl font-bold">NextSIS</div>
            <div className="text-xs text-blue-200">Student Information System · Sierra Leone</div>
          </div>
        </div>
        <div className="relative max-w-lg">
          <h1 className="text-4xl font-extrabold leading-tight text-white">
            One platform for every school.<br />
            <span className="text-blue-400">Your data, fully yours.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Each school runs on its own isolated, dedicated database — students, attendance,
            results, library and messaging — designed for government, mission, community
            and private schools across Sierra Leone.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4">
            {[
              { icon: <ShieldCheck size={18} />, label: 'Isolated tenant databases' },
              { icon: <Users size={18} />, label: 'Teachers, parents & students' },
              { icon: <BookOpen size={18} />, label: 'Digital library built-in' },
            ].map((f) => (
              <div key={f.label} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur">
                <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/20 text-blue-300">{f.icon}</div>
                <div className="text-[11px] font-medium leading-snug text-slate-300">{f.label}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-[11px] text-slate-400">
          <Globe size={12} className="mr-1 inline" /> Africa/Freetown · SLE · English
        </div>
      </div>

      {/* Login card */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 px-4 py-10 lg:m-6 lg:rounded-3xl lg:shadow-2xl">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center lg:text-left">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl shadow-lg lg:mx-0" style={{ backgroundColor: accent }}>
              {selected?.logo_path
                ? <img src={`/api/auth/logo/${selected.code}`} alt="" className="h-full w-full rounded-2xl bg-white object-contain p-1" />
                : <img src="/nextsis-icon.png" alt="NextSIS" className="h-full w-full rounded-2xl bg-white object-contain p-1.5" />}
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500">
              {selected ? `Welcome to ${selected.name}` : 'Select your school to continue'}
            </p>
          </div>

          <Card className="p-6">
            <form onSubmit={submit} className="space-y-4">
              {/* School selector */}
              <Field label="School" required>
                <div ref={dropRef} className="relative">
                  <button
                    type="button"
                    onClick={() => { setDropOpen((o) => !o); setQuery(''); }}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm text-slate-800 transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {selected ? (
                        <>
                          <span className="flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: selected.primary_color }}>
                            {selected.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="truncate">{selected.name}</span>
                          <span className="text-[10px] text-slate-400">{selected.code}</span>
                        </>
                      ) : <span className="text-slate-400">Choose your school…</span>}
                    </span>
                    <ChevronDown size={16} className={`text-slate-400 transition ${dropOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {dropOpen && (
                    <div className="absolute z-10 mt-1.5 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
                        <Search size={14} className="text-slate-400" />
                        <input
                          autoFocus
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Search school name or code…"
                          className="w-full text-sm outline-none"
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto py-1">
                        {filtered.length === 0 && <div className="px-4 py-6 text-center text-xs text-slate-400">No schools found</div>}
                        {filtered.map((s) => (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => { setSelected(s); setDropOpen(false); }}
                            className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50 ${selected?.code === s.code ? 'bg-blue-50/60' : ''}`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: s.primary_color }}>
                              {s.name.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-slate-800">{s.name}</span>
                              <span className="block text-[10px] text-slate-400">{s.district || s.education_level} · {s.code}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </Field>

              <Field label="Username, email or student ID" required>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. fatmata.20260001 or headteacher@school.sl"
                  autoComplete="username"
                  required
                />
              </Field>

              <Field label="Password" required>
                <div className="relative">
                  <Input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>

              <div className="flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                  Remember my school
                </label>
                <Link to="/forgot-password" className="text-xs font-semibold text-blue-700 hover:underline">Forgot password?</Link>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 ring-1 ring-red-100">{error}</div>
              )}

              <Button type="submit" loading={busy} className="w-full" style={{ backgroundColor: accent }}>
                {busy ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </Card>

          <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">
            Platform administrator? <Link to="/platform-login" className="font-semibold text-slate-500 hover:underline">Sign in here</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
