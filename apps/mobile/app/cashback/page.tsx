'use client';

import { Coffee, Dumbbell, Gift, ShoppingBasket, Sparkles, Tv } from 'lucide-react';
import Link from 'next/link';
import { walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { useSession } from '@/components/session';
import { Balance, BalanceLock, IconTile, Screen, Section, StatusPill, when, type Tone } from '@/components/ui';

const OFFERS = [
  { name: 'Groceries', icon: ShoppingBasket },
  { name: 'Cafés', icon: Coffee },
  { name: 'Electronics', icon: Tv },
  { name: 'Fitness', icon: Dumbbell },
];

const STATE: Record<string, [string, Tone]> = {
  pending: ['Pending', 'amber'],
  available: ['Added', 'green'],
  cancelled: ['Cancelled', 'slate'],
  clawed_back: ['Reversed', 'slate'],
  not_eligible: ['Not eligible', 'slate'],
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
      <div className="noise relative isolate overflow-hidden rounded-[28px] border border-white/30 bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-5 text-white shadow-[0_18px_40px_-18px_rgb(234,88,12,0.7)]">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-white/40 bg-white/25">
            <Gift size={15} />
          </span>
          Cashback earned
        </div>
        <div className="mt-3 text-[34px] font-bold leading-none tracking-tight">
          <Balance v={earned} testid="cashback-earned" />
        </div>
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-[11px] font-medium backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />
          Pending <Balance v={pending} className="font-semibold" testid="cashback-pending" />
        </div>
        <Sparkles size={96} className="absolute -bottom-5 -right-3 -z-10 text-white/20" />
      </div>

      <Section title={`Earn ${state.config.cashbackRatePct}% back with your card`}>
        <div className="grid grid-cols-4 gap-2">
          {OFFERS.map((o) => (
            <div key={o.name} className="flex flex-col items-center gap-2 text-center">
              <IconTile tone="orange" size={52}>
                <o.icon size={22} />
              </IconTile>
              <span className="text-[11px] font-semibold text-ink">{o.name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="History" className="!pb-1">
        <div className="divide-y divide-slate-100">
          {list.map((t) => {
            const [label, tone] = STATE[String(t.meta.cashbackState)] ?? [t.customerStatus, 'slate' as Tone];
            return (
              <Link key={t.id} href={`/tx/${t.id}`} className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-slate-50">
                <IconTile tone="orange" size={44}>
                  <Gift size={19} />
                </IconTile>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-ink">{String(t.meta.merchant)}</span>
                  <span className="block text-xs tabular-nums text-ink-muted">{when(t.createdAt)}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <Balance v={t.amount} className="block text-[15px] font-semibold" />
                  <StatusPill tone={tone} className="!px-2 !py-0.5 !text-[10px]">
                    {label}
                  </StatusPill>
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
