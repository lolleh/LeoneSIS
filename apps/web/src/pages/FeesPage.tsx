import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, CardHeader, Field, Input, Loading, Modal, Select, StatCard, Table, Toast } from '../components/ui';
import { Plus, Trash2, Wallet, Receipt, AlertTriangle, CheckCircle2, Banknote } from 'lucide-react';

/** Admin fees module: structures → invoice generation → payment recording. */
export default function FeesPage() {
  const [tab, setTab] = useState<'invoices' | 'structures'>('invoices');
  const [terms, setTerms] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [termId, setTermId] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  useEffect(() => {
    api<{ terms: any[] }>('GET', '/academics/terms').then((d) => {
      setTerms(d.terms);
      const cur = d.terms.find((t) => t.is_current) ?? d.terms[0];
      if (cur) setTermId(cur.id);
    });
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => setClasses(d.classes));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Fees</h1>
        <p className="text-sm text-slate-500">Fee structures, invoicing and payment collection (SLE).</p>
      </div>
      <div className="flex w-fit gap-1 rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200">
        {(['invoices', 'structures'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === t ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {t === 'invoices' ? 'Invoices & payments' : 'Fee structures'}
          </button>
        ))}
      </div>

      {tab === 'invoices'
        ? <InvoicesTab terms={terms} classes={classes} termId={termId} setTermId={setTermId} setToast={setToast} />
        : <StructuresTab terms={terms} classes={classes} setToast={setToast} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function InvoicesTab({ terms, classes, termId, setTermId, setToast }: { terms: any[]; classes: any[]; termId: string; setTermId: (v: string) => void; setToast: (t: any) => void }) {
  const [invoices, setInvoices] = useState<any[] | null>(null);
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
  const [payFor, setPayFor] = useState<any | null>(null);

  const load = async () => {
    const params = new URLSearchParams();
    if (termId) params.set('termId', termId);
    if (classId) params.set('classId', classId);
    if (status) params.set('status', status);
    const [i, s] = await Promise.all([
      api<{ invoices: any[] }>('GET', `/fees/invoices?${params}`),
      api<{ summary: any }>('GET', `/fees/summary?termId=${termId}`),
    ]);
    setInvoices(i.invoices);
    setSummary(s.summary);
  };
  useEffect(() => { if (termId) load(); }, [termId, classId, status]);

  const generate = async () => {
    setGenerating(true);
    try {
      const r = await api<{ created: number }>('POST', '/fees/invoices/generate', { termId, classId: classId || null });
      setToast({ msg: r.created ? `${r.created} invoice(s) created for the term.` : 'All eligible students are already invoiced.', tone: 'green' });
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } finally { setGenerating(false); }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Billed this term" value={fmt(summary?.billed)} icon={<Receipt size={20} />} />
        <StatCard label="Collected" value={fmt(summary?.collected)} icon={<Wallet size={20} />} accent="bg-emerald-50 text-emerald-700" />
        <StatCard label="Outstanding" value={fmt(summary?.outstanding)} icon={<AlertTriangle size={20} />} accent="bg-red-50 text-red-700" />
        <StatCard label="Fully paid" value={`${summary?.paid_count ?? 0}/${summary?.invoice_count ?? 0}`} icon={<CheckCircle2 size={20} />} accent="bg-violet-50 text-violet-700" />
      </div>

      <Card>
        <CardHeader
          title="Invoices"
          subtitle="Generate invoices from fee structures, then record payments as they come in"
          action={<Button onClick={generate} loading={generating}><Plus size={14} /> Generate term invoices</Button>}
        />
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <Select value={termId} onChange={(e) => setTermId(e.target.value)} className="max-w-[220px]">
            {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
          </Select>
          <Select value={classId} onChange={(e) => setClassId(e.target.value)} className="max-w-[180px]">
            <option value="">All classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-[160px]">
            <option value="">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </Select>
        </div>
        {!invoices ? <Loading /> : (
          <Table head={['Student', 'Class', 'Term', 'Due', 'Paid', 'Status', '']} empty={invoices.length === 0}>
            {invoices.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3">
                  <div className="font-semibold text-slate-800">{i.first_name} {i.last_name}</div>
                  <div className="font-mono text-[10px] text-slate-400">{i.admission_no}</div>
                </td>
                <td className="px-5 py-3 text-xs text-slate-600">{i.class_name ?? '—'}</td>
                <td className="px-5 py-3 text-xs text-slate-600">{i.term_name ?? '—'}</td>
                <td className="px-5 py-3 font-semibold text-slate-800">{fmt(i.amount_due)}</td>
                <td className="px-5 py-3 text-emerald-700">{fmt(i.amount_paid)}</td>
                <td className="px-5 py-3"><Badge tone={i.status === 'paid' ? 'green' : i.status === 'partial' ? 'amber' : 'red'}>{i.status}</Badge></td>
                <td className="px-5 py-3 text-right">
                  {i.status !== 'paid' && (
                    <button className="text-xs font-semibold text-blue-700 hover:underline" onClick={() => setPayFor(i)}>
                      <Banknote size={12} className="mr-1 inline" />Record payment
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {payFor && <PaymentModal invoice={payFor} onClose={() => setPayFor(null)} onDone={(msg) => { setPayFor(null); setToast({ msg, tone: 'green' }); load(); }} />}
    </div>
  );
}

function PaymentModal({ invoice, onClose, onDone }: { invoice: any; onClose: () => void; onDone: (msg: string) => void }) {
  const [f, setF] = useState({ amount: (invoice.amount_due - invoice.amount_paid).toString(), method: 'cash', reference: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('POST', `/fees/invoices/${invoice.id}/payments`, { amount: Number(f.amount), method: f.method, reference: f.reference || undefined });
      onDone(`Payment recorded for ${invoice.first_name} ${invoice.last_name}.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Record payment — ${invoice.first_name} ${invoice.last_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
          Due <b>{fmt(invoice.amount_due)}</b> · paid <b>{fmt(invoice.amount_paid)}</b> · remaining{' '}
          <b>{fmt(invoice.amount_due - invoice.amount_paid)}</b>
        </div>
        <Field label={`Amount (SLE)`} required><Input type="number" min={0.01} step="0.01" value={f.amount} onChange={(e) => set('amount', e.target.value)} required /></Field>
        <Field label="Method">
          <Select value={f.method} onChange={(e) => set('method', e.target.value)}>
            <option value="cash">Cash</option>
            <option value="orange_money">Orange Money</option>
            <option value="africell_money">Afrimoney</option>
            <option value="bank">Bank transfer</option>
            <option value="cheque">Cheque</option>
          </Select>
        </Field>
        <Field label="Reference"><Input value={f.reference} onChange={(e) => set('reference', e.target.value)} placeholder="Receipt № / transaction id" /></Field>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Record payment</Button>
        </div>
      </form>
    </Modal>
  );
}

function StructuresTab({ terms, classes, setToast }: { terms: any[]; classes: any[]; setToast: (t: any) => void }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [f, setF] = useState({ name: 'Tuition', amount: '', termId: '', classId: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  const load = async () => { const d = await api<{ feeStructures: any[] }>('GET', '/fees/fee-structures'); setRows(d.feeStructures); };
  useEffect(() => { load(); }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await api('POST', '/fees/fee-structures', {
        name: f.name, amount: Number(f.amount),
        termId: f.termId || null, classId: f.classId || null,
      });
      setF((s) => ({ ...s, amount: '' }));
      setToast({ msg: 'Fee item added', tone: 'green' });
      load();
    } catch (e: any) { setToast({ msg: e.message, tone: 'red' }); } finally { setBusy(false); }
  };
  const remove = async (id: string) => { await api('DELETE', `/fees/fee-structures/${id}`); load(); };

  if (!rows) return <Loading />;
  return (
    <Card>
      <CardHeader title="Fee structures" subtitle="School-wide items apply to every class; class items apply to one class. Leave term empty to bill every term." />
      <Table head={['Item', 'Amount', 'Term', 'Class', '']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-5 py-3 font-semibold text-slate-800">{r.name}</td>
            <td className="px-5 py-3 font-semibold">{fmt(r.amount)}</td>
            <td className="px-5 py-3 text-xs text-slate-600">{r.term_name ?? 'Every term'}</td>
            <td className="px-5 py-3 text-xs text-slate-600">{r.class_name ?? 'Whole school'}</td>
            <td className="px-5 py-3 text-right"><button onClick={() => remove(r.id)} className="text-red-500 hover:underline"><Trash2 size={14} /></button></td>
          </tr>
        ))}
      </Table>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4">
        <div className="w-40"><Field label="Item name"><Input value={f.name} onChange={(e) => set('name', e.target.value)} required /></Field></div>
        <div className="w-32"><Field label="Amount (SLE)"><Input type="number" min={0.01} step="0.01" value={f.amount} onChange={(e) => set('amount', e.target.value)} required /></Field></div>
        <div className="w-48">
          <Field label="Term">
            <Select value={f.termId} onChange={(e) => set('termId', e.target.value)}>
              <option value="">Every term</option>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.year_name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="w-40">
          <Field label="Class">
            <Select value={f.classId} onChange={(e) => set('classId', e.target.value)}>
              <option value="">Whole school</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
        <Button type="submit" loading={busy}><Plus size={14} /> Add fee item</Button>
      </form>
    </Card>
  );
}

export function fmt(n: any): string {
  const v = Number(n ?? 0);
  return `Le ${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
