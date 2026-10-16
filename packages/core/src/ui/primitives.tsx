'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AWAITING, CLASSIFICATION_LABEL, type Classification } from '../config/business';
import { fmtMoney } from '../engine/money';
import type { ExceptionStatus, Minor, ProposalStatus, Severity, TxStatus } from '../engine/types';

export function cx(...c: Array<string | number | false | null | undefined>): string {
  return c.filter(Boolean).join(' ');
}

export function Badge({ children, tone = 'slate', className, title }: { children: ReactNode; tone?: Tone; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  );
}

export type Tone = 'slate' | 'green' | 'amber' | 'red' | 'blue' | 'indigo' | 'violet' | 'teal' | 'orange';

const TONES: Record<Tone, string> = {
  slate: 'bg-slate-50 text-slate-700 ring-slate-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-300',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
};

const STATUS_TONE: Record<TxStatus, Tone> = {
  initiated: 'slate',
  pending: 'amber',
  authorized: 'amber',
  completed: 'green',
  settled: 'teal',
  failed: 'red',
  declined: 'red',
  cancelled: 'slate',
  unknown: 'orange',
  reversed: 'violet',
  returned: 'violet',
  on_hold: 'amber',
  needs_investigation: 'orange',
  refund_processing: 'blue',
  clawed_back: 'violet',
  in_suspense: 'orange',
};

export const STATUS_LABEL: Record<TxStatus, string> = {
  initiated: 'Initiated',
  pending: 'Pending',
  authorized: 'Authorized (hold)',
  completed: 'Completed',
  settled: 'Settled',
  failed: 'Failed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  unknown: 'Unknown status',
  reversed: 'Reversed',
  returned: 'Returned',
  on_hold: 'On hold',
  needs_investigation: 'Needs investigation',
  refund_processing: 'Refund processing',
  clawed_back: 'Clawed back',
  in_suspense: 'In suspense',
};

export function StatusBadge({ status, label }: { status: TxStatus; label?: string }) {
  return <Badge tone={STATUS_TONE[status]}>{label ?? STATUS_LABEL[status]}</Badge>;
}

const CLASS_TONE: Record<Classification, Tone> = {
  confirmed: 'green',
  existing_api_pending: 'blue',
  proposed_vendor: 'indigo',
  internal_service: 'slate',
  awaiting_client: 'amber',
  illustrative: 'violet',
};

export function ClassBadge({ c }: { c: Classification }) {
  return <Badge tone={CLASS_TONE[c]}>{CLASSIFICATION_LABEL[c]}</Badge>;
}

export function AwaitingTag({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <Badge tone="amber" className={cx('font-semibold', className)} title={AWAITING}>
      <span aria-hidden>⚑</span> {compact ? 'Awaiting client confirmation' : AWAITING}
    </Badge>
  );
}

export function SimTag({ children = 'Simulated', className }: { children?: ReactNode; className?: string }) {
  return (
    <Badge tone="violet" className={className}>
      {children}
    </Badge>
  );
}

const SEV_TONE: Record<Severity, Tone> = { low: 'slate', medium: 'amber', high: 'orange', critical: 'red' };
export function SeverityBadge({ s }: { s: Severity }) {
  return <Badge tone={SEV_TONE[s]}>{s[0].toUpperCase() + s.slice(1)}</Badge>;
}

const EXC_TONE: Record<ExceptionStatus, Tone> = { open: 'red', investigating: 'amber', escalated: 'orange', pending_approval: 'blue', resolved: 'green' };
const EXC_LABEL: Record<ExceptionStatus, string> = { open: 'Open', investigating: 'Investigating', escalated: 'Escalated', pending_approval: 'Pending approval', resolved: 'Resolved' };
export function ExceptionStatusBadge({ s }: { s: ExceptionStatus }) {
  return <Badge tone={EXC_TONE[s]}>{EXC_LABEL[s]}</Badge>;
}

const P_TONE: Record<ProposalStatus, Tone> = { draft: 'slate', pending_checker: 'amber', approved: 'green', rejected: 'red', resubmitted: 'blue' };
export const PROPOSAL_LABEL: Record<ProposalStatus, string> = {
  draft: 'Draft',
  pending_checker: 'Pending Checker Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  resubmitted: 'Resubmitted',
};
export function ProposalStatusBadge({ s }: { s: ProposalStatus }) {
  return <Badge tone={P_TONE[s]}>{PROPOSAL_LABEL[s]}</Badge>;
}

export function Money({ v, currency, sign, className }: { v: Minor; currency?: string; sign?: boolean; className?: string }) {
  return <span className={cx('tabular-nums whitespace-nowrap', className)}>{fmtMoney(v, currency, { sign })}</span>;
}

export function Card({ children, className, title, actions, id }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className={cx('rounded-xl border border-surface-line bg-white shadow-card', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-line px-4 py-3">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand/90 disabled:bg-brand/40',
  secondary: 'bg-white text-ink ring-1 ring-inset ring-surface-line hover:bg-surface-muted disabled:text-ink-faint',
  ghost: 'text-brand hover:bg-brand-soft disabled:text-ink-faint',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-300',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : size === 'lg' ? 'px-5 py-3 text-base' : 'px-3.5 py-2 text-sm',
        BTN[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint, error, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; error?: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-ink-faint">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] font-medium text-rose-600">{error}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-surface-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/20';

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-lift outline-none sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
      >
        <div className="flex items-center justify-between border-b border-surface-line px-5 py-3">
          <h2 id={id} className="text-base font-semibold text-ink">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-ink-muted hover:bg-surface-muted">
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-surface-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: Array<{ id: T; label: ReactNode }>; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cx('flex gap-1 overflow-x-auto border-b border-surface-line', className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition',
            value === t.id ? 'border-brand text-brand' : 'border-transparent text-ink-muted hover:text-ink',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function KV({ k, children, className }: { k: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('grid grid-cols-[minmax(110px,38%)_1fr] gap-2 py-1.5 text-sm', className)}>
      <dt className="text-ink-muted">{k}</dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-surface-line p-6 text-center text-sm text-ink-muted">{children}</div>;
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('font-mono text-[12px]', className)}>{children}</span>;
}
