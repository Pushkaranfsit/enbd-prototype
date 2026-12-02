'use client';

import { ArrowUpRight, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cx, InfoIcon, inputCls, ToolButton } from '@wallet/core/ui';

export interface AdminHeaderMeta {
  title: ReactNode;
  section?: string;
  parent?: { label: string; href: string };
  info?: string;
}

const HeaderStateCtx = createContext<AdminHeaderMeta | null>(null);
const HeaderDispatchCtx = createContext<((meta: AdminHeaderMeta | null) => void) | null>(null);

/** Provides active page heading metadata from `PageHeader` to the global `AdminShell` header. */
export function AdminHeaderProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<AdminHeaderMeta | null>(null);
  return (
    <HeaderDispatchCtx.Provider value={setMeta}>
      <HeaderStateCtx.Provider value={meta}>{children}</HeaderStateCtx.Provider>
    </HeaderDispatchCtx.Provider>
  );
}

/** Displays the active page/tab heading inside `AdminShell`'s top header bar. */
export function AdminHeaderHeading({ fallback }: { fallback: string }) {
  const meta = useContext(HeaderStateCtx);
  const title = meta?.title ?? fallback;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
      {meta?.parent && (
        <>
          <Link
            href={meta.parent.href}
            className="hidden shrink-0 whitespace-nowrap text-xs font-medium text-ink-muted transition-colors hover:text-brand-accent md:inline"
          >
            {meta.parent.label}
          </Link>
          <ChevronRight size={14} className="hidden shrink-0 text-slate-300 md:inline" aria-hidden />
        </>
      )}
      {meta ? (
        <h1 className="flex min-w-0 items-center gap-2 truncate text-base font-semibold tracking-tight text-ink sm:text-[17px]">
          <span className="truncate">{title}</span>
          {meta.section && (
            <>
              <span className="hidden font-normal text-slate-300 sm:inline" aria-hidden>
                /
              </span>
              <span className="hidden truncate text-sm font-medium text-ink-muted sm:inline">{meta.section}</span>
            </>
          )}
        </h1>
      ) : (
        <span className="truncate text-base font-semibold tracking-tight text-ink sm:text-[17px]">{title}</span>
      )}
      {meta?.info && <InfoLink topic={meta.info} className="shrink-0" />}
    </div>
  );
}

/** “i” link to the Help & info page for a topic. */
export function InfoLink({ topic, className }: { topic: string; className?: string }) {
  return (
    <Link
      href={`/help?t=${topic}`}
      aria-label="Help and info"
      data-info={topic}
      className={cx('inline-flex items-center justify-center rounded-full p-1 text-ink-muted transition-colors hover:bg-slate-200/60 hover:text-brand-accent', className)}
    >
      <InfoIcon size={17} />
    </Link>
  );
}

