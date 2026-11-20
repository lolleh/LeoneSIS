import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { Button } from '../components/ui';
import { ChevronDown, Eye, EyeOff, Search, ShieldCheck, Globe } from 'lucide-react';

interface SchoolOption { code: string; name: string; logo_path: string | null; primary_color: string; education_level: string; district: string }

/**
 * LeoneSIS sign-in — "soft aurora" theme.
 * A light mint canvas lets the dark navy-and-green LeoneSIS wordmark display
 * clearly without a backing panel. Palette: Mint 60% · Mango 30% · Beige 10%
 * (#F5F5DC). Slow-drifting pastel glows, a frosted white form card and
 * school-branded accents complete the look.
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

  // Mint is the default CTA (no school chosen yet); a selected school keeps
  // its own brand colour. Mint is light, so it takes dark text for contrast.
  const accent = selected?.primary_color ?? '#2de0a7';
  const accentText = selected ? '#ffffff' : '#052e22';
  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition outline-none focus:border-mint-500 focus:bg-white focus:ring-4 focus:ring-mint-500/10';
  const labelCls = 'mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 sm:text-[11px] sm:tracking-[0.14em]';

  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden text-slate-900 lg:flex-row"
      style={{ background: 'linear-gradient(135deg, #f4faf7 0%, #f4faf7 78%, #F5F5DC 100%)' }}
    >
      {/* ── Pastel aurora: Mint 60 · Mango 30 · Beige 10 ───────────────── */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="aurora-a absolute -left-48 -top-56 h-[44rem] w-[44rem] rounded-full bg-mint-300/50 blur-[130px]" />
        <div className="aurora-b absolute -right-40 top-1/4 h-[34rem] w-[34rem] rounded-full bg-mango-300/40 blur-[120px]" />
        <div
          className="aurora-c absolute -bottom-40 right-1/4 h-[22rem] w-[22rem] rounded-full blur-[120px]"
          style={{ backgroundColor: '#F5F5DC', opacity: 0.9 }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(244,250,247,0.72)_85%)]" />
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{ backgroundImage: 'linear-gradient(rgba(15,23,42,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.5) 1px, transparent 1px)', backgroundSize: '56px 56px' }}
        />
      </div>

      {/* ── Brand side ─────────────────────────────────────────────────── */}
      <div className="relative z-10 hidden flex-1 flex-col justify-between p-8 lg:flex lg:p-12 xl:p-14">
        <header className="ns-logo-reveal hidden lg:block">
          <div className="relative inline-block">
            {/* A whisper of mint behind the artwork adds depth without a panel */}
            <div className="ns-soft-pulse pointer-events-none absolute -inset-10 -z-10 rounded-full bg-mint-300/25 blur-3xl" aria-hidden />
            <img
              src="/leonesis-logo.png?v=3"
              alt="LeoneSIS — Every Student. Every School. One System."
              className="ns-logo-float w-72 drop-shadow-[0_16px_28px_rgba(15,23,42,0.10)] xl:w-80"
            />
          </div>
        </header>

        <div className="hidden max-w-2xl lg:block ns-enter-late">
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 xl:text-5xl">
            One platform.
            <br />
            Every school.
            <span className="mt-2 block bg-gradient-to-r from-mint-700 from-0% via-mint-600 via-40% to-mango-700 to-68% bg-clip-text text-2xl leading-snug text-transparent xl:text-3xl">
              Smarter education management
            </span>
          </h1>
        </div>

        <footer className="hidden items-center gap-2 text-[11px] text-slate-500 lg:flex">
          <Globe size={12} /> Africa/Freetown (UTC+0) · SLE · English
          <span className="mx-2 text-slate-300">|</span>
          © {new Date().getFullYear()} LeoneSIS
        </footer>
      </div>

      {/* ── Sign-in side ───────────────────────────────────────────────── */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 lg:py-14">
        <div className="w-full max-w-[26rem]">
          {/* Compact brand for mobile */}
          <div className="ns-enter mb-6 flex items-center gap-3 lg:hidden">
            <img src="/leonesis-icon.png?v=3" alt="" className="h-11 w-11 drop-shadow-sm" />
            <div>
              <div className="text-lg font-extrabold tracking-tight text-slate-900">LeoneSIS</div>
              <div className="text-[10px] text-mint-700">Every Student. Every School. One System.</div>
            </div>
          </div>

          <div className="ns-enter relative overflow-hidden rounded-[24px] border border-white bg-white/85 p-5 shadow-[0_28px_70px_-28px_rgba(15,23,42,0.22)] backdrop-blur-xl sm:rounded-[28px] sm:p-7">
            {/* Mint 60 · Mango 30 · Beige 10 accent hairline */}
            <div
              className="ns-accent-bar absolute inset-x-0 top-0 h-[3px]"
              style={{ background: 'linear-gradient(90deg, #0ea47a 0%, #2de0a7 40%, #2de0a7 60%, #ffb443 80%, #ffb443 90%, #F5F5DC 96%, #0ea47a 100%)' }}
              aria-hidden
            />
            {/* Card header */}
            <div className="mb-6 flex items-center gap-3.5">
              {/* Always the LeoneSIS emblem here — the school crest stays in the selector */}
              <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-mint-50 ring-1 ring-mint-100">
                <img src="/leonesis-icon.png?v=3" alt="LeoneSIS" className="h-full w-full object-contain p-1.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">Welcome back</h2>
                <p className="truncate text-xs text-slate-500">
                  {selected ? `Sign in to ${selected.name}` : 'Select your school to continue'}
                </p>
              </div>
            </div>

            <form onSubmit={submit} className="space-y-4">
              {/* School selector */}
              <div>
                <label className={labelCls}>School <span className="text-red-500">*</span></label>
                <div ref={dropRef} className="relative">
                  <button
                    type="button"
                    onClick={() => { setDropOpen((o) => !o); setQuery(''); }}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-left text-sm text-slate-900 transition hover:border-mint-300 focus:border-mint-500 focus:outline-none focus:ring-4 focus:ring-mint-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {selected ? (
                        <>
                          {selected.logo_path ? (
                            <img src={`/api/auth/logo/${selected.code}`} alt="" className="h-6 w-6 shrink-0 rounded object-contain" />
                          ) : (
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: selected.primary_color }}>
                              {selected.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span className="truncate font-medium text-slate-900">{selected.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">{selected.code}</span>
                        </>
                      ) : <span className="text-slate-400">Choose your school…</span>}
                    </span>
                    <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${dropOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {dropOpen && (
                    <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5">
                        <Search size={14} className="text-slate-400" />
                        <input
                          autoFocus
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Search name or code…"
                          className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto py-1.5">
                        {filtered.length === 0 && (
                          <div className="px-4 py-6 text-center text-xs text-slate-400">No schools found</div>
                        )}
                        {filtered.map((s) => (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => { setSelected(s); setDropOpen(false); }}
                            className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-slate-50 ${selected?.code === s.code ? 'bg-mint-50' : ''}`}
                          >
                            {s.logo_path ? (
                              <img src={`/api/auth/logo/${s.code}`} alt="" className="h-7 w-7 shrink-0 rounded object-contain" />
                            ) : (
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: s.primary_color }}>
                                {s.name.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-slate-900">{s.name}</span>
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
                <label className={labelCls}>Username, email or student ID <span className="text-red-500">*</span></label>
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
                <label className={labelCls}>Password <span className="text-red-500">*</span></label>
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
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* Remember + forgot */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-mint-600"
                  />
                  Remember my school
                </label>
                <Link to="/forgot-password" className="text-xs font-semibold text-mint-700 transition hover:text-mint-800 hover:underline">
                  Forgot password?
                </Link>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                loading={busy}
                className="w-full py-3 text-[15px] font-bold tracking-wide"
                style={{ backgroundColor: accent, color: accentText, boxShadow: `0 12px 28px -12px ${accent}80` }}
              >
                {busy ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </div>

          {/* Under-card links */}
          <div className="ns-enter-delay mt-6 space-y-2.5 text-center text-xs">
            <p className="flex items-center justify-center gap-1.5 text-slate-500">
              <ShieldCheck size={13} className="text-mint-600" />
              School-scoped sessions · your data never leaves your school
            </p>
            <p className="text-slate-500">
              Platform administrator?{' '}
              <Link to="/platform-login" className="font-semibold text-slate-700 transition hover:text-slate-900 hover:underline">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
