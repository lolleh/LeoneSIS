import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Button, Card, Field, Input } from '../components/ui';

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
      // Platform admin session: store access token; session carries __platform__ school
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
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-4"
      style={{ background: 'linear-gradient(135deg, #f4faf7 0%, #f4faf7 78%, #F5F5DC 100%)' }}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="aurora-a absolute -left-40 -top-52 h-[38rem] w-[38rem] rounded-full bg-mint-300/45 blur-[130px]" />
        <div className="aurora-b absolute -right-40 top-1/4 h-[30rem] w-[30rem] rounded-full bg-mango-300/35 blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(244,250,247,0.7)_85%)]" />
      </div>
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 text-center">
          <img
            src="/leonesis-logo.png?v=3"
            alt="LeoneSIS"
            className="ns-logo-reveal mx-auto mb-5 w-56 drop-shadow-[0_16px_28px_rgba(15,23,42,0.10)] sm:w-64"
          />
          <h1 className="text-xl font-bold text-slate-900">Platform Administration</h1>
          <p className="mt-1 text-xs text-slate-500">Restricted to LeoneSIS operators</p>
        </div>
        <Card className="bg-white/85 p-6 backdrop-blur sm:p-7">
          <form onSubmit={submit} className="space-y-4">
            <Field label="Username" required>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} required />
            </Field>
            <Field label="Password" required>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
            <Button className="w-full bg-slate-800 hover:bg-slate-900" loading={busy}>Sign in</Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-[11px] text-slate-500"><a href="/" className="hover:underline">← School login</a></p>
      </div>
    </div>
  );
}