/** Registers the active page heading in the global header and renders any page-level subtitle or actions. */
export function PageHeader({
  title,
  section,
  parent,
  subtitle,
  info,
  actions,
}: {
  title: ReactNode;
  section?: string;
  parent?: { label: string; href: string };
  subtitle?: ReactNode;
  info?: string;
  tool?: string;
  actions?: ReactNode;
}) {
  const setMeta = useContext(HeaderDispatchCtx);
  const parentLabel = parent?.label;
  const parentHref = parent?.href;

  useEffect(() => {
    if (!setMeta) return;
    setMeta({
      title,
      section,
      parent: parentLabel && parentHref ? { label: parentLabel, href: parentHref } : undefined,
      info,
    });
  }, [setMeta, title, section, parentLabel, parentHref, info]);

  useEffect(() => {
    if (!setMeta) return;
    return () => setMeta(null);
  }, [setMeta]);

  if (!subtitle && !actions) return null;

  return (
    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
      {subtitle && <div className="min-w-0 flex-1 text-xs leading-relaxed text-ink-muted sm:text-[13px]">{subtitle}</div>}
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STAT_TONE: Record<'default' | 'good' | 'warn' | 'bad', { card: string; value: string; iconWrap: string }> = {
  default: {
    card: 'border-slate-200/90 bg-white',
    value: 'text-ink',
    iconWrap: 'bg-slate-100 text-slate-600',
  },
  good: {
    card: 'border-slate-200/90 border-l-[3px] border-l-emerald-600 bg-emerald-50/20',
    value: 'text-emerald-700',
    iconWrap: 'bg-emerald-50 text-emerald-700',
  },
  warn: {
    card: 'border-slate-200/90 border-l-[3px] border-l-amber-500 bg-white',
    value: 'text-amber-800',
    iconWrap: 'bg-amber-50 text-amber-700',
  },
  bad: {
    card: 'border-rose-200/80 border-l-[3px] border-l-rose-600 bg-rose-50/45',
    value: 'text-rose-700',
    iconWrap: 'bg-rose-100/80 text-rose-700',
  },
};

export function Stat({
  label,
  value,
  href,
  tone = 'default',
  hint,
  tool,
  icon,
  badge,
  compact = false,
}: {
  label: ReactNode;
  value: ReactNode;
  href?: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
  hint?: ReactNode;
  tool?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  compact?: boolean;
}) {
  const s = STAT_TONE[tone];
  const body = (
    <div
      className={cx(
        'flex h-full flex-col justify-between rounded-xl border shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all',
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3',
        s.card,
        href && 'group hover:border-slate-300 hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)]',
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {icon && <span className={cx('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded', s.iconWrap)}>{icon}</span>}
            <div className="truncate text-xs font-medium text-ink-muted">{label}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {tool && <ToolButton k={tool} size="xs" />}
            {href && (
              <ArrowUpRight
                size={13}
                className="text-slate-400 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent"
              />
            )}
          </div>
        </div>
        <div
          className={cx(
            'font-bold tracking-tight tabular-nums leading-tight',
            compact ? 'mt-1 text-lg sm:text-xl' : 'mt-1.5 text-xl sm:text-[22px]',
            s.value,
          )}
        >
          {value}
        </div>
      </div>
      {(hint || badge) && (
        <div
          className={cx(
            'mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]',
            tone === 'bad' ? 'text-rose-800/80' : 'text-ink-muted',
          )}
        >
          {hint ? <span className="truncate font-medium">{hint}</span> : <span />}
          {badge}
        </div>
      )}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full w-full">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Refined enterprise card panel for admin console sections. */
export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx('flex h-full flex-col rounded-xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]', className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={cx('flex-1 p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Accessible tab strip without `-mb-px` / `overflow-y: auto` vertical scroll artifacts. */
export function AdminTabs<T extends string>({
  tabs,
  value,
  onChange,
  variant = 'underline',
  className,
}: {
  tabs: Array<{ id: T; label: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  variant?: 'underline' | 'pills';
  className?: string;
}) {
  if (variant === 'pills') {
    return (
      <div
        role="tablist"
        className={cx(
          'inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto overflow-y-hidden rounded-lg border border-slate-200/90 bg-slate-100/75 p-1',
          className,
        )}
      >
        {tabs.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.id)}
              className={cx(
                'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400',
                active
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900',
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      className={cx(
        'flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200',
        className,
      )}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cx(
              'relative whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400',
              active
                ? 'text-slate-900 after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-slate-900'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Surface-contained filter bar with clean responsive spacing and optional right-aligned count/actions. */
export function FilterBar({
  children,
  meta,
  className,
}: {
  children: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'mb-3 rounded-xl border border-slate-200/85 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">{children}</div>
        {meta && <div className="shrink-0 text-xs text-slate-500">{meta}</div>}
      </div>
    </div>
  );
}

export type TableHeadCell = ReactNode | { label: ReactNode; align?: 'left' | 'right' | 'center'; className?: string };

function isHeadObj(h: TableHeadCell): h is { label: ReactNode; align?: 'left' | 'right' | 'center'; className?: string } {
  return typeof h === 'object' && h !== null && !Array.isArray(h) && 'label' in h && !('$$typeof' in h);
}

export function Table({
  head,
  children,
  minWidth = 900,
  className,
  stickyHeader = false,
  stickyFirstCol = false,
  maxHeight,
}: {
  head: TableHeadCell[];
  children: ReactNode;
  minWidth?: number;
  className?: string;
  stickyHeader?: boolean;
  stickyFirstCol?: boolean;
  maxHeight?: string;
}) {
  const separate = stickyHeader || stickyFirstCol;
  return (
    <div
      className={cx(
        'rounded-xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        maxHeight ? 'overflow-auto scrollbar-thin' : 'overflow-x-auto scrollbar-thin',
        maxHeight,
        className,
      )}
    >
      <table className={cx('w-full text-left text-xs', separate && 'border-separate border-spacing-0')} style={{ minWidth }}>
        <thead className="bg-slate-50/95 text-[11px] uppercase tracking-wider text-ink-faint">
          <tr>
            {head.map((h, i) => {
              const cfg = isHeadObj(h) ? h : { label: h };
              const alignCls = cfg.align === 'right' ? 'text-right' : cfg.align === 'center' ? 'text-center' : 'text-left';
              return (
                <th
                  key={i}
                  className={cx(
                    'whitespace-nowrap border-b border-slate-200/80 bg-slate-50 px-3.5 py-2.5 font-semibold',
                    alignCls,
                    stickyHeader && 'sticky top-0 z-20',
                    stickyFirstCol && i === 0 && cx('sticky left-0 border-r border-slate-200/80', stickyHeader ? 'z-30' : 'z-10'),
                    cfg.className,
                  )}
                >
                  {cfg.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody
          className={cx(
            separate ? '[&_td]:border-b [&_td]:border-slate-100' : 'divide-y divide-slate-100',
            stickyFirstCol && '[&_td:first-child]:sticky [&_td:first-child]:left-0 [&_td:first-child]:z-10 [&_td:first-child]:bg-white [&_tr:hover_td:first-child]:bg-slate-50 [&_td:first-child]:border-r [&_td:first-child]:border-slate-200/80',
          )}
        >
          {children}
        </tbody>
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

export function FilterInput({ label, value, onChange, placeholder, className, icon }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; className?: string; icon?: ReactNode }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-[11px] font-medium text-ink-muted">{label}</span>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">{icon}</span>}
        <input className={cx(inputCls, 'h-9 py-1 text-xs', Boolean(icon) && 'pl-8')} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      </div>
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
