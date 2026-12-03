'use client';

import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, CreditCard, Eye, EyeOff, Gift, Info, Landmark, LockKeyhole, Repeat, RotateCcw, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fmtMoney, type Transaction, type TxStatus } from '@wallet/core';
import { Button as CoreButton, cx } from '@wallet/core/ui';
import { DEMO_PASSWORD, useSession } from './session';

/* ------------------------------------------------------------------ tokens */

/** Mobile text-field style (replaces the denser shared admin input inside the phone). */
export const fieldCls = 'field h-12';

type CoreButtonProps = ComponentProps<typeof CoreButton>;
type Variant = NonNullable<CoreButtonProps['variant']>;
const VARIANT: Record<Variant, string> = {
  primary: 'btn-cta',
  secondary: 'btn-soft !ring-slate-200/90 hover:!bg-slate-50',
  ghost: '',
  danger: 'btn-cta !bg-rose-600 hover:!bg-rose-700',
  success: 'btn-cta',
};

/** Shared Button with the mobile app's tactile pill styling. Same props and behaviour as the shared one. */
export function Button({ variant = 'primary', size = 'md', className, ...rest }: CoreButtonProps) {
  return (
    <CoreButton
      variant={variant}
      size={size}
      className={cx('rounded-2xl font-semibold transition-[transform,background-color,box-shadow,opacity] duration-150 active:scale-[0.98] disabled:active:scale-100', size === 'lg' && 'min-h-[52px]', VARIANT[variant], className)}
      {...rest}
    />
  );
}

/* ------------------------------------------------------------------ layout */

/**
 * Help & info entry point (the mobile app's per-screen technical/tool access).
 * Opens Help & info, from which every step's 7-tab technical drawer is reached.
 */
export function InfoLink({ topic, light, className }: { topic: string; light?: boolean; className?: string }) {
  return (
    <Link
      href={`/help?t=${topic}`}
      aria-label="Help and info"
      data-info={topic}
      className={cx(
        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent',
        light ? 'border-white/15 bg-white/10 text-white/85 hover:bg-white/20 hover:text-white' : 'border-slate-200/80 bg-white/80 text-ink-muted shadow-[0_1px_2px_rgb(15,23,42,0.05)] hover:border-brand/25 hover:text-brand',
        className,
      )}
    >
      <Info size={17} strokeWidth={2.1} />
    </Link>
  );
}

