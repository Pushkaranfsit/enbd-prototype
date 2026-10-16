'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx, InfoIcon, inputCls, ToolButton } from '@wallet/core/ui';

/** “i” link to the Help & info page for a topic. */
export function InfoLink({ topic, className }: { topic: string; className?: string }) {
  return (
    <Link href={`/help?t=${topic}`} aria-label="Help and info" data-info={topic} className={cx('inline-flex rounded-full p-1 hover:bg-surface-muted', className)}>
      <InfoIcon size={18} />
    </Link>
  );
}

/** Page title with one “i” (Help & info). Long explanations live in Help & info, not on the page. */
export function PageHeader({ title, subtitle, info, actions }: { title: ReactNode; subtitle?: ReactNode; info?: string; tool?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="flex items-center gap-1.5 text-xl font-semibold text-ink">
          {title}
          {info && <InfoLink topic={info} />}
        </h1>
        {subtitle && <div className="mt-1 text-sm text-ink-muted">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, href, tone = 'default', hint, tool }: { label: ReactNode; value: ReactNode; href?: string; tone?: 'default' | 'good' | 'warn' | 'bad'; hint?: ReactNode; tool?: string }) {
  const body = (
    <div
      className={cx(
        'h-full rounded-xl border bg-white p-4 shadow-card transition',
        href && 'hover:border-brand-accent/50 hover:shadow-lift',
        tone === 'bad' ? 'border-rose-200' : tone === 'warn' ? 'border-amber-200' : tone === 'good' ? 'border-emerald-200' : 'border-surface-line',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 text-xs font-medium text-ink-muted">{label}</div>
        {tool && <ToolButton k={tool} size="xs" />}
      </div>
      <div className={cx('mt-1.5 text-xl font-semibold tabular-nums', tone === 'bad' ? 'text-rose-700' : tone === 'warn' ? 'text-amber-700' : tone === 'good' ? 'text-emerald-700' : 'text-ink')}>{value}</div>
      {hint && <div className="mt-1 text-[11px] text-ink-faint">{hint}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Table({ head, children, minWidth = 900, className }: { head: ReactNode[]; children: ReactNode; minWidth?: number; className?: string }) {
  return (
    <div className={cx('overflow-x-auto rounded-xl border border-surface-line bg-white shadow-card', className)}>
      <table className="w-full text-left text-xs" style={{ minWidth }}>
        <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-ink-faint">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-3 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cx('px-3 py-2.5 align-top', className)}>
      {children}
    </td>
  );
}

export function FilterInput({ label, value, onChange, placeholder, className }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-[11px] font-medium text-ink-muted">{label}</span>
      <input className={cx(inputCls, 'h-9 py-1 text-xs')} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </label>
  );
}

export function FilterSelect({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-[11px] font-medium text-ink-muted">{label}</span>
      <select className={cx(inputCls, 'h-9 py-1 text-xs')} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * A record reference. Details are never opened from a list: the link goes to Investigate
 * with the ID filled in, where the user confirms the lookup (audited).
 */
export function TxLink({ id }: { id?: string }) {
  if (!id) return <span className="text-ink-faint">—</span>;
  return (
    <Link href={`/investigate?id=${encodeURIComponent(id)}`} className="font-mono text-[12px] text-brand-accent hover:underline" title="Open by ID in Investigate">
      {id}
    </Link>
  );
}

export const UC_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'UC1', label: 'UC1 Card top-up' },
  { value: 'UC2', label: 'UC2 VIBAN top-up' },
  { value: 'UC3', label: 'UC3 Bank transfer' },
  { value: 'UC4', label: 'UC4 Cashback' },
  { value: 'UC5', label: 'UC5 Card purchase & refund' },
  { value: 'UC6', label: 'UC6 P2P' },
  { value: 'ONB', label: 'Onboarding' },
  { value: 'OPS', label: 'Operations' },
];

/** Use-case filter chips (UC1–UC6 plus onboarding / operations). */
export function UcChips({ value, onChange, include = ['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6', 'ONB', 'OPS'], counts }: { value: string; onChange: (v: string) => void; include?: string[]; counts?: Record<string, number> }) {
  return (
    <div role="group" aria-label="Filter by use case" className="flex flex-wrap gap-1.5">
      {UC_FILTERS.filter((f) => include.includes(f.value)).map((f) => (
        <button
          key={f.value}
          type="button"
          onClick={() => onChange(f.value)}
          aria-pressed={value === f.value}
          data-uc={f.value}
          className={cx(
            'rounded-full border px-3 py-1 text-xs font-medium transition',
            value === f.value ? 'border-brand bg-brand text-white' : 'border-surface-line bg-white text-ink-muted hover:border-brand-accent/60 hover:text-ink',
          )}
        >
          {f.value === 'all' ? 'All' : f.value === 'ONB' || f.value === 'OPS' ? f.label : f.value}
          {counts && counts[f.value] !== undefined && <span className={cx('ml-1 tabular-nums', value === f.value ? 'text-white/80' : 'text-ink-faint')}>{counts[f.value]}</span>}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, children, actions, className, hint }: { title: ReactNode; children: ReactNode; actions?: ReactNode; className?: string; hint?: ReactNode }) {
  return (
    <section className={cx('mb-6', className)}>
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {hint && <p className="text-xs text-ink-muted">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
