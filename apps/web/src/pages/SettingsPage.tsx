import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Button, Card, CardHeader, Field, Input, Loading, Select, Toast } from '../components/ui';
import { Save, Palette, MapPin } from 'lucide-react';

const REGIONS = [['western_area', 'Western Area'], ['northern', 'Northern Province'], ['southern', 'Southern Province'], ['eastern', 'Eastern Province']];
const DISTRICTS: Record<string, string[]> = {
  western_area: ['Western Area Urban', 'Western Area Rural'],
  northern: ['Bombali', 'Kambia', 'Koinadugu', 'Port Loko', 'Tonkolili', 'Falaba', 'Karene'],
  southern: ['Bo', 'Bonthe', 'Moyamba', 'Pujehun'],
  eastern: ['Kailahun', 'Kenema', 'Kono'],
};

export default function SettingsPage() {
  const { refreshSession } = useAuth();
  const [settings, setSettings] = useState<Record<string, any> | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);
  const set = (k: string, v: any) => setSettings((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ settings: Record<string, any> }>('GET', '/school/settings').then((d) => setSettings(d.settings));
  }, []);

  const save = async () => {
    if (!settings) return;
    setBusy(true);
    try {
      await api('PUT', '/school/settings', {
        school_name: settings.school_name,
        primary_color: settings.primary_color,
        secondary_color: settings.secondary_color,
        currency: settings.currency,
        timezone: settings.timezone,
        enable_ranking: settings.enable_ranking,
        attendance_alerts: settings.attendance_alerts,
        contact_phone: settings.contact_phone,
        contact_email: settings.contact_email,
      });
      setToast({ msg: 'School settings saved', tone: 'green' });
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } finally { setBusy(false); }
  };

  if (!settings) return <Loading />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">School Settings</h1>
        <p className="text-sm text-slate-500">Branding, regional defaults and feature toggles.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Identity & branding" action={<Palette size={16} className="text-slate-400" />} />
          <div className="space-y-4 px-5 pb-5">
            <Field label="School display name"><Input value={settings.school_name ?? ''} onChange={(e) => set('school_name', e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Primary colour">
                <div className="flex gap-2">
                  <input type="color" value={settings.primary_color ?? '#1d4ed8'} onChange={(e) => set('primary_color', e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300" />
                  <Input value={settings.primary_color ?? ''} onChange={(e) => set('primary_color', e.target.value)} />
                </div>
              </Field>
              <Field label="Secondary colour">
                <div className="flex gap-2">
                  <input type="color" value={settings.secondary_color ?? '#0ea5e9'} onChange={(e) => set('secondary_color', e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300" />
                  <Input value={settings.secondary_color ?? ''} onChange={(e) => set('secondary_color', e.target.value)} />
                </div>
              </Field>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3">
              <div className="h-10 w-10 rounded-xl" style={{ backgroundColor: settings.primary_color }} />
              <div className="h-10 w-10 rounded-xl" style={{ backgroundColor: settings.secondary_color }} />
              <div className="rounded-xl px-3 py-2 text-xs font-bold text-white" style={{ backgroundColor: settings.primary_color }}>Preview button</div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Contact phone"><Input value={settings.contact_phone ?? ''} onChange={(e) => set('contact_phone', e.target.value)} placeholder="+232 ..." /></Field>
              <Field label="Contact email"><Input value={settings.contact_email ?? ''} onChange={(e) => set('contact_email', e.target.value)} /></Field>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Local configuration" action={<MapPin size={16} className="text-slate-400" />} subtitle="Sierra Leone defaults" />
          <div className="space-y-4 px-5 pb-5">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Currency"><Input value={settings.currency ?? 'SLE'} onChange={(e) => set('currency', e.target.value)} /></Field>
              <Field label="Timezone"><Input value={settings.timezone ?? 'Africa/Freetown'} onChange={(e) => set('timezone', e.target.value)} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Ranking on report cards">
                <Select value={String(settings.enable_ranking ?? true)} onChange={(e) => set('enable_ranking', e.target.value === 'true')}>
                  <option value="true">Enabled</option>
                  <option value="false">Disabled</option>
                </Select>
              </Field>
              <Field label="Absence alerts to parents">
                <Select value={String(settings.attendance_alerts ?? true)} onChange={(e) => set('attendance_alerts', e.target.value === 'true')}>
                  <option value="true">Enabled</option>
                  <option value="false">Disabled</option>
                </Select>
              </Field>
            </div>
            <div className="rounded-xl bg-blue-50 px-4 py-3 text-[11px] leading-relaxed text-blue-800">
              Defaults: country <b>Sierra Leone</b> · language <b>English</b> · phone format <b>+232</b>.
              Class naming (Class 1–6, JSS 1–3, SSS 1–3) is configured under Academics → Classes.
            </div>
          </div>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button onClick={save} loading={busy}><Save size={15} /> Save settings</Button>
      </div>
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}
