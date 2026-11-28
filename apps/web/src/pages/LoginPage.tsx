import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { Button } from '../components/ui';
import { ChevronDown, Eye, EyeOff, Search, ShieldCheck, Building2, GraduationCap, Mail, MapPin, ArrowRight } from 'lucide-react';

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
  }, []);

  useEffect(() => {
    if (selected || schools.length === 0) return;
    const stored = localStorage.getItem('sis_school_code');
    if (!stored) return;
    const s = schools.find((x) => x.code === stored);
    if (s) setSelected(s);
  }, [schools, selected]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!dropRef.current?.contains(e.target as Node)) setDropOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const filtered = useMemo(
    () => schools.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(query.toLowerCase())).slice(0, 50),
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

  const accent = selected?.primary_color ?? '#0050c8';

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-white text-brand-800 lg:flex-row">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="ls-float absolute -left-56 -top-52 h-[42rem] w-[42rem] rounded-full bg-brand-100/80 blur-[130px]" />
        <div className="absolute -bottom-56 right-1/3 h-[34rem] w-[34rem] rounded-full bg-success-100/70 blur-[130px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(0,80,200,0.08),transparent_55%)]" />
      </div>

      <section className="relative z-10 hidden flex-1 flex-col justify-between overflow-hidden border-r border-brand-100 bg-gradient-to-br from-brand-50 via-white to-[#e1effe] px-8 py-10 lg:flex xl:px-14 xl:py-12">
        <div className="ls-enter">
          <div className="relative inline-block">
            <div className="pointer-events-none absolute -inset-8 -z-10 rounded-full bg-brand-200/60 blur-3xl" aria-hidden />
            <img src="/leonesis-logo.png?v=4" alt="LeoneSIS" className="w-[280px] drop-shadow-[0_14px_28px_rgba(0,43,125,0.12)] xl:w-[320px]" />
          </div>
          <p className="mt-3 text-[13px] font-bold uppercase tracking-[0.14em] text-brand-600">Every Student. Every School. One System.</p>
        </div>

        <div className="ls-enter-delay my-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1.5 text-[11px] font-bold text-brand-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-success-500" /> Now serving schools across Sierra Leone
          </div>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.12] tracking-tight text-brand-800 xl:text-[46px]">
            A Multi-School Student Information
            <span className="mt-1 block bg-gradient-to-r from-brand-600 to-success-500 bg-clip-text text-transparent">Management System for Sierra Leone.</span>
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-brand-600">
            Attendance, results, fees, library and communications in one secure place — built for the way Sierra Leone schools actually work.
          </p>
        </div>

        <div className="ls-enter-delay grid grid-cols-3 gap-3">
          {[
            { icon: GraduationCap, label: 'Locally Relevant' },
            { icon: Building2, label: 'Multi-School Support' },
            { icon: ShieldCheck, label: 'Secure & Reliable' },
          ].map((f) => (
            <div key={f.label} className="rounded-2xl border border-brand-100 bg-white/80 p-4 shadow-sm backdrop-blur">
              <div className="ls-icon-box mb-3 h-10 w-10 rounded-xl"><f.icon size={18} /></div>
              <div className="text-[12px] font-extrabold text-brand-800">{f.label}</div>
            </div>
          ))}
        </div>

        <footer className="ls-enter-delay mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-semibold text-brand-500">
          <span className="flex items-center gap-1.5"><Mail size={13} /> info@leonesis.org</span>
          <span className="flex items-center gap-1.5"><MapPin size={13} /> Sierra Leone</span>
          <span className="ml-auto">© {new Date().getFullYear()} LeoneSIS</span>
        </footer>
      </section>

      <section className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 lg:max-w-[620px] lg:px-8 lg:py-12">
        <div className="w-full max-w-[420px]">
          <div className="ls-enter mb-7 flex items-center gap-3 lg:hidden">
            <img src="/leonesis-icon.png?v=4" alt="" className="h-12 w-12 drop-shadow-sm" />
            <div>
              <div className="text-lg font-extrabold tracking-tight text-brand-800">LeoneSIS</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-brand-500">Every Student. Every School. One System.</div>
            </div>
          </div>

          <div className="ls-enter relative overflow-hidden rounded-[26px] border border-brand-100 bg-white p-6 shadow-[0_30px_80px_-32px_rgba(0,43,125,0.45)] sm:p-8">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-800 via-brand-600 to-success-500" aria-hidden />
            <div className="mb-7">
              <div className="mb-4 flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-brand-50 ring-1 ring-brand-100">
                <img src="/leonesis-icon.png?v=4" alt="LeoneSIS" className="h-full w-full object-contain p-1.5" />
              </div>
              <h2 className="text-[27px] font-extrabold leading-tight tracking-tight text-brand-800">Welcome Back!</h2>
              <p className="mt-1 text-sm text-brand-500">Sign in to your account</p>
            </div>

            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-brand-600">School <span className="text-red-500">*</span></label>
                <div ref={dropRef} className="relative">
                  <button
                    type="button"
                    onClick={() => { setDropOpen((o) => !o); setQuery(''); }}
                    className="ls-input flex items-center justify-between py-3 text-left hover:border-brand-400"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {selected ? (
                        <>
                          {selected.logo_path ? (
                            <img src={`/api/auth/logo/${selected.code}`} alt="" className="h-6 w-6 shrink-0 rounded object-contain" />
                          ) : (
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: accent }}>
                              {selected.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span className="truncate font-semibold text-brand-800">{selected.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-brand-400">{selected.code}</span>
                        </>
                      ) : <span className="text-brand-400">Choose your school…</span>}
                    </span>
                    <ChevronDown size={16} className={`shrink-0 text-brand-400 transition ${dropOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {dropOpen && (
                    <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-2xl shadow-brand-900/20">
                      <div className="flex items-center gap-2 border-b border-brand-100 px-3.5 py-2.5">
                        <Search size={14} className="text-brand-400" />
                        <input
                          autoFocus
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Search name or code…"
                          className="w-full bg-transparent text-sm text-brand-800 placeholder:text-brand-400 outline-none"
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto py-1.5">
                        {filtered.length === 0 && <div className="px-4 py-6 text-center text-xs text-brand-400">No schools found</div>}
                        {filtered.map((s) => (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => { setSelected(s); setDropOpen(false); }}
                            className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-brand-50 ${selected?.code === s.code ? 'bg-brand-50' : ''}`}
                          >
                            {s.logo_path ? (
                              <img src={`/api/auth/logo/${s.code}`} alt="" className="h-7 w-7 shrink-0 rounded object-contain" />
                            ) : (
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: s.primary_color }}>
                                {s.name.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-brand-800">{s.name}</span>
                              <span className="block text-[10px] text-brand-500">{s.district || s.education_level} · {s.code}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-brand-600">Username, email or student ID <span className="text-red-500">*</span></label>
                <input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. fatmata.20260001"
                  autoComplete="username"
                  required
                  className="ls-input"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-brand-600">Password <span className="text-red-500">*</span></label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    autoComplete="current-password"
                    required
                    className="ls-input pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-400 transition hover:text-brand-700"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-600">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-brand-300 accent-brand-600" />
                  Remember my school
                </label>
                <Link to="/forgot-password" className="text-xs font-bold text-brand-600 transition hover:text-brand-800 hover:underline">Forgot password?</Link>
              </div>

              {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">{error}</div>}

              <Button type="submit" loading={busy} className="w-full py-3 text-[15px] font-extrabold tracking-wide">
                {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} />
              </Button>
            </form>
          </div>

          <div className="ls-enter-delay mt-6 space-y-2.5 text-center text-xs">
            <p className="flex items-center justify-center gap-1.5 text-brand-500">
              <ShieldCheck size={13} className="text-success-600" /> School-scoped sessions · your data never leaves your school
            </p>
            <p className="text-brand-500">
              Platform administrator?{' '}
              <Link to="/platform-login" className="font-bold text-brand-700 transition hover:text-brand-900 hover:underline">Sign in here</Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
