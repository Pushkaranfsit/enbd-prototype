'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { AccountsView } from '@/components/finance/Accounts';
import { LedgerView } from '@/components/finance/Ledger';
import { ReconciliationView } from '@/components/finance/Reconciliation';
import { SettlementsView } from '@/components/finance/Settlements';
import { AdminTabs, PageHeader } from '@/components/ui';

type Tab = 'recon' | 'safeguarding' | 'settlements' | 'ledger' | 'accounts';

const TABS: Array<{ id: Tab; label: string; tool: string; subtitle: string }> = [
  { id: 'recon', label: 'Reconciliation', tool: 'adm.recon.transactions', subtitle: 'A · transaction matching (incl. UC5 five-point match) · B · bank mirror' },
  { id: 'safeguarding', label: 'Safeguarding', tool: 'adm.recon.safeguarding', subtitle: 'C · safeguarding position and daily maker-checker sign-off' },
  { id: 'settlements', label: 'Settlements', tool: 'adm.settlements', subtitle: 'Client timings: acquirer T+1 · Visa T+1 / file T+2 / routing after T+2 · refunds · UC3 Pre-fund refill T+1' },
  { id: 'ledger', label: 'Ledger', tool: 'adm.ledger', subtitle: 'Wallet platform ledger — double-entry, append-only; corrections only by reversal or adjustment' },
  { id: 'accounts', label: 'Bank & settlement accounts', tool: 'adm.bank_accounts', subtitle: 'Bank-reported vs internal mirror for each client account' },
];

function FinanceInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const tab = (TABS.some((t) => t.id === sp.get('tab')) ? sp.get('tab') : 'recon') as Tab;
  const meta = TABS.find((t) => t.id === tab)!;
  return (
    <div>
      <PageHeader title="Finance & Recon" section={meta.label} info="finance" />
      <AdminTabs
        className="mb-2.5"
        variant="underline"
        value={tab}
        onChange={(t) => router.replace(`/finance?tab=${t}`)}
        tabs={TABS.map((t) => ({ id: t.id, label: t.label }))}
      />
      <p className="mb-3.5 text-xs text-ink-muted">{meta.subtitle}</p>
      {tab === 'recon' && <ReconciliationView key="recon" initialTab="transactions" />}
      {tab === 'safeguarding' && <ReconciliationView key="sg" initialTab="safeguarding" />}
      {tab === 'settlements' && <SettlementsView />}
      {tab === 'ledger' && <LedgerView />}
      {tab === 'accounts' && <AccountsView />}
    </div>
  );
}

export default function FinancePage() {
  return (
    <Suspense fallback={null}>
      <FinanceInner />
    </Suspense>
  );
}
