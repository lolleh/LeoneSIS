import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Button, Card, Field, Input } from '../components/ui';
import { ArrowLeft, ArrowRight, LockKeyhole, ShieldCheck, Building2, Globe2 } from 'lucide-react';

export default function PlatformLoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api<any>('POST', '/platform/login', { username, password });
      const { setTokens } = await import('../api');
      setTokens(res.accessToken, null);
      sessionStorage.setItem('sis_platform', '1');
      nav('/platform');
      window.location.reload();
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-brand-50 lg:flex-row">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="ls-float absolute -right-52 -top-56 h-[38rem] w-[38rem] rounded-full bg-brand-200/70 blur-[130px]" />
        <div className="absolute -bottom-52 -left-40 h-[32rem] w-[32rem] rounded-full bg-success-100/70 blur-[130px]" />
      </div>

      <section className="relative z-10 hidden flex-1 flex-col justify-between bg-gradient-to-br from-brand-800 via-brand-700 to-[#003a9e] px-10 py-12 text-white lg:flex xl:px-16">
        <div className="ls-enter">
          <img src="/leonesis-logo.png?v=4" alt="LeoneSIS" className="w-64 brightness-0 invert" />
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-200">Every Student. Every School. One System.</p>
        </div>
        <div className="ls-enter-delay max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-brand-100">
            <ShieldCheck size={14} /> Restricted to LeoneSIS operators
          </div>
          <h1 className="mt-5 text-[42px] font-extrabold leading-[1.1] tracking-tight xl:text-[50px]">
            Platform Dashboard
          </h1>
          <p className="mt-4 text-base leading-relaxed text-brand-100/85">
            Welcome to LeoneSIS Platform. Manage schools, subscriptions and platform-wide activity from one control room.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            {[
              { icon: Building2, label: 'School network' },
              { icon: Globe2, label: 'Nationwide visibility' },
            ].map((f) => (
              <div key={f.label} className="rounded-2xl border border-white/15 bg-white/10 p-4">
                <f.icon size={19} className="text-brand-100" />
                <div className="mt-3 text-xs font-bold">{f.label}</div>
              </div>
            ))}
          </div>
        </div>
        <footer className="ls-enter-delay text-[11px] font-semibold text-brand-100/70">info@leonesis.org · Sierra Leone</footer>
      </section>

      <section className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 lg:max-w-[620px]">
        <div className="ls-enter w-full max-w-[420px]">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <img src="/leonesis-icon.png?v=4" alt="" className="h-12 w-12" />
            <div>
              <div className="text-lg font-extrabold text-brand-800">LeoneSIS</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-brand-500">Platform Administration</div>
            </div>
          </div>

          <Card className="relative overflow-hidden p-6 sm:p-8">
            <div className="absolute inset-x-0 top-0 h-1 rounded-t-[20px] bg-gradient-to-r from-brand-800 via-brand-600 to-success-500" />
            <div className="mb-7">
              <div className="mb-4 flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                <LockKeyhole size={22} />
              </div>
              <h2 className="text-[27px] font-extrabold leading-tight tracking-tight text-brand-800">Welcome Back!</h2>
              <p className="mt-1 text-sm text-brand-500">Sign in to your platform account</p>
            </div>
            <form onSubmit={submit} className="space-y-4">
              <Field label="Username" required><Input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" placeholder="Platform username" /></Field>
              <Field label="Password" required><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder="Your password" /></Field>
              {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">{error}</div>}
              <Button className="w-full py-3 text-[15px] font-extrabold" loading={busy}>Sign in <ArrowRight size={17} /></Button>
            </form>
            <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-[11px] font-semibold text-brand-600">
              <ShieldCheck size={14} /> Platform access is audited and restricted
            </div>
          </Card>
          <p className="mt-5 text-center text-xs font-semibold text-brand-500">
            <a href="/" className="inline-flex items-center gap-1.5 hover:text-brand-800 hover:underline"><ArrowLeft size={14} /> School login</a>
          </p>
        </div>
      </section>
    </div>
  );
}