/** `fill`: content becomes a full-height column so a page can anchor an action dock to the bottom of the viewport. */
export function Screen({ title, back, info, right, children, className, fill }: { title?: ReactNode; back?: string | boolean; info?: string; right?: ReactNode; children: ReactNode; className?: string; fill?: boolean }) {
  const router = useRouter();
  return (
    <div className={cx('min-h-full', fill && 'flex flex-col')}>
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 bg-[#f6f8fb]/75 px-3 backdrop-blur-xl">
        {back ? (
          <button
            type="button"
            aria-label="Back"
            onClick={() => (typeof back === 'string' ? router.push(back) : router.back())}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-ink shadow-[0_1px_2px_rgb(15,23,42,0.05)] transition hover:bg-white active:scale-95"
          >
            <ChevronLeft size={20} />
          </button>
        ) : (
          <span className="w-1" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight text-ink">{title}</h1>
        {right}
        {info && <InfoLink topic={info} />}
      </header>
      <div className={cx('space-y-3.5 px-4 pb-8 pt-1', fill && 'flex flex-1 flex-col pb-4', className)}>{children}</div>
    </div>
  );
}

export function Section({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('surface p-4', className)}>
      {(title || action) && (
        <div className="mb-2.5 flex items-center gap-2">
          {title && <h2 className="eyebrow flex-1">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Squircle icon frame. Icons are never rendered floating. */
export function IconTile({ children, tone = 'brand', size = 40, className }: { children: ReactNode; tone?: Tone; size?: 40 | 44 | 48 | 52; className?: string }) {
  return (
    <span className={cx('icon-tile', TONE_TILE[tone], size === 40 ? 'h-10 w-10' : size === 44 ? 'h-11 w-11' : size === 48 ? 'h-12 w-12' : 'h-[52px] w-[52px]', className)} aria-hidden>
      {children}
    </span>
  );
}

export type Tone = 'brand' | 'green' | 'amber' | 'red' | 'sky' | 'violet' | 'orange' | 'slate';
const TONE_TILE: Record<Tone, string> = {
  brand: 'icon-tile-brand',
  green: 'border-emerald-500/15 bg-gradient-to-b from-emerald-50 to-emerald-50/50 text-emerald-700',
  amber: 'border-amber-500/20 bg-gradient-to-b from-amber-50 to-amber-50/50 text-amber-700',
  red: 'border-rose-500/15 bg-gradient-to-b from-rose-50 to-rose-50/50 text-rose-600',
  sky: 'border-sky-500/15 bg-gradient-to-b from-sky-50 to-sky-50/50 text-sky-700',
  violet: 'border-violet-500/15 bg-gradient-to-b from-violet-50 to-violet-50/50 text-violet-700',
  orange: 'border-orange-500/15 bg-gradient-to-b from-orange-50 to-orange-50/50 text-orange-600',
  slate: 'border-slate-200 bg-gradient-to-b from-slate-50 to-slate-100/60 text-slate-600',
};
const TONE_PILL: Record<Tone, string> = {
  brand: 'bg-brand-soft text-brand ring-brand/15',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  sky: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/15',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/10',
};
const TONE_DOT: Record<Tone, string> = {
  brand: 'bg-brand',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  orange: 'bg-orange-500',
  slate: 'bg-slate-400',
};

export function StatusPill({ tone, children, className, dot = true, testid }: { tone: Tone; children: ReactNode; className?: string; dot?: boolean; testid?: string }) {
  return (
    <span className={cx('inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset', TONE_PILL[tone], className)} data-testid={testid}>
      {dot && <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[tone])} aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function ListItem({ icon, label, sub, href, onClick, right, danger, testid, disabled }: { icon?: ReactNode; label: ReactNode; sub?: ReactNode; href?: string; onClick?: () => void; right?: ReactNode; danger?: boolean; testid?: string; disabled?: boolean }) {
  const body = (
    <>
      {icon && <IconTile tone={danger ? 'red' : 'brand'}>{icon}</IconTile>}
      <span className="min-w-0 flex-1">
        <span className={cx('block text-[15px] font-medium', danger ? 'text-rose-700' : 'text-ink')}>{label}</span>
        {sub && <span className="mt-0.5 block truncate text-xs text-ink-muted">{sub}</span>}
      </span>
      {right ?? <ChevronRight size={18} className="shrink-0 text-ink-faint transition group-hover:translate-x-0.5" />}
    </>
  );
  const cls = cx('group -mx-1 flex w-[calc(100%+0.5rem)] items-center gap-3 rounded-2xl px-1 py-3 text-left transition', disabled ? 'opacity-50' : 'hover:bg-slate-50 active:bg-slate-100/70');
  if (href && !disabled)
    return (
      <Link href={href} className={cls} data-testid={testid}>
        {body}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls} data-testid={testid}>
      {body}
    </button>
  );
}

/** Bottom sheet rendered inside the phone frame. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.getElementById('phone-frame') ?? document.body), []);
  if (!open || !host) return null;
  return createPortal(
    <div className="animate-fade-in absolute inset-0 z-[70] flex items-end bg-slate-950/45 backdrop-blur-[2px]" onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" className="animate-sheet-up max-h-[88%] w-full overflow-y-auto rounded-t-[28px] border-t border-white/60 bg-white px-5 pb-7 pt-2.5 shadow-[0_-12px_40px_rgb(15,23,42,0.18)]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
        {title && (
          <div className="mb-4 flex items-center">
            <h2 className="flex-1 text-[17px] font-semibold tracking-tight text-ink">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-ink-muted transition hover:bg-slate-200 active:scale-95">
              <X size={16} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>,
    host,
  );
}

/** Asks for the app password (simulated). Used for balances, card details, PIN changes. */
export function PasswordSheet({ open, onClose, onOk, title = 'Enter your password', action = 'Confirm' }: { open: boolean; onClose: () => void; onOk: () => void; title?: string; action?: string }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) {
      setPw('');
      setErr('');
    }
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (pw === DEMO_PASSWORD) {
            onOk();
            onClose();
          } else setErr('Incorrect password');
        }}
      >
        <div className="flex flex-col items-center text-center">
          <IconTile size={52}>
            <LockKeyhole size={22} />
          </IconTile>
          <div className="mt-3 text-[17px] font-semibold tracking-tight text-ink">{title}</div>
        </div>
        <input type="password" autoFocus className={cx(fieldCls, 'mt-5 text-center')} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" aria-label="Password" data-testid="password-input" autoComplete="current-password" />
        {err && <p className="mt-2 text-center text-xs font-medium text-rose-700">{err}</p>}
        <Button type="submit" size="lg" className="mt-4 w-full" data-testid="password-ok">
          {action}
        </Button>
      </form>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ inputs */

/** Large, centred fintech amount entry. */
export function AmountInput({ value, onChange, currency = 'AED', autoFocus }: { value: string; onChange: (v: string) => void; currency?: string; autoFocus?: boolean }) {
  const chars = Math.max(1, value.length);
  return (
    <div className="flex flex-col items-center py-4">
      <span className="eyebrow">Amount</span>
      <label className="mt-2 flex cursor-text items-center justify-center gap-2">
        <span className="text-base font-semibold leading-none tracking-wide text-ink-faint">{currency}</span>
        <input
          inputMode="decimal"
          autoFocus={autoFocus}
          aria-label="Amount"
          className="max-w-[230px] bg-transparent text-center text-[52px] font-bold leading-none tracking-tight text-ink caret-brand-accent tabular-nums outline-none placeholder:text-slate-300"
          style={{ width: `${chars + 0.4}ch` }}
          value={value}
          placeholder="0"
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        />
      </label>
    </div>
  );
}

/**
 * Quick-select amount pills. Default: tapping sets the amount to the value shown.
 * `add`: pills read “+ AED 100” and tapping adds that value to the current amount.
 */
export function Chips({ values, onPick, current, currency = 'AED', add }: { values: number[]; onPick: (v: number) => void; current?: string; currency?: string; add?: boolean }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {values.map((v) => {
        const on = !add && current !== undefined && Number(current) === v;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onPick(add ? Math.round(((Number(current) || 0) + v) * 100) / 100 : v)}
            aria-pressed={add ? undefined : on}
            aria-label={add ? `Add ${currency} ${v.toLocaleString('en-US')}` : undefined}
            className={cx(
              'rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums transition active:scale-95',
              on ? 'border-brand bg-brand text-white shadow-[0_4px_12px_-4px_rgb(var(--brand-primary)/0.6)]' : 'border-slate-200/80 bg-white text-ink hover:border-brand/30 hover:bg-brand-soft',
            )}
          >
            {add && <span className="mr-0.5 text-brand">+</span>}
            <span className={cx('mr-1 font-medium', on ? 'text-white/70' : 'text-ink-faint')}>{currency}</span>
            {v.toLocaleString('en-US')}
          </button>
        );
      })}
    </div>
  );
}

export function Row({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 text-sm">
      <dt className="text-ink-muted">{k}</dt>
      <dd className="text-right font-semibold tabular-nums text-ink">{v}</dd>
    </div>
  );
}

/** Animated outcome mark used on every result screen. */
export function Result({ tone, title, text, children, testid }: { tone: 'good' | 'wait' | 'bad'; title: ReactNode; text?: ReactNode; children?: ReactNode; testid?: string }) {
  const ring = tone === 'good' ? 'text-emerald-500' : tone === 'wait' ? 'text-amber-500' : 'text-rose-500';
  const bg = tone === 'good' ? 'from-emerald-50 to-white' : tone === 'wait' ? 'from-amber-50 to-white' : 'from-rose-50 to-white';
  return (
    <div className="flex flex-col items-center px-2 pb-2 pt-6 text-center">
      <span className={cx('animate-pop-in relative flex h-[84px] w-[84px] items-center justify-center rounded-full bg-gradient-to-b ring-8 ring-white', bg)} aria-hidden>
        <svg viewBox="0 0 48 48" className={cx('h-14 w-14', ring)} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="21" strokeOpacity={0.2} />
          {tone === 'wait' ? (
            <>
              <circle cx="24" cy="24" r="21" strokeDasharray="34 132" className="origin-center animate-spin [animation-duration:1.6s]" />
              <path d="M24 14v10l6 4" />
            </>
          ) : (
            <>
              <circle cx="24" cy="24" r="21" />
              {tone === 'good' ? <path d="M15 24.5l6 6 12-13" className="animate-draw" /> : <path d="M17 17l14 14M31 17L17 31" className="animate-draw" />}
            </>
          )}
        </svg>
      </span>
      <h2 className="animate-rise-in mt-4 text-[22px] font-bold tracking-tight text-ink" data-testid={testid}>
        {title}
      </h2>
      {text && <p className="animate-rise-in mt-1.5 max-w-xs text-sm leading-relaxed text-ink-muted">{text}</p>}
      {children}
    </div>
  );
}

export function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex items-center justify-center gap-1.5 py-1.5" aria-label={`Step ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx('h-1.5 rounded-full transition-all duration-300', i === current ? 'w-7 bg-brand' : i < current ? 'w-3 bg-brand/60' : 'w-1.5 bg-slate-300')} />
      ))}
    </div>
  );
}

