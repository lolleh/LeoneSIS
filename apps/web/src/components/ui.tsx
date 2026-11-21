/** Reusable UI primitives forming the design system. */
import { useEffect, useState } from 'react';
import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, FormEvent } from 'react';
import { X } from 'lucide-react';
import { Loader2 } from 'lucide-react';

export function Card({ children, className = '', soft = false }: { children: ReactNode; className?: string; soft?: boolean }) {
  return (
    <div className={`rounded-2xl ${soft ? 'bg-mint-50/80 shadow-sm ring-1 ring-mint-200/70' : 'bg-white shadow-sm ring-1 ring-slate-200/70'} ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-800">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, icon, accent = 'bg-blue-50 text-blue-700' }: { label: string; value: ReactNode; icon?: ReactNode; accent?: string }) {
  return (
    <Card className="flex flex-col items-start gap-2.5 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
      {icon && <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent}`}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-2xl font-bold tracking-tight text-slate-900">{value}</div>
        <div className="truncate text-xs font-medium text-slate-500">{label}</div>
      </div>
    </Card>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; loading?: boolean };
export function Button({ variant = 'primary', loading, className = '', children, disabled, ...rest }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-60 disabled:cursor-not-allowed';
  const styles = {
    primary: 'bg-mint-700 text-white hover:bg-mint-600 focus-visible:ring-mint-600 shadow-sm',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:ring-slate-400',
    danger: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500 shadow-sm',
    ghost: 'text-slate-600 hover:bg-slate-100',
  }[variant];
  return (
    <button className={`${base} ${styles} ${className}`} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

const fieldCls = 'w-full rounded-xl border border-[#c8bfae] bg-[#faf7f0] px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 transition focus:border-mint-600 focus:outline-none focus:ring-2 focus:ring-mint-600/20 disabled:bg-slate-50';

export function Field({ label, children, hint, required }: { label: string; children: ReactNode; hint?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={fieldCls} {...props} />;
}
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={fieldCls} {...props} />;
}
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${fieldCls} min-h-[90px]`} {...props} />;
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'red' | 'amber' | 'blue' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700',
    blue: 'bg-mint-50 text-mint-700',
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tones}`}>{children}</span>;
}

export function EmptyState({ icon, title, subtitle }: { icon?: ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">{icon}</div>}
      <div className="text-sm font-semibold text-slate-700">{title}</div>
      {subtitle && <div className="max-w-sm text-xs text-slate-500">{subtitle}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
      <Loader2 size={18} className="animate-spin" /> {label}
    </div>
  );
}

/** Simple confirmation dialog */
export function ConfirmDialog({ open, title, message, onCancel, onConfirm, loading }: {
  open: boolean; title: string; message: string; onCancel: () => void; onConfirm: () => void; loading?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onCancel}>
      <Card className="w-full max-w-sm p-5" >
        <div onClick={(e: FormEvent) => e.stopPropagation()}>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="mt-1.5 text-sm text-slate-600">{message}</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={onCancel}>Cancel</Button>
            <Button variant="danger" onClick={onConfirm} loading={loading}>Confirm</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function Toast({ message, tone = 'green', onClose }: { message: string; tone?: 'green' | 'red'; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className="fixed bottom-5 right-5 z-50">
      <div className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${tone === 'green' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
        {message}
      </div>
    </div>
  );
}

/** Controlled form wrapper: collects values by input name. */
export function useForm<T extends Record<string, any>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const set = (k: keyof T, v: any) => setValues((s) => ({ ...s, [k]: v }));
  const reset = () => setValues(initial);
  return { values, set, setValues, reset };
}

/** Slide-over style modal */
export function Modal({ title, children, onClose, wide }: { title: string; children: any; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <Card className={`my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div onClick={(e: any) => e.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={16} /></button>
          </div>
          <div className="p-5">{children}</div>
        </div>
      </Card>
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
            {head.map((h) => <th key={h} className="px-5 py-2.5 font-semibold">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty && <EmptyState title="Nothing here yet" />}
    </div>
  );
}
