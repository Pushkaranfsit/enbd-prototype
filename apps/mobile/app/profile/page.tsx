'use client';

import { BadgeCheck, CircleHelp, LogOut, ReceiptText, ShieldCheck, Landmark } from 'lucide-react';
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
    <Screen title="Profile" info="security">
      <section className="hero-surface noise sheen rounded-[28px] p-5">
        <div className="flex items-center gap-3.5">
          <span className="rounded-full bg-gradient-to-br from-white/70 via-brand-teal to-brand-accent p-[2px]">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-brand-navy bg-white text-lg font-bold text-brand">
              {c.name
                .split(' ')
                .map((p) => p[0])
                .slice(0, 2)
                .join('')}
            </span>
          </span>
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold tracking-tight">{c.name}</div>
            <div className="truncate text-xs tabular-nums text-white/70">{c.mobile}</div>
            <div className="truncate text-xs text-white/70">{c.email}</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {c.uaePass.status === 'verified' && (
            <span className="glass-pill">
              <BadgeCheck size={13} className="text-emerald-300" /> UAE Pass verified
            </span>
          )}
          <span className="glass-pill font-mono tabular-nums">{w.id}</span>
        </div>
      </section>
      <h2 className="eyebrow px-1 pt-1">Account</h2>
      <Section className="!py-1">
        <div className="divide-y divide-slate-100">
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
