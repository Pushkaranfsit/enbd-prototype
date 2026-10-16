'use client';

import Link from 'next/link';
import { useDemo } from '@wallet/core/store';
import { useSession } from '@/components/session';
import { Screen, when } from '@/components/ui';

export default function NotificationsPage() {
  const { state } = useDemo();
  const { customer } = useSession();
  const list = state.notifications.filter((n) => n.customerId === customer?.id).reverse();
  return (
    <Screen title="Notifications" back="/home">
      <section className="rounded-2xl bg-white px-4 shadow-card">
        {list.length ? (
          list.map((n) => (
            <Link key={n.id} href={n.txnId ? `/tx/${n.txnId}` : '#'} className="block border-b border-surface-line py-3 last:border-0">
              <div className="flex items-baseline gap-2">
                <span className="flex-1 text-sm font-medium text-ink">{n.title}</span>
                <span className="text-[11px] text-ink-faint">{when(n.at)}</span>
              </div>
              <div className="text-xs text-ink-muted">{n.body}</div>
            </Link>
          ))
        ) : (
          <p className="py-8 text-center text-sm text-ink-muted">No notifications</p>
        )}
      </section>
    </Screen>
  );
}
