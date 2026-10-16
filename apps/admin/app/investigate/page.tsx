'use client';

import { KeyRound, Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { fmtDateTime, fmtMoney, USE_CASE_LABEL, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, Card, cx, inputCls, StatusBadge } from '@wallet/core/ui';
import { resolveRecordId, useAdmin } from '@/components/session';
import { PageHeader, Table, Td, UcChips } from '@/components/ui';

function InvestigateInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const [id, setId] = useState(sp.get('id') ?? '');
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('');
  const [ownerOpen, setOwnerOpen] = useState<{ customerId: string; walletId?: string } | null>(null);
  const [uc, setUc] = useState('all');
  const [txq, setTxq] = useState('');

  const open = (e: FormEvent) => {
    e.preventDefault();
    const hit = resolveRecordId(state, id);
    dispatch({ type: 'RECORD_LOOKUP', query: id.trim(), found: hit?.id }, admin.actor);
    if (!hit) {
      setError('No record has exactly that ID. Check the ID and try again — partial matches are not shown.');
      return;
    }
    setError('');
    if (hit.kind !== 'Exception') {
      const unlock = [hit.id];
      if (hit.kind === 'Customer') {
        const c = state.customers[hit.id];
        if (c?.walletId) unlock.push(c.walletId);
      }
      admin.unlock(unlock);
    }
    router.push(hit.href);
  };

  const openOwner = (e: FormEvent) => {
    e.preventDefault();
    const q = owner.trim().toUpperCase();
    const c = Object.values(state.customers).find((x) => x.id.toUpperCase() === q);
    const w = Object.values(state.wallets).find((x) => x.id.toUpperCase() === q);
    const customerId = c?.id ?? w?.customerId;
    dispatch({ type: 'RECORD_LOOKUP', query: owner.trim(), found: customerId }, admin.actor);
    if (!customerId) {
      setOwnerOpen(null);
      setError('No customer or wallet has exactly that ID.');
      return;
    }
    setError('');
    const walletId = state.customers[customerId]?.walletId;
    admin.unlock([customerId, ...(walletId ? [walletId] : [])]);
    setOwnerOpen({ customerId, walletId });
  };

  const txns = ownerOpen?.walletId
    ? walletTransactions(state, ownerOpen.walletId)
        .filter((t) => uc === 'all' || t.useCase === uc)
        .filter((t) => !txq.trim() || t.id.toUpperCase().includes(txq.trim().toUpperCase()))
    : [];
  const ucCounts = ownerOpen?.walletId ? Object.fromEntries(['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6'].map((u) => [u, walletTransactions(state, ownerOpen.walletId!).filter((t) => u === 'all' || t.useCase === u).length])) : undefined;

  return (
    <div>
      <PageHeader title="Investigate" info="investigate" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={<span className="flex items-center gap-2"><Search size={16} /> Open a record</span>}>
          <form onSubmit={open} className="space-y-2">
            <label className="block text-xs font-medium text-ink-muted" htmlFor="record-id">
              Transaction, wallet, customer, card or exception ID
            </label>
            <div className="flex gap-2">
              <input id="record-id" className={cx(inputCls, 'h-11 font-mono')} value={id} onChange={(e) => setId(e.target.value)} placeholder="TXN-S058 · WAL-100001 · CUS-1004 · CRD-1001" autoFocus data-testid="investigate-id" />
              <Button type="submit" className="h-11" data-testid="investigate-open">
                <KeyRound size={14} /> Open record
              </Button>
            </div>
            {error && <p className="text-xs text-rose-700" data-testid="investigate-error">{error}</p>}
          </form>
        </Card>
        <Card title={<span className="flex items-center gap-2"><ShieldCheck size={16} /> A customer’s transactions by use case</span>}>
          <form onSubmit={openOwner} className="flex gap-2">
            <input className={cx(inputCls, 'h-11 font-mono')} value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Customer ID or wallet ID" aria-label="Customer ID or wallet ID" data-testid="owner-id" />
            <Button type="submit" variant="secondary" className="h-11" data-testid="owner-open">
              Show transactions
            </Button>
          </form>
        </Card>
      </div>

      {ownerOpen && (
        <Card
          className="mt-4"
          title={
            <span className="flex flex-wrap items-center gap-2">
              Transactions for <span className="font-mono">{ownerOpen.customerId}</span>
              {ownerOpen.walletId && <span className="font-mono text-ink-muted">· {ownerOpen.walletId}</span>}
            </span>
          }
          actions={
            <Link href={`/customers/${ownerOpen.customerId}`} className="text-xs font-medium text-brand-accent">
              Open customer record
            </Link>
          }
        >
          {!ownerOpen.walletId ? (
            <p className="text-sm text-ink-muted">This customer has no wallet yet.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-end gap-3">
                <UcChips value={uc} onChange={setUc} include={['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6']} counts={ucCounts} />
                <input className={cx(inputCls, 'h-9 max-w-[220px] py-1 text-xs')} placeholder="Transaction ID" value={txq} onChange={(e) => setTxq(e.target.value)} aria-label="Filter by transaction ID" data-testid="owner-txq" />
              </div>
              <Table head={['Transaction ID', 'Use case', 'Amount', 'Status', 'Customer sees', 'Created']} minWidth={760}>
                {txns.map((t) => (
                  <tr key={t.id}>
                    <Td>
                      <Link href={`/transactions/${t.id}`} className="font-mono text-[12px] text-brand-accent hover:underline" data-testid={`owner-tx-${t.id}`}>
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
              {!txns.length && <p className="mt-2 text-sm text-ink-muted">No transactions for this filter.</p>}
            </>
          )}
        </Card>
      )}


    </div>
  );
}

export default function InvestigatePage() {
  return (
    <Suspense fallback={null}>
      <InvestigateInner />
    </Suspense>
  );
}