export function newIdemKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1e4)}`;
}

/* ------------------------------------------------------------------ transactions */

/** Customer-facing title for a transaction. */
export function txnView(t: Transaction, walletId: string) {
  const incoming = t.counterpartyWalletId === walletId && t.walletId !== walletId;
  const dir = incoming ? 'in' : t.direction;
  const m = t.meta;
  const title = incoming
    ? `From ${m.senderName ?? 'wallet'}`
    : t.kind === 'viban_topup'
      ? `Bank transfer${m.senderName ? ` from ${m.senderName}` : ''}`
      : t.kind === 'card_topup'
        ? 'Added by card'
        : t.kind === 'external_transfer'
          ? `To ${m.beneficiary ?? 'bank account'}`
          : t.kind === 'p2p'
            ? `To ${m.recipientName ?? 'wallet'}`
            : t.kind === 'cashback'
              ? `Cashback · ${m.merchant ?? ''}`
              : t.title;
  return { incoming, dir, title };
}

const BAD: TxStatus[] = ['failed', 'declined', 'cancelled', 'reversed', 'returned', 'clawed_back'];
const GOOD: TxStatus[] = ['completed', 'settled'];

/** Visual tone for a status (presentation only — status itself comes from the engine). */
export function statusTone(s: TxStatus): Tone {
  return BAD.includes(s) ? 'red' : GOOD.includes(s) ? 'green' : 'amber';
}

/** Category icon + tint for a transaction avatar. */
function txnAvatar(t: Transaction, dir: string): { icon: ReactNode; tone: Tone } {
  if (t.kind === 'cashback') return { icon: <Gift size={19} />, tone: 'orange' };
  if (t.kind === 'visa_refund') return { icon: <RotateCcw size={19} />, tone: 'green' };
  if (t.kind === 'visa_purchase' || t.kind === 'card_fee') return { icon: <CreditCard size={19} />, tone: 'violet' };
  if (t.kind === 'p2p') return { icon: <Users size={19} />, tone: dir === 'in' ? 'green' : 'sky' };
  if (t.kind === 'external_transfer') return { icon: <Landmark size={19} />, tone: 'slate' };
  if (t.kind === 'viban_topup') return { icon: <Landmark size={19} />, tone: 'green' };
  if (dir === 'in') return { icon: <ArrowDownLeft size={19} />, tone: 'green' };
  if (dir === 'out') return { icon: <ArrowUpRight size={19} />, tone: 'slate' };
  return { icon: <Repeat size={19} />, tone: 'slate' };
}

/** Short local date-time, e.g. “12 Oct, 18:00”. */
export function when(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** “Today”, “Yesterday” or a date heading for grouped activity lists. */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const key = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (key(d) === key(now)) return 'Today';
  if (key(d) === key(y)) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** Groups an already-sorted list by calendar day, keeping order. */
export function groupByDay<T extends { createdAt: string }>(list: T[]): Array<{ label: string; items: T[] }> {
  const out: Array<{ label: string; items: T[] }> = [];
  for (const t of list) {
    const label = dayLabel(t.createdAt);
    const last = out[out.length - 1];
    if (last && last.label === label) last.items.push(t);
    else out.push({ label, items: [t] });
  }
  return out;
}

export function TxnRow({ t, walletId, timeOnly }: { t: Transaction; walletId: string; timeOnly?: boolean }) {
  const { dir, title } = txnView(t, walletId);
  const muted = ['failed', 'declined', 'cancelled', 'reversed'].includes(t.status);
  const tone = statusTone(t.status);
  const { icon, tone: avatarTone } = txnAvatar(t, dir);
  return (
    <Link href={`/tx/${t.id}`} className="group -mx-2 flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-slate-50 active:bg-slate-100/70" data-testid="txn-row">
      <span className="relative">
        <IconTile tone={avatarTone} size={44}>
          {icon}
        </IconTile>
        {tone !== 'green' && <span className={cx('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white', TONE_DOT[tone])} aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-ink">{title}</span>
        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
          <span className="shrink-0 tabular-nums">{timeOnly ? time(t.createdAt) : when(t.createdAt)}</span>
          <span className="shrink-0 text-ink-faint" aria-hidden>
            ·
          </span>
          <span className={cx('truncate font-medium', tone === 'red' ? 'text-rose-700' : tone === 'amber' ? 'text-amber-700' : 'text-ink-muted')}>{t.customerStatus}</span>
        </span>
      </span>
      <Amount t={t} dir={dir} muted={muted} />
    </Link>
  );
}

export function Amount({ t, dir, muted, className }: { t: Transaction; dir: string; muted?: boolean; className?: string }) {
  const { balancesVisible } = useSession();
  const sign = dir === 'in' ? '+' : dir === 'out' ? '−' : '';
  const v = fmtMoney(t.amount + (dir === 'out' ? t.fee : 0), t.currency).replace('−', '');
  return (
    <span className={cx('shrink-0 text-right text-[15px] font-semibold tracking-tight tabular-nums', muted ? 'text-ink-faint line-through' : dir === 'in' ? 'text-emerald-600' : 'text-ink', className)}>
      {balancesVisible ? `${sign}${v}` : `${sign}${t.currency} •••`}
    </span>
  );
}

/* ------------------------------------------------------------ balance privacy */

export function Balance({ v, currency = 'AED', className, testid }: { v: number; currency?: string; className?: string; testid?: string }) {
  const { balancesVisible } = useSession();
  return (
    <span className={cx('tabular-nums', className)} data-testid={testid} data-hidden={!balancesVisible || undefined}>
      {balancesVisible ? fmtMoney(v, currency) : `${currency} ••••••`}
    </span>
  );
}

/**
 * Display-size balance: muted currency prefix + large tight numerals.
 * The full formatted string stays in one element (data-testid) so values read and copy as one.
 */
export function BigBalance({ v, currency = 'AED', testid, className, size = 'lg' }: { v: number; currency?: string; testid?: string; className?: string; size?: 'md' | 'lg' }) {
  const { balancesVisible } = useSession();
  const full = balancesVisible ? fmtMoney(v, currency) : `${currency} ••••••`;
  const num = full.replace(currency, '').trim();
  const [int, dec] = num.split('.');
  const md = size === 'md';
  return (
    <span className={cx('inline-flex items-center tabular-nums leading-none', md ? 'gap-2.5' : 'gap-2', className)} data-testid={testid} data-hidden={!balancesVisible || undefined} aria-label={full}>
      <span className={cx('leading-none tracking-wide', md ? 'text-xl font-bold opacity-80' : 'text-sm font-semibold opacity-60')}>{currency}</span>
      {balancesVisible ? (
        <span className={cx('inline-flex items-baseline font-bold leading-none tracking-tight', md ? 'text-3xl' : 'text-[40px]')}>
          {int}
          {dec !== undefined && <span className={cx('leading-none opacity-60', md ? 'text-xl' : 'text-[26px]')}>.{dec}</span>}
        </span>
      ) : (
        /* Masked: bullets are optically low in most fonts, so they get their own centred line box. */
        <span className={cx('flex items-center font-bold leading-none tracking-[0.12em]', md ? 'h-[30px] text-2xl' : 'h-10 text-[28px]')}>{int}</span>
      )}
    </span>
  );
}

/** Eye button: asks for the password, then shows balances for 60 seconds. */
export function BalanceLock({ className, light }: { className?: string; light?: boolean }) {
  const { balancesVisible, unlockBalances, lockBalances } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => (balancesVisible ? lockBalances() : setOpen(true))}
        className={cx(
          'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition active:scale-95',
          light ? 'border-white/15 bg-white/10 text-white/85 backdrop-blur-md hover:bg-white/20' : 'border-slate-200/80 bg-white/80 text-ink-muted shadow-[0_1px_2px_rgb(15,23,42,0.05)] hover:text-brand',
          className,
        )}
        aria-label={balancesVisible ? 'Hide balance' : 'Show balance'}
        data-testid="balance-toggle"
      >
        {balancesVisible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
      <PasswordSheet open={open} onClose={() => setOpen(false)} onOk={() => unlockBalances(DEMO_PASSWORD)} title="Show balance" action="Show balance" />
    </>
  );
}
