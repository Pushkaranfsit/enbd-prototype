'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useDemo } from '@wallet/core/store';
import { useSession } from '@/components/session';
import { IconTile, Screen, when } from '@/components/ui';

export default function NotificationsPage() {
  const { state } = useDemo();
  const { customer } = useSession();
  const list = state.notifications.filter((n) => n.customerId === customer?.id).reverse();
  return (
    <Screen title="Notifications" back="/home">
      <section className="surface px-4 py-1">
        {list.length ? (
          <div className="divide-y divide-slate-100">
            {list.map((n) => (
              <Link key={n.id} href={n.txnId ? `/tx/${n.txnId}` : '#'} className="-mx-2 flex items-start gap-3 rounded-2xl px-2 py-3 transition hover:bg-slate-50">
                <IconTile size={40}>
                  <Bell size={17} />
                </IconTile>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="flex-1 text-sm font-semibold text-ink">{n.title}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-ink-faint">{when(n.at)}</span>
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{n.body}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center py-10 text-center">
            <IconTile tone="slate" size={52}>
              <Bell size={22} />
            </IconTile>
            <p className="mt-3 text-sm text-ink-muted">No notifications</p>
          </div>
        )}
      </section>
    </Screen>
  );
}
