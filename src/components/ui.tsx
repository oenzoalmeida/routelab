import type { ReactNode } from 'react';
import { STAMP_LABELS } from '../lib/utils';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-surface/60 p-5 shadow-lg ${className}`}>
      {children}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  disabled,
  type = 'button',
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  const styles = {
    primary: 'bg-accent text-bg font-semibold hover:brightness-110',
    ghost: 'border border-accent/60 text-accent hover:bg-accent/10',
    danger: 'border border-red-400/60 text-red-300 hover:bg-red-400/10',
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm transition duration-150 active:scale-[0.97] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border border-white/40 bg-black/30 px-4 py-2.5 text-sm text-ink
        placeholder:text-ink/40 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${props.className ?? ''}`}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className="w-full rounded-xl border border-white/40 bg-black/30 px-4 py-2.5 text-sm text-ink
        placeholder:text-ink/40 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
    />
  );
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'accent' | 'muted' }) {
  const styles = {
    default: 'border-white/15 text-ink/80',
    accent: 'border-accent/50 text-accent bg-accent/10',
    muted: 'border-white/10 text-ink/50',
  }[tone];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs ${styles}`}>
      {children}
    </span>
  );
}

export function Alert({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'border-red-400/40 bg-red-400/10 text-red-200',
    success: 'border-accent/40 bg-accent/10 text-accent',
    info: 'border-white/15 bg-white/5 text-ink/80',
  }[kind];
  return <div className={`rounded-xl border px-4 py-3 text-sm break-words ${styles}`}>{children}</div>;
}

export function StampIcon({ type, active = true }: { type: string; active?: boolean }) {
  return (
    <div
      title={STAMP_LABELS[type] ?? type}
      className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 text-center
        ${active ? 'border-accent bg-accent/15 text-accent' : 'border-white/10 bg-black/20 text-ink/30 grayscale'}`}
    >
      <span className="text-2xl leading-none">
        {type === 'inscrito' ? '📋' : type === 'presenca' ? '✅' : type === 'ideador' ? '💡' : type === 'colaborador' ? '🤝' : '🚀'}
      </span>
      <span className="mt-1 text-[9px] font-semibold uppercase tracking-wide">
        {STAMP_LABELS[type] ?? type}
      </span>
    </div>
  );
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-ink/60" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      {label}
    </div>
  );
}
