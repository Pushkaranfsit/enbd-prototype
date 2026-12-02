'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { cardsForWallet, fmtDateTime, fmtMoney, formatIban, USE_CASE_LABEL, walletSummary, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, KV, StatusBadge, ToolButton } from '@wallet/core/ui';
import { kycTone } from '@/components/format';
import { Pii, RecordGate, usePiiReveal } from '@/components/records';
import { PageHeader, Stat, Table, Td, TxLink, UcChips } from '@/components/ui';

export default function WalletDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useDemo();
  const w = state.wallets[decodeURIComponent(id)];
  if (!w) return <p className="text-sm text-ink-muted">No wallet with that ID.</p>;
  return (
    <RecordGate id={w.id} kind="Wallet" related={[w.customerId]}>
      <WalletRecord walletId={w.id} />
    </RecordGate>
  );
}

function WalletRecord({ walletId }: { walletId: string }) {
  const { state, rawState } = useDemo();
  const pii = usePiiReveal('Wallet', walletId);
  const [uc, setUc] = useState('all');
  const [q, setQ] = useState('');
  const w = state.wallets[walletId];
  const rw = rawState.wallets[walletId];
  const s = walletSummary(state, w.id);
  const all = walletTransactions(state, w.id);
  const txns = all.filter((t) => (uc === 'all' || t.useCase === uc) && (!q.trim() || t.id.toUpperCase().includes(q.trim().toUpperCase())));
  return (
    <div>
      <PageHeader
        title={<span className="font-mono">{w.id}</span>}
        parent={{ label: 'Investigate', href: '/investigate' }}
        subtitle={
          <span>
            Wallet of customer <TxLink id={w.customerId} /> · VIBAN <Pii masked={formatIban(w.viban)} raw={formatIban(rw.viban)} revealed={pii.revealed} mono />
          </span>
        }
        info="investigate"
        actions={
          <>
            {pii.button}
            <Link href="/investigate">
              <Button size="sm" variant="secondary">
                Investigate
              </Button>
            </Link>
          </>
        }
      />
      {pii.modal}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ledger balance (2100 sub-ledger)" value={fmtMoney(s.ledger)} />
        <Stat label="Available" value={fmtMoney(s.available)} />
        <Stat label="Holds" value={fmtMoney(s.holds)} />
        <Stat label="Pending incoming" value={fmtMoney(s.pendingIn)} />
      </div>
      <Card className="mt-4" title="Status" actions={<ToolButton k="onb.wallet" size="xs" />}>
        <dl className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
          <KV k="Wallet status">
            <Badge tone={kycTone(w.status)}>{w.status}</Badge>
          </KV>
          <KV k="VIBAN status">
            <Badge tone={kycTone(w.vibanStatus)}>{w.vibanStatus}</Badge>
          </KV>
          <KV k="Can receive">{w.canReceive ? 'Yes' : 'No'}</KV>
          <KV k="Opened">{fmtDateTime(w.createdAt)}</KV>
          <KV k="Cards">
            <span className="flex flex-wrap gap-2">
              {cardsForWallet(state, w.id).map((c) => (
                <Link key={c.id} href={`/cards/${c.id}`} className="font-mono text-[12px] text-brand-accent hover:underline" data-testid={`wallet-card-${c.id}`}>
                  {c.id} · •••• {c.last4} ({c.status})
                </Link>
              ))}
            </span>
          </KV>
        </dl>
      </Card>
      <div className="mb-2 mt-6 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold">Transactions</h2>
        <UcChips value={uc} onChange={setUc} include={['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6']} counts={Object.fromEntries(['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6'].map((u) => [u, all.filter((t) => u === 'all' || t.useCase === u).length]))} />
        <input className="h-8 rounded-lg border border-surface-line px-2 text-xs" placeholder="Transaction ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter by transaction ID" />
      </div>
      <Table head={['Transaction ID', 'Use case', 'Amount', 'Status', 'Customer sees', 'Created']} minWidth={760}>
        {txns.map((t) => (
          <tr key={t.id}>
            <Td>
              <Link href={`/transactions/${t.id}`} className="font-mono text-[12px] text-brand-accent hover:underline">
                {t.id}
              </Link>
            </Td>
            <Td>{USE_CASE_LABEL[t.useCase]}</Td>
            <Td className="whitespace-nowrap tabular-nums">{fmtMoney(t.amount, t.currency)}</Td>
            <Td>
              <StatusBadge status={t.status} />
            </Td>
            <Td>{t.customerStatus}</Td>
            <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(t.createdAt)}</Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
