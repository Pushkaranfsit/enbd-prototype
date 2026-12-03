'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { walletTransactions, type Transaction } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { BalanceLock, groupByDay, Screen, TxnRow, txnView } from '@/components/ui';

type Filter = 'all' | 'card' | 'in' | 'out';
const FILTERS: Array<[Filter, string]> = [
  ['all', 'All'],
  ['card', 'Card'],
  ['in', 'Money in'],
  ['out', 'Money out'],
];

function ActivityInner() {
  const { state } = useDemo();
  const { wallet } = useSession();
  const params = useSearchParams();
  const [f, setF] = useState<Filter>((params.get('f') as Filter) || 'all');
  if (!wallet) return null;
  const match = (t: Transaction) => {
    if (f === 'all') return true;
    if (f === 'card') return ['visa_purchase', 'visa_refund', 'card_fee'].includes(t.kind);
    return txnView(t, wallet.id).dir === f;
  };
  const list = walletTransactions(state, wallet.id).filter((t) => t.kind !== 'visa_fee' && match(t));
  return (
    <Screen title="Activity" back="/home" info="activity" right={<BalanceLock />}>
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4">
        <div className="inline-flex gap-1 rounded-full border border-slate-200/70 bg-white/80 p-1 shadow-[0_1px_2px_rgb(15,23,42,0.04)] backdrop-blur-md" role="group" aria-label="Filter">
          {FILTERS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={f === k}
              onClick={() => setF(k)}
              className={cx('shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition', f === k ? 'bg-brand text-white shadow-[0_4px_12px_-4px_rgb(var(--brand-primary)/0.6)]' : 'text-ink-muted hover:text-ink')}
              data-testid={`filter-${k}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        groupByDay(list).map((g) => (
          <section key={g.label} className="space-y-1.5">
            <h2 className="eyebrow px-1">{g.label}</h2>
            <div className="surface px-4 py-1">
              <div className="divide-y divide-slate-100">
                {g.items.map((t) => (
                  <TxnRow key={t.id} t={t} walletId={wallet.id} timeOnly />
                ))}
              </div>
            </div>
          </section>
        ))
      ) : (
        <section className="surface px-4">
          <p className="py-10 text-center text-sm text-ink-muted">Nothing here yet</p>
        </section>
      )}
    </Screen>
  );
}

export default function ActivityPage() {
  return (
    <Suspense>
      <ActivityInner />
    </Suspense>
  );
}
