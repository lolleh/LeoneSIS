import { useEffect, useState } from 'react';
import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, MouseEvent } from 'react';
import { X, Loader2 } from 'lucide-react';

export function Card({ children, className = '', soft = false, id }: { children: ReactNode; className?: string; soft?: boolean; id?: string }) {
  return (
    <div id={id} className={`${soft ? 'ls-card-soft' : 'ls-card'} ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
      <div>
        <h3 className="text-[15px] font-bold text-brand-800">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-brand-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, icon, accent = 'bg-brand-50 text-brand-700' }: { label: string; value: ReactNode; icon?: ReactNode; accent?: string }) {
  return (
    <Card className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
      {icon && <div className={`ls-icon-box ${accent}`}>{icon}</div>}
      <div className="min-w-0">
        <div className="ls-stat-value text-2xl sm:text-[28px]">{value}</div>
        <div className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-500">{label}</div>
      </div>
    </Card>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; loading?: boolean };

export function Button({ variant = 'primary', loading, className = '', children, disabled, ...rest }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';
  const styles = {
    primary: 'bg-brand-600 text-white shadow-md shadow-brand-600/20 hover:bg-brand-700',
    secondary: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
    danger: 'bg-red-600 text-white shadow-md shadow-red-600/20 hover:bg-red-700',
    ghost: 'text-brand-700 hover:bg-brand-50',
  }[variant];

  return (
    <button className={`${base} ${styles} ${className}`} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Field({ label, children, hint, required }: { label: string; children: ReactNode; hint?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.06em] text-brand-600">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-brand-400">{hint}</span>}
    </label>
  );
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`ls-input ${className}`} {...props} />;
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`ls-input ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`ls-input min-h-[90px] ${className}`} {...props} />;
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'red' | 'amber' | 'blue' }) {
  const tones = {
    slate: 'bg-brand-50 text-brand-700',
    green: 'bg-success-50 text-success-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700',
    blue: 'bg-brand-100 text-brand-800',
  }[tone];

  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tones}`}>{children}</span>;
}

export function EmptyState({ icon, title, subtitle }: { icon?: ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && <div className="ls-icon-box mb-1">{icon}</div>}
      <div className="text-sm font-bold text-brand-800">{title}</div>
      {subtitle && <div className="max-w-sm text-xs text-brand-500">{subtitle}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-14 text-sm font-medium text-brand-500">
      <Loader2 size={18} className="animate-spin" /> {label}
    </div>
  );
}

export function ConfirmDialog({ open, title, message, onCancel, onConfirm, loading }: {
  open: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  loading?: boolean;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/45 p-4 backdrop-blur-sm" onClick={onCancel}>
      <Card className="w-full max-w-sm p-5">
        <div onClick={(e: MouseEvent) => e.stopPropagation()}>
          <h3 className="text-base font-bold text-brand-800">{title}</h3>
          <p className="mt-1.5 text-sm text-brand-600">{message}</p>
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
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed bottom-5 right-5 z-50">
      <div className={`rounded-xl px-4 py-3 text-sm font-bold text-white shadow-xl ${tone === 'green' ? 'bg-success-600' : 'bg-red-600'}`}>
        {message}
      </div>
    </div>
  );
}

export function useForm<T extends Record<string, any>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const set = (k: keyof T, v: any) => setValues((s) => ({ ...s, [k]: v }));
  const reset = () => setValues(initial);
  return { values, set, setValues, reset };
}

export function Modal({ title, children, onClose, wide }: { title: string; children: any; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-900/45 p-4 backdrop-blur-sm" onClick={onClose}>
      <Card className={`my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div onClick={(e: any) => e.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
            <h3 className="text-base font-bold text-brand-800">{title}</h3>
            <button onClick={onClose} className="rounded-lg p-1.5 text-brand-400 hover:bg-brand-50 hover:text-brand-700" aria-label="Close dialog">
              <X size={16} />
            </button>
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
          <tr className="border-b border-brand-100 bg-brand-50/60 text-[11px] font-bold uppercase tracking-[0.08em] text-brand-700">
            {head.map((h) => <th key={h} className="px-5 py-3 font-bold">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-100">{children}</tbody>
      </table>
      {empty && <EmptyState title="Nothing here yet" />}
    </div>
  );
}
