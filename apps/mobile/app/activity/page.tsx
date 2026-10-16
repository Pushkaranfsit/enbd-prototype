'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { walletTransactions, type Transaction } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { BalanceLock, Screen, TxnRow, txnView } from '@/components/ui';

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
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setF(k)} className={cx('shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium', f === k ? 'bg-brand text-white' : 'bg-white text-ink-muted shadow-card')} data-testid={`filter-${k}`}>
            {l}
          </button>
        ))}
      </div>
      <section className="rounded-2xl bg-white px-4 shadow-card">
        <div className="divide-y divide-surface-line">
          {list.map((t) => (
            <TxnRow key={t.id} t={t} walletId={wallet.id} />
          ))}
          {!list.length && <p className="py-8 text-center text-sm text-ink-muted">Nothing here yet</p>}
        </div>
      </section>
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
