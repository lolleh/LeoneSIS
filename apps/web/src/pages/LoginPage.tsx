import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { Button } from '../components/ui';
import { ChevronDown, Eye, EyeOff, Search, ShieldCheck, BookOpen, Users, Globe, Sparkles } from 'lucide-react';

interface SchoolOption { code: string; name: string; logo_path: string | null; primary_color: string; education_level: string; district: string }

/**
 * NextSIS sign-in — "midnight aurora" theme.
 * Cohesive dark canvas with slow-drifting colour glows, a frosted glass
 * form card, and school-branded accents (the selected school's colour tints
 * the CTA and its logo appears in the card header).
 */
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

  // Preselect the remembered school once the list has loaded.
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

  const accent = selected?.primary_color ?? '#2563eb';
  const inputCls =
    'w-full rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-sm text-white placeholder:text-slate-500 transition outline-none focus:border-blue-400/60 focus:bg-white/[0.09] focus:ring-4 focus:ring-blue-500/10';
  const labelCls = 'mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400';

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#05070f] text-white lg:flex-row">
      {/* ── Aurora background ──────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="aurora-a absolute -left-48 -top-56 h-[36rem] w-[36rem] rounded-full bg-blue-600/35 blur-[120px]" />
        <div className="aurora-b absolute -right-40 top-1/4 h-[32rem] w-[32rem] rounded-full bg-emerald-500/22 blur-[120px]" />
        <div className="aurora-c absolute -bottom-40 left-1/3 h-[30rem] w-[30rem] rounded-full bg-amber-500/16 blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(3,5,12,0.5)_80%)]" />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)', backgroundSize: '56px 56px' }}
        />
      </div>

      {/* ── Brand side ─────────────────────────────────────────────────── */}
      <div className="relative z-10 hidden flex-1 flex-col justify-between p-8 lg:flex lg:p-12 xl:p-14">
        <header className="hidden items-center gap-4 lg:flex">
          <img src="/nextsis-icon.png?v=2" alt="NextSIS" className="h-14 w-14 lg:h-16 lg:w-16" />
          <div>
            <div className="text-xl font-extrabold tracking-tight lg:text-2xl">NextSIS</div>
            <div className="text-[11px] text-blue-200/80">Multi-School Student Information System</div>
          </div>
        </header>

        <div className="hidden max-w-2xl lg:block">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[11px] font-medium text-blue-200 backdrop-blur">
            <Sparkles size={12} className="text-amber-300" /> Built for Sierra Leone's schools
          </span>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight xl:text-5xl">
            Every school,
            <br />
            one secure platform.
            <br />
            <span className="bg-gradient-to-r from-sky-300 via-blue-300 to-emerald-300 bg-clip-text text-transparent">
              Your data, fully yours.
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-400">
            Each school runs on its own isolated database — students, attendance, results,
            fees, library and messaging — for government, mission, community and private
            schools across Sierra Leone.
          </p>

          <div className="mt-9 flex flex-wrap gap-x-8 gap-y-4">
            {[
              { icon: <ShieldCheck size={15} />, label: 'Isolated database per school', tint: 'text-blue-300 bg-blue-500/15' },
              { icon: <Users size={15} />, label: 'Staff, parents & students', tint: 'text-emerald-300 bg-emerald-500/15' },
              { icon: <BookOpen size={15} />, label: 'Results, fees & library built-in', tint: 'text-amber-300 bg-amber-500/15' },
            ].map((f) => (
              <div key={f.label} className="flex items-center gap-3">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full ${f.tint}`}>{f.icon}</span>
                <span className="text-xs font-medium text-slate-300">{f.label}</span>
              </div>
            ))}
          </div>
        </div>

        <footer className="hidden items-center gap-2 text-[11px] text-slate-500 lg:flex">
          <Globe size={12} /> Africa/Freetown (UTC+0) · SLE · English
          <span className="mx-2 text-slate-700">|</span>
          © {new Date().getFullYear()} NextSIS
        </footer>
      </div>

      {/* ── Sign-in side ───────────────────────────────────────────────── */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 lg:py-14">
        <div className="w-full max-w-[26rem]">
          {/* Compact brand for mobile */}
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <img src="/nextsis-icon.png?v=2" alt="" className="h-11 w-11" />
            <div className="text-lg font-extrabold tracking-tight">NextSIS</div>
          </div>

          <div className="ns-enter rounded-[28px] border border-white/10 bg-white/[0.045] p-7 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.7)] backdrop-blur-2xl">
            {/* Card header */}
            <div className="mb-6 flex items-center gap-3.5">
              <div className="flex items-center justify-center overflow-hidden rounded-2xl bg-white shadow-lg" style={{ width: 52, height: 52 }}>
                {selected?.logo_path
                  ? <img src={`/api/auth/logo/${selected.code}`} alt="" className="h-full w-full object-contain p-1" />
                  : <img src="/nextsis-icon.png?v=2" alt="NextSIS" className="h-full w-full object-contain p-1.5" />}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold tracking-tight">Welcome back</h2>
                <p className="truncate text-xs text-slate-400">
                  {selected ? `Sign in to ${selected.name}` : 'Select your school to continue'}
                </p>
              </div>
            </div>

            <form onSubmit={submit} className="space-y-4">
              {/* School selector */}
              <div>
                <label className={labelCls}>School <span className="text-red-400">*</span></label>
                <div ref={dropRef} className="relative">
                  <button
                    type="button"
                    onClick={() => { setDropOpen((o) => !o); setQuery(''); }}
                    className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-left text-sm transition hover:border-white/20 focus:border-blue-400/60 focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {selected ? (
                        <>
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: selected.primary_color }}>
                            {selected.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="truncate font-medium text-white">{selected.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500">{selected.code}</span>
                        </>
                      ) : <span className="text-slate-500">Choose your school…</span>}
                    </span>
                    <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${dropOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {dropOpen && (
                    <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
                      <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5">
                        <Search size={14} className="text-slate-500" />
                        <input
                          autoFocus
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Search name or code…"
                          className="w-full bg-transparent text-sm text-white placeholder:text-slate-600 outline-none"
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto py-1.5">
                        {filtered.length === 0 && (
                          <div className="px-4 py-6 text-center text-xs text-slate-500">No schools found</div>
                        )}
                        {filtered.map((s) => (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => { setSelected(s); setDropOpen(false); }}
                            className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-white/[0.06] ${selected?.code === s.code ? 'bg-blue-500/15' : ''}`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: s.primary_color }}>
                              {s.name.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-white">{s.name}</span>
                              <span className="block text-[10px] text-slate-500">{s.district || s.education_level} · {s.code}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Identifier */}
              <div>
                <label className={labelCls}>Username, email or student ID <span className="text-red-400">*</span></label>
                <input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. fatmata.20260001"
                  autoComplete="username"
                  required
                  className={inputCls}
                />
              </div>

              {/* Password */}
              <div>
                <label className={labelCls}>Password <span className="text-red-400">*</span></label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    autoComplete="current-password"
                    required
                    className={`${inputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-slate-300"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* Remember + forgot */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-white/10 accent-blue-500"
                  />
                  Remember my school
                </label>
                <Link to="/forgot-password" className="text-xs font-semibold text-blue-300 transition hover:text-blue-200 hover:underline">
                  Forgot password?
                </Link>
              </div>

              {error && (
                <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                loading={busy}
                className="w-full py-3 text-[15px] tracking-wide"
                style={{ backgroundColor: accent, boxShadow: `0 12px 32px -10px ${accent}80` }}
              >
                {busy ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </div>

          {/* Under-card links */}
          <div className="ns-enter-delay mt-6 space-y-2.5 text-center text-xs">
            <p className="flex items-center justify-center gap-1.5 text-slate-500">
              <ShieldCheck size={13} className="text-emerald-400/80" />
              School-scoped sessions · your data never leaves your school
            </p>
            <p className="text-slate-500">
              Platform administrator?{' '}
              <Link to="/platform-login" className="font-semibold text-slate-300 transition hover:text-white hover:underline">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
