import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Card, EmptyState, Loading, Select, Table } from '../components/ui';
import { Wallet } from 'lucide-react';
import { fmt } from './FeesPage';

/** Parent / student view of fee invoices. */
export default function MyFeesPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const [terms, setTerms] = useState<any[]>([]);
  const [termId, setTermId] = useState('');
  const [invoices, setInvoices] = useState<any[] | null>(null);

  useEffect(() => {
    api<{ terms: any[] }>('GET', '/academics/terms').then((d) => setTerms(d.terms));
  }, []);
  useEffect(() => {
    const params = termId ? `?termId=${termId}` : '';
    api<{ invoices: any[] }>('GET', `/fees/my${params}`).then((d) => setInvoices(d.invoices)).catch(() => setInvoices([]));
  }, [termId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{role === 'student' ? 'My fees' : "Children's fees"}</h1>
          <p className="text-sm text-slate-500">School fee invoices and payment status.</p>
        </div>
        {terms.length > 0 && (
          <div className="w-56">
            <Select value={termId} onChange={(e) => setTermId(e.target.value)}>
              <option value="">All terms</option>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
            </Select>
          </div>
        )}
      </div>

      {!invoices ? <Loading /> : invoices.length === 0 ? (
        <Card><EmptyState icon={<Wallet size={22} />} title="No invoices" subtitle="Invoices appear here once the school bills a term." /></Card>
      ) : (
        <Card>
          <Table head={['Student', 'Term', 'Due', 'Paid', 'Balance', 'Status']}>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td className="px-5 py-3">
                  <div className="font-semibold text-slate-800">{i.first_name} {i.last_name}</div>
                  <div className="font-mono text-[10px] text-slate-400">{i.admission_no} · {i.class_name ?? ''}</div>
                </td>
                <td className="px-5 py-3 text-xs text-slate-600">{i.term_name ?? '—'}</td>
                <td className="px-5 py-3 font-semibold">{fmt(i.amount_due)}</td>
                <td className="px-5 py-3 text-emerald-700">{fmt(i.amount_paid)}</td>
                <td className="px-5 py-3 font-semibold text-red-600">{fmt(Math.max(0, i.amount_due - i.amount_paid))}</td>
                <td className="px-5 py-3"><Badge tone={i.status === 'paid' ? 'green' : i.status === 'partial' ? 'amber' : 'red'}>{i.status}</Badge></td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </div>
  );
}
