'use client';

import { CircleHelp, LogOut, ReceiptText, ShieldCheck, Landmark } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { formatIban } from '@wallet/core';
import { useSession } from '@/components/session';
import { ListItem, Screen, Section } from '@/components/ui';

export default function ProfilePage() {
  const session = useSession();
  const router = useRouter();
  const c = session.customer;
  const w = session.wallet;
  if (!c || !w) return null;
  return (
    <Screen title="Profile">
      <Section>
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-lg font-semibold text-brand">
            {c.name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </span>
          <div className="min-w-0">
            <div className="font-semibold">{c.name}</div>
            <div className="truncate text-xs text-ink-muted">{c.mobile}</div>
            <div className="truncate text-xs text-ink-muted">{c.email}</div>
          </div>
        </div>
      </Section>
      <Section className="!py-1">
        <div className="divide-y divide-surface-line">
          <ListItem href="/add-money/bank" icon={<Landmark size={18} />} label="Account details" sub={formatIban(w.viban)} />
          <ListItem href="/help?t=fees" icon={<ReceiptText size={18} />} label="Fees and limits" />
          <ListItem href="/help?t=security" icon={<ShieldCheck size={18} />} label="Security" />
          <ListItem href="/help" icon={<CircleHelp size={18} />} label="Help & info" testid="open-help" />
        </div>
      </Section>
      <Section className="!py-1">
        <ListItem
          icon={<LogOut size={18} />}
          label="Sign out"
          danger
          right={<span />}
          testid="sign-out"
          onClick={() => {
            session.setCustomerId(null);
            router.push('/');
          }}
        />
      </Section>
    </Screen>
  );
}
