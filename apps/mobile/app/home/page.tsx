'use client';

import { ArrowUpRight, Bell, ChevronRight, CreditCard, Gift, History, Plus, QrCode, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { cardForWallet, fmtMoney, walletSummary } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx, useBrandTheme } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Balance, BalanceLock, InfoLink } from '@/components/ui';

const ACTIONS = [
  { href: '/add-money', label: 'Add money', icon: Plus, testid: 'qa-add' },
  { href: '/send', label: 'Send', icon: ArrowUpRight, testid: 'qa-send' },
  { href: '/receive', label: 'Receive', icon: QrCode, testid: 'qa-receive' },
  { href: '/card', label: 'Card', icon: CreditCard, testid: 'qa-card' },
];

export default function HomePage() {
  const { state } = useDemo();
  const { customer, wallet, balancesVisible } = useSession();
  const theme = useBrandTheme('mobile');
  if (!customer || !wallet) return null;
  const s = walletSummary(state, wallet.id);
  const unread = state.notifications.filter((n) => n.customerId === customer.id).length;
  const first = customer.name.split(' ')[0];
  const cashbackTotal = Object.values(state.transactions)
    .filter((t) => t.kind === 'cashback' && t.walletId === wallet.id && t.status === 'completed')
    .reduce((n, t) => n + t.amount, 0);
  return (
    <div className="min-h-full">
      <div className="rounded-b-[28px] bg-gradient-to-br from-brand to-brand-navy px-4 pb-6 pt-3 text-white">
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1 pl-1 leading-tight">
            <div className="truncate text-[11px] text-white/65">{theme.mobileAppName}</div>
            <div className="truncate text-base font-semibold">Hi, {first}</div>
          </div>
          <Link href="/activity" aria-label="Activity" className="rounded-full p-2 hover:bg-white/10" data-testid="open-activity">
            <History size={21} />
          </Link>
          <Link href="/notifications" aria-label="Notifications" className="relative rounded-full p-2 hover:bg-white/10">
            <Bell size={21} />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />}
          </Link>
          <InfoLink topic="balance" light />
        </div>
        <div className="mt-6 flex items-center gap-1 px-1 text-sm text-white/75">
          Available balance
          <BalanceLock light />
        </div>
        <div className="px-1 text-[34px] font-semibold leading-tight">
          <Balance v={s.available} currency={wallet.currency} testid="balance-available" />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 px-1">
          <Mini label="Total" v={s.ledger} testid="balance-total" />
          <Mini label="On hold" v={s.holds} testid="balance-holds" />
          <Mini label="Pending" v={s.pendingIn} testid="balance-pending" />
        </div>
        <div className="mt-6 grid grid-cols-4 gap-2">
          {ACTIONS.map((a) => (
            <Link key={a.href} href={a.href} className="flex flex-col items-center gap-1.5" data-testid={a.testid}>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 transition hover:bg-white/25">
                <a.icon size={22} />
              </span>
              <span className="text-xs font-medium">{a.label}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="space-y-3 p-4">
        <Link href="/cashback" className="relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-4 text-white shadow-card" data-testid="qa-UC4">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/25 ring-1 ring-white/40">
            <Gift size={26} />
            <Sparkles size={14} className="absolute -right-1 -top-1 text-yellow-100" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">Cashback</span>
            <span className="block text-xs text-white/90">{balancesVisible ? `${fmtMoney(cashbackTotal)} earned` : 'See your rewards'}</span>
          </span>
          <ChevronRight size={20} />
          <span className="pointer-events-none absolute -bottom-8 -right-6 h-24 w-24 rounded-full bg-white/15" aria-hidden />
        </Link>
        <CardPeek />
      </div>
    </div>
  );
}

function Mini({ label, v, testid }: { label: string; v: number; testid: string }) {
  return (
    <div>
      <div className="text-[11px] text-white/65">{label}</div>
      <Balance v={v} className="text-[13px] font-medium" testid={testid} />
    </div>
  );
}

function CardPeek() {
  const { state } = useDemo();
  const { wallet } = useSession();
  if (!wallet) return null;
  const card = cardForWallet(state, wallet.id);
  if (!card) return null;
  return (
    <Link href="/card" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card">
      <span className="flex h-10 w-14 items-center justify-center rounded-lg bg-gradient-to-br from-brand-navy to-brand-accent text-[10px] font-semibold text-white">Visa</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">Visa •••• {card.last4}</span>
        <span className={cx('block text-xs', card.status === 'active' ? 'text-ink-muted' : 'text-amber-700')}>{card.status === 'active' ? (card.tokens.length ? 'Ready · in phone wallet' : 'Ready to use') : card.status === 'frozen' ? 'Frozen' : 'Blocked'}</span>
      </span>
      <ChevronRight size={18} className="text-ink-faint" />
    </Link>
  );
}
