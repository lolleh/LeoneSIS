import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Button, Card, Field, Input, Toast } from '../components/ui';
import { GraduationCap, KeyRound } from 'lucide-react';

/**
 * Password reset: request a code for the selected school, then set a new
 * password with it. In production the code arrives via SMS/email; in dev
 * it is shown in the response.
 */
export default function ForgotPasswordPage() {
  const [school, setSchool] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api<any>('POST', '/auth/forgot-password', { school, identifier });
      setDevCode(res.resetCode ?? null);
      setMsg(res.message ?? 'If the account exists, a reset code has been issued.');
      setStep(2);
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api<any>('POST', '/auth/reset-password', { school, identifier, code, newPassword });
      setMsg(res.message);
      setTimeout(() => nav('/'), 1500);
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600"><KeyRound size={22} /></div>
          <h1 className="text-xl font-bold">Reset your password</h1>
        </div>
        <Card className="p-6">
          {step === 1 ? (
            <form onSubmit={request} className="space-y-4">
              <Field label="School code" required>
                <Input value={school} onChange={(e) => setSchool(e.target.value.toUpperCase())} placeholder="e.g. ATL7F2C" required />
              </Field>
              <Field label="Username, email or student ID" required>
                <Input value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
              </Field>
              {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
              <Button className="w-full" loading={busy}>Send reset code</Button>
              <Link to="/" className="block text-center text-xs text-slate-500 hover:underline">← Back to sign in</Link>
            </form>
          ) : (
            <form onSubmit={reset} className="space-y-4">
              <div className="rounded-xl bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800">{msg}</div>
              {devCode && (
                <div className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  Development mode — your reset code: <span className="font-mono font-bold">{devCode}</span>
                </div>
              )}
              <Field label="Reset code" required>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required />
              </Field>
              <Field label="New password" required hint="At least 8 characters">
                <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
              </Field>
              {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
              <Button className="w-full" loading={busy}>Update password</Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
