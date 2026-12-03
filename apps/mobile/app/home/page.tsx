'use client';

import { ArrowUpRight, Bell, ChevronRight, CreditCard, Gift, History, Plus, QrCode, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { cardForWallet, fmtMoney, walletSummary, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx, useBrandTheme } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Balance, BalanceLock, BigBalance, groupByDay, IconTile, InfoLink, TxnRow } from '@/components/ui';

const ACTIONS = [
  { href: '/add-money', label: 'Add money', icon: Plus, testid: 'qa-add' },
  { href: '/send', label: 'Send', icon: ArrowUpRight, testid: 'qa-send' },
  { href: '/receive', label: 'Receive', icon: QrCode, testid: 'qa-receive' },
  { href: '/card', label: 'Card', icon: CreditCard, testid: 'qa-card' },
];


/** Latest items previewed on Home so the whole view fits a standard phone height; “See all” opens Activity. */
const RECENT_ON_HOME = 2;

export default function HomePage() {
  const { state } = useDemo();
  const { customer, wallet, balancesVisible } = useSession();
  const theme = useBrandTheme('mobile');
  if (!customer || !wallet) return null;
  const s = walletSummary(state, wallet.id);
  const unread = state.notifications.filter((n) => n.customerId === customer.id).length;
  const first = customer.name.split(' ')[0];
  const initials = customer.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  const cashbackTotal = Object.values(state.transactions)
    .filter((t) => t.kind === 'cashback' && t.walletId === wallet.id && t.status === 'completed')
    .reduce((n, t) => n + t.amount, 0);
  const recent = walletTransactions(state, wallet.id)
    .filter((t) => t.kind !== 'visa_fee')
    .slice(0, RECENT_ON_HOME);

  return (
    <div className="min-h-full w-full bg-[#F5F7FA]">
      {/* ---------------------------------------------------------- full-bleed curved header canopy */}
      <section className="canopy noise w-full rounded-b-[32px] px-4 pb-4 pt-2.5" aria-label="Wallet overview">
        <span className="pointer-events-none absolute -right-24 -top-28 -z-10 h-72 w-72 rounded-full border border-white/[0.07]" aria-hidden />
        <span className="pointer-events-none absolute -right-12 -top-16 -z-10 h-48 w-48 rounded-full border border-white/[0.07]" aria-hidden />

        {/* top bar */}
        <header className="flex items-center gap-2.5">
          <Link href="/profile" aria-label="Profile" className="shrink-0 rounded-full bg-white/25 p-[2px] transition active:scale-95">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-bold text-brand">{initials}</span>
          </Link>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-xs text-white/75">{theme.mobileAppName}</div>
            <div className="truncate text-lg font-semibold tracking-tight text-white">Hi, {first}</div>
          </div>
          <Link href="/activity" aria-label="Activity" className={ICON_BTN} data-testid="open-activity">
            <History size={18} />
          </Link>
          <Link href="/notifications" aria-label="Notifications" className={cx(ICON_BTN, 'relative')}>
            <Bell size={18} />
            {unread > 0 && (
              <span className="absolute right-2 top-2 flex h-2 w-2" aria-hidden>
                <span className="animate-soft-ping absolute inset-0 rounded-full bg-amber-400" />
                <span className="relative h-2 w-2 rounded-full bg-amber-400 ring-2 ring-brand" />
              </span>
            )}
          </Link>
          <InfoLink topic="balance" light />
        </header>

        {/* primary balance */}
        <div className="mt-5 flex items-center gap-1.5">
          <span className="text-sm text-white/80">Available balance</span>
          <BalanceLock light className="!h-8 !w-8" />
        </div>
        <div className="mt-2 text-white">
          <BigBalance v={s.available} currency={wallet.currency} size="md" testid="balance-available" />
        </div>

        {/* sub-balances — no IBAN here (it lives in UC2 bank transfer) */}
        <dl className="mt-4 grid grid-cols-3 gap-4">
          <Metric label="Total" v={s.ledger} testid="balance-total" />
          <Metric label="On hold" v={s.holds} testid="balance-holds" flag={s.holds > 0} />
          <Metric label="Pending" v={s.pendingIn} testid="balance-pending" flag={s.pendingIn > 0} />
        </dl>

        {/* quick actions */}
        <nav aria-label="Quick actions" className="mt-5 grid grid-cols-4 gap-2">
          {ACTIONS.map((a) => (
            <Link key={a.href} href={a.href} className="group flex flex-col items-center gap-2" data-testid={a.testid}>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/15 text-white shadow-[inset_0_1px_0_rgb(255,255,255,0.15)] backdrop-blur-sm transition duration-150 group-hover:bg-white/25 group-active:scale-95">
                <a.icon size={22} strokeWidth={2.1} />
              </span>
              <span className="text-xs font-medium text-white/95">{a.label}</span>
            </Link>
          ))}
        </nav>
      </section>

      <div className="mt-4 space-y-3 px-4">
        <Link
          href="/cashback"
          className="relative isolate flex items-center gap-3 overflow-hidden rounded-3xl border border-white/30 bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-4 text-white shadow-[0_12px_28px_-14px_rgb(234,88,12,0.7)] transition active:scale-[0.99]"
          data-testid="qa-UC4"
        >
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/40 bg-white/25 shadow-[inset_0_1px_0_rgb(255,255,255,0.5)]">
            <Gift size={24} />
            <Sparkles size={14} className="absolute -right-1 -top-1 text-yellow-100" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold tracking-tight">Cashback</span>
            <span className="block text-xs font-medium tabular-nums text-white/90">{balancesVisible ? `${fmtMoney(cashbackTotal)} earned` : 'See your rewards'}</span>
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
            <ChevronRight size={18} />
          </span>
          <span className="pointer-events-none absolute -bottom-10 -right-6 -z-10 h-28 w-28 rounded-full bg-white/15" aria-hidden />
        </Link>

        <CardPeek />

        <section className="surface px-4 pb-0.5 pt-3.5" aria-label="Recent activity">
          <div className="flex items-center">
            <h2 className="eyebrow flex-1">Recent activity</h2>
            <Link href="/activity" className="text-xs font-semibold text-brand hover:underline">
              See all
            </Link>
          </div>
          {recent.length ? (
            groupByDay(recent).map((g) => (
              <div key={g.label}>
                <div className="pt-2 text-[11px] font-semibold text-ink-faint">{g.label}</div>
                <div className="divide-y divide-slate-100">
                  {g.items.map((t) => (
                    <TxnRow key={t.id} t={t} walletId={wallet.id} timeOnly />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="py-8 text-center text-sm text-ink-muted">Nothing here yet</p>
          )}
        </section>
      </div>
    </div>
  );
}

const ICON_BTN = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95';

function Metric({ label, v, testid, flag }: { label: string; v: number; testid: string; flag?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-white/65">
        {flag && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden />}
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold leading-tight text-white [overflow-wrap:anywhere]">
        <Balance v={v} testid={testid} />
      </dd>
    </div>
  );
}

function CardPeek() {
  const { state } = useDemo();
  const { wallet } = useSession();
  if (!wallet) return null;
  const card = cardForWallet(state, wallet.id);
  if (!card) return null;
  const ok = card.status === 'active';
  return (
    <Link href="/card" className="surface flex items-center gap-3 p-4 transition active:scale-[0.99]">
      <span className="hero-surface flex h-11 w-[68px] shrink-0 items-end justify-end rounded-xl p-1.5 text-[10px] font-black italic">Visa</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium tabular-nums text-ink">Visa •••• {card.last4}</span>
        <span className={cx('mt-0.5 flex items-center gap-1.5 text-xs', ok ? 'text-ink-muted' : 'font-medium text-amber-700')}>
          <span className={cx('h-1.5 w-1.5 rounded-full', ok ? 'bg-emerald-500' : 'bg-amber-500')} aria-hidden />
          {ok ? (card.tokens.length ? 'Ready · in phone wallet' : 'Ready to use') : card.status === 'frozen' ? 'Frozen' : 'Blocked'}
        </span>
      </span>
      <IconTile tone="slate" size={40} className="!h-8 !w-8 !rounded-full">
        <ChevronRight size={16} />
      </IconTile>
    </Link>
  );
}
