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
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          {/* Light plaque so the navy/green wordmark stays legible on the dark canvas */}
          <div className="relative mx-auto mb-5 inline-block">
            <div className="ns-soft-pulse pointer-events-none absolute -inset-6 -z-10 rounded-full bg-mint-400/20 blur-2xl" aria-hidden />
            <div className="rounded-[22px] bg-white/95 p-4 shadow-[0_20px_55px_-22px_rgba(45,224,167,0.45)] ring-1 ring-white/60 sm:p-5">
              <img
                src="/leonesis-logo.png?v=3"
                alt="LeoneSIS"
                className="w-52 sm:w-64"
              />
            </div>
          </div>
          <h1 className="text-xl font-bold">Platform Administration</h1>
          <p className="mt-1 text-xs text-slate-400">Restricted to LeoneSIS operators</p>
        </div>
        <Card className="p-6">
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
