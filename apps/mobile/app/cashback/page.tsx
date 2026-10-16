'use client';

import { Coffee, Dumbbell, Gift, ShoppingBasket, Sparkles, Tv } from 'lucide-react';
import Link from 'next/link';
import { walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Balance, BalanceLock, Screen, Section, when } from '@/components/ui';

const OFFERS = [
  { name: 'Groceries', icon: ShoppingBasket },
  { name: 'Cafés', icon: Coffee },
  { name: 'Electronics', icon: Tv },
  { name: 'Fitness', icon: Dumbbell },
];

const STATE: Record<string, [string, string]> = {
  pending: ['Pending', 'text-amber-700'],
  available: ['Added', 'text-emerald-700'],
  cancelled: ['Cancelled', 'text-ink-faint'],
  clawed_back: ['Reversed', 'text-ink-faint'],
  not_eligible: ['Not eligible', 'text-ink-faint'],
};

export default function CashbackPage() {
  const { state } = useDemo();
  const { wallet } = useSession();
  if (!wallet) return null;
  const list = walletTransactions(state, wallet.id).filter((t) => t.kind === 'cashback');
  const pending = list.filter((t) => t.meta.cashbackState === 'pending').reduce((s, t) => s + t.amount - Number(t.meta.cancelled ?? 0), 0);
  const earned = list.filter((t) => t.meta.cashbackState === 'available').reduce((s, t) => s + t.amount, 0);
  return (
    <Screen title="Rewards" info="cashback" right={<BalanceLock />}>
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-5 text-white shadow-card">
        <div className="flex items-center gap-2 text-sm text-white/90">
          <Gift size={18} /> Cashback earned
        </div>
        <div className="mt-1 text-3xl font-semibold">
          <Balance v={earned} testid="cashback-earned" />
        </div>
        <div className="mt-1 text-xs text-white/90">
          Pending <Balance v={pending} testid="cashback-pending" />
        </div>
        <Sparkles size={80} className="absolute -bottom-4 -right-3 text-white/20" />
      </div>

      <Section title={`Earn ${state.config.cashbackRatePct}% back with your card`}>
        <div className="grid grid-cols-4 gap-2">
          {OFFERS.map((o) => (
            <div key={o.name} className="flex flex-col items-center gap-1.5 rounded-xl bg-surface-muted py-3 text-center">
              <o.icon size={22} className="text-orange-500" />
              <span className="text-[11px] font-medium text-ink">{o.name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="History" className="!pb-1">
        <div className="divide-y divide-surface-line">
          {list.map((t) => {
            const [label, cls] = STATE[String(t.meta.cashbackState)] ?? [t.customerStatus, 'text-ink-muted'];
            return (
              <Link key={t.id} href={`/tx/${t.id}`} className="flex items-center gap-3 py-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-50 text-orange-500">
                  <Gift size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{String(t.meta.merchant)}</span>
                  <span className="block text-xs text-ink-muted">{when(t.createdAt)}</span>
                </span>
                <span className="text-right">
                  <Balance v={t.amount} className="block text-sm font-semibold" />
                  <span className={cx('block text-[11px] font-medium', cls)}>{label}</span>
                </span>
              </Link>
            );
          })}
          {!list.length && <p className="py-6 text-center text-sm text-ink-muted">Pay with your card to start earning</p>}
        </div>
      </Section>
    </Screen>
  );
}
