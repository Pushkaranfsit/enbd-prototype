'use client';

import { ArrowDownLeft, ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, Clock, CreditCard, Eye, EyeOff, LockKeyhole, Repeat, X, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fmtMoney, type Transaction } from '@wallet/core';
import { Button, cx, InfoIcon, inputCls } from '@wallet/core/ui';
import { DEMO_PASSWORD, useSession } from './session';

/* ------------------------------------------------------------------ layout */

export function InfoLink({ topic, light, className }: { topic: string; light?: boolean; className?: string }) {
  return (
    <Link href={`/help?t=${topic}`} aria-label="Help and info" data-info={topic} className={cx('rounded-full p-1.5', light ? 'hover:bg-white/10' : 'hover:bg-surface-muted', className)}>
      <InfoIcon light={light} size={19} />
    </Link>
  );
}

export function Screen({ title, back, info, right, children, className }: { title?: ReactNode; back?: string | boolean; info?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  const router = useRouter();
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-1 bg-surface-muted/95 px-2 backdrop-blur">
        {back ? (
          <button type="button" aria-label="Back" onClick={() => (typeof back === 'string' ? router.push(back) : router.back())} className="rounded-full p-2 text-ink hover:bg-white">
            <ChevronLeft size={22} />
          </button>
        ) : (
          <span className="w-2" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ink">{title}</h1>
        {right}
        {info && <InfoLink topic={info} />}
      </header>
      <div className={cx('space-y-3 px-4 pb-6 pt-1', className)}>{children}</div>
    </div>
  );
}

export function Section({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('rounded-2xl bg-white p-4 shadow-card', className)}>
      {(title || action) && (
        <div className="mb-2 flex items-center gap-2">
          {title && <h2 className="flex-1 text-sm font-semibold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function ListItem({ icon, label, sub, href, onClick, right, danger, testid, disabled }: { icon?: ReactNode; label: ReactNode; sub?: ReactNode; href?: string; onClick?: () => void; right?: ReactNode; danger?: boolean; testid?: string; disabled?: boolean }) {
  const body = (
    <>
      {icon && <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', danger ? 'bg-rose-50 text-rose-600' : 'bg-brand-soft text-brand')}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={cx('block text-sm font-medium', danger ? 'text-rose-700' : 'text-ink')}>{label}</span>
        {sub && <span className="block truncate text-xs text-ink-muted">{sub}</span>}
      </span>
      {right ?? <ChevronRight size={18} className="shrink-0 text-ink-faint" />}
    </>
  );
  const cls = cx('flex w-full items-center gap-3 px-1 py-3 text-left', disabled ? 'opacity-50' : 'hover:bg-surface-muted/60');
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
    <div className="absolute inset-0 z-[70] flex items-end bg-slate-900/40" onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" className="max-h-[88%] w-full overflow-y-auto rounded-t-3xl bg-white px-4 pb-6 pt-3 shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200" />
        {title && (
          <div className="mb-3 flex items-center">
            <h2 className="flex-1 text-base font-semibold text-ink">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-ink-muted hover:bg-surface-muted">
              <X size={18} />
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
          <span className="rounded-full bg-brand-soft p-3 text-brand">
            <LockKeyhole size={22} />
          </span>
          <div className="mt-2 text-base font-semibold text-ink">{title}</div>
        </div>
        <input type="password" autoFocus className={cx(inputCls, 'mt-4 text-center')} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" aria-label="Password" data-testid="password-input" autoComplete="current-password" />
        {err && <p className="mt-1 text-center text-xs text-rose-700">{err}</p>}
        <Button type="submit" size="lg" className="mt-4 w-full" data-testid="password-ok">
          {action}
        </Button>
      </form>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ inputs */

export function AmountInput({ value, onChange, currency = 'AED', autoFocus }: { value: string; onChange: (v: string) => void; currency?: string; autoFocus?: boolean }) {
  return (
    <div className="flex items-baseline justify-center gap-2 py-4">
      <span className="text-lg font-medium text-ink-muted">{currency}</span>
      <input
        inputMode="decimal"
        autoFocus={autoFocus}
        aria-label="Amount"
        className="w-44 bg-transparent text-center text-[40px] font-semibold tabular-nums text-ink outline-none"
        value={value}
        placeholder="0"
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
      />
    </div>
  );
}

export function Chips({ values, onPick }: { values: number[]; onPick: (v: number) => void }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {values.map((v) => (
        <button key={v} type="button" onClick={() => onPick(v)} className="rounded-full bg-surface-muted px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-brand-soft">
          {v.toLocaleString('en-US')}
        </button>
      ))}
    </div>
  );
}

export function Row({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <dt className="text-ink-muted">{k}</dt>
      <dd className="text-right font-medium text-ink">{v}</dd>
    </div>
  );
}

export function Result({ tone, title, text, children, testid }: { tone: 'good' | 'wait' | 'bad'; title: ReactNode; text?: ReactNode; children?: ReactNode; testid?: string }) {
  const Icon = tone === 'good' ? CheckCircle2 : tone === 'wait' ? Clock : XCircle;
  return (
    <div className="flex flex-col items-center px-2 pb-2 pt-6 text-center">
      <span className={cx('rounded-full p-3', tone === 'good' ? 'bg-emerald-50 text-emerald-600' : tone === 'wait' ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600')}>
        <Icon size={40} />
      </span>
      <h2 className="mt-3 text-xl font-semibold text-ink" data-testid={testid}>
        {title}
      </h2>
      {text && <p className="mt-1 max-w-xs text-sm text-ink-muted">{text}</p>}
      {children}
    </div>
  );
}

export function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex items-center justify-center gap-1.5 py-1" aria-label={`Step ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx('h-1.5 rounded-full transition-all', i === current ? 'w-6 bg-brand' : i < current ? 'w-1.5 bg-brand' : 'w-1.5 bg-slate-300')} />
      ))}
    </div>
  );
}

export function newIdemKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1e4)}`;
}

/* ------------------------------------------------------------------ transactions */

const ICONS: Record<string, ReactNode> = {
  in: <ArrowDownLeft size={18} />,
  out: <ArrowUpRight size={18} />,
  none: <Repeat size={18} />,
};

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

/** Short local date-time, e.g. “12 Oct, 18:00”. */
export function when(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

export function TxnRow({ t, walletId }: { t: Transaction; walletId: string }) {
  const { dir, title } = txnView(t, walletId);
  const card = t.kind === 'visa_purchase' || t.kind === 'card_fee';
  const muted = ['failed', 'declined', 'cancelled', 'reversed'].includes(t.status);
  return (
    <Link href={`/tx/${t.id}`} className="flex items-center gap-3 py-3" data-testid="txn-row">
      <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', dir === 'in' ? 'bg-emerald-50 text-emerald-700' : 'bg-surface-muted text-ink')}>{card ? <CreditCard size={18} /> : ICONS[dir]}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{title}</span>
        <span className="block truncate text-xs text-ink-muted">
          {when(t.createdAt)} · {t.customerStatus}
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
    <span className={cx('shrink-0 text-right text-sm font-semibold tabular-nums', muted ? 'text-ink-faint line-through' : dir === 'in' ? 'text-emerald-700' : 'text-ink', className)}>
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

/** Eye button: asks for the password, then shows balances for 60 seconds. */
export function BalanceLock({ className, light }: { className?: string; light?: boolean }) {
  const { balancesVisible, unlockBalances, lockBalances } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => (balancesVisible ? lockBalances() : setOpen(true))}
        className={cx('rounded-full p-1.5', light ? 'text-white/85 hover:bg-white/10' : 'text-ink-muted hover:bg-surface-muted', className)}
        aria-label={balancesVisible ? 'Hide balance' : 'Show balance'}
        data-testid="balance-toggle"
      >
        {balancesVisible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
      <PasswordSheet open={open} onClose={() => setOpen(false)} onOk={() => unlockBalances(DEMO_PASSWORD)} title="Show balance" action="Show balance" />
    </>
  );
}
