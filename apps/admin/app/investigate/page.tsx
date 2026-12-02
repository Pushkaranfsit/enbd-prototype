'use client';

import { ArrowRight, Clock, ListFilter, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { fmtDateTime, fmtMoney, USE_CASE_LABEL, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, cx, ExceptionStatusBadge, inputCls, SeverityBadge, StatusBadge } from '@wallet/core/ui';
import { DataProtectionNote } from '@/components/records';
import { resolveRecordId, useAdmin } from '@/components/session';
import { PageHeader, Panel, Table, Td, UcChips } from '@/components/ui';

function InvestigateInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const queryId = sp.get('id') ?? '';

  const [id, setId] = useState(queryId);
  const [recordError, setRecordError] = useState('');
  const [owner, setOwner] = useState('');
  const [ownerError, setOwnerError] = useState('');
  const [ownerOpen, setOwnerOpen] = useState<{ customerId: string; walletId?: string } | null>(null);
  const [uc, setUc] = useState('all');
  const [txq, setTxq] = useState('');

  useEffect(() => {
    setId(queryId);
    setRecordError('');
  }, [queryId]);

  const open = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = id.trim();
    if (!trimmed) {
      setRecordError('Enter a transaction, wallet, customer, card, or exception ID.');
      return;
    }
    const hit = resolveRecordId(state, trimmed);
    dispatch({ type: 'RECORD_LOOKUP', query: trimmed, found: hit?.id }, admin.actor);
    if (!hit) {
      setRecordError('No record has exactly that ID. Check the ID and try again — partial matches are not shown.');
      return;
    }
    setRecordError('');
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
    const trimmed = owner.trim();
    if (!trimmed) {
      setOwnerOpen(null);
      setOwnerError('Enter a customer ID or wallet ID.');
      return;
    }
    const q = trimmed.toUpperCase();
    const c = Object.values(state.customers).find((x) => x.id.toUpperCase() === q);
    const w = Object.values(state.wallets).find((x) => x.id.toUpperCase() === q);
    const customerId = c?.id ?? w?.customerId;
    dispatch({ type: 'RECORD_LOOKUP', query: trimmed, found: customerId }, admin.actor);
    if (!customerId) {
      setOwnerOpen(null);
      setOwnerError('No customer or wallet has exactly that ID.');
      return;
    }
    setOwnerError('');
    setUc('all');
    setTxq('');
    const walletId = state.customers[customerId]?.walletId;
    admin.unlock([customerId, ...(walletId ? [walletId] : [])]);
    setOwnerOpen({ customerId, walletId });
  };

  const allWalletTxns = useMemo(
    () => (ownerOpen?.walletId ? walletTransactions(state, ownerOpen.walletId) : []),
    [state, ownerOpen],
  );

  const txns = useMemo(
    () =>
      allWalletTxns
        .filter((t) => uc === 'all' || t.useCase === uc)
        .filter((t) => !txq.trim() || t.id.toUpperCase().includes(txq.trim().toUpperCase())),
    [allWalletTxns, uc, txq],
  );

  const ucCounts = useMemo(
    () =>
      ownerOpen?.walletId
        ? Object.fromEntries(
            ['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6'].map((u) => [
              u,
              allWalletTxns.filter((t) => u === 'all' || t.useCase === u).length,
            ]),
          )
        : undefined,
    [ownerOpen, allWalletTxns],
  );

  const recentLookups = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ id: string; kind: string; href: string; at: string; unlocked: boolean }> = [];
    for (let i = state.audit.length - 1; i >= 0; i -= 1) {
      const entry = state.audit[i];
      if (entry.surface !== 'admin' || entry.entity !== 'Lookup' || entry.action !== 'Record opened by ID') continue;
      if (entry.actor !== admin.actor.name || !entry.entityId || entry.entityId === '-') continue;
      if (seen.has(entry.entityId)) continue;
      const hit = resolveRecordId(state, entry.entityId);
      if (!hit) continue;
      seen.add(hit.id);
      const unlocked = hit.kind === 'Exception' || admin.isUnlocked(hit.id);
      items.push({
        id: hit.id,
        kind: hit.kind,
        href: unlocked ? hit.href : `/investigate?id=${encodeURIComponent(hit.id)}`,
        at: entry.at,
        unlocked,
      });
      if (items.length >= 8) break;
    }
    return items;
  }, [state, admin]);

  const assignedInvestigations = useMemo(
    () =>
      Object.values(state.exceptions)
        .filter((e) => e.owner === admin.actor.name && e.status !== 'resolved')
        .map((e) => ({
          exc: e,
          updatedAt: e.history[e.history.length - 1]?.at ?? e.createdAt,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [state.exceptions, admin.actor.name],
  );

  const showAssigned = admin.can('exception.work') || assignedInvestigations.length > 0;
  const hasTxFilter = uc !== 'all' || Boolean(txq.trim());

  return (
    <div>
      <PageHeader title="Investigate" info="investigate" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Search size={15} className="text-slate-500" />
              <span>Open a record</span>
            </span>
          }
        >
          <form onSubmit={open} className="space-y-2">
            <label className="block text-xs font-medium text-ink-muted" htmlFor="record-id">
              Transaction, wallet, customer, card or exception ID
            </label>
            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
              <input
                id="record-id"
                className={cx(inputCls, 'h-10 min-w-0 flex-1 font-mono text-xs sm:text-sm')}
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                  if (recordError) setRecordError('');
                }}
                placeholder="TXN-S058 · WAL-100001 · CUS-1004 · CRD-1001 · EXC-101"
                autoFocus
                aria-invalid={Boolean(recordError)}
                aria-describedby={recordError ? 'investigate-error' : undefined}
                data-testid="investigate-id"
              />
              <Button
                type="submit"
                className="h-10 w-full shrink-0 whitespace-nowrap sm:w-auto lg:w-full xl:w-auto"
                data-testid="investigate-open"
              >
                Open record
                <ArrowRight size={14} />
              </Button>
            </div>
            {recordError && (
              <p id="investigate-error" role="alert" className="text-xs text-rose-700" data-testid="investigate-error">
                {recordError}
              </p>
            )}
          </form>
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <ListFilter size={15} className="text-slate-500" />
              <span>Customer transactions by use case</span>
            </span>
          }
        >
          <form onSubmit={openOwner} className="space-y-2">
            <label className="block text-xs font-medium text-ink-muted" htmlFor="owner-id">
              Customer or wallet ID
            </label>
            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
              <input
                id="owner-id"
                className={cx(inputCls, 'h-10 min-w-0 flex-1 font-mono text-xs sm:text-sm')}
                value={owner}
                onChange={(e) => {
                  setOwner(e.target.value);
                  if (ownerError) setOwnerError('');
                }}
                placeholder="CUS-1004 · WAL-100001"
                aria-label="Customer ID or wallet ID"
                aria-invalid={Boolean(ownerError)}
                aria-describedby={ownerError ? 'owner-error' : undefined}
                data-testid="owner-id"
              />
              <Button
                type="submit"
                variant="secondary"
                className="h-10 w-full shrink-0 whitespace-nowrap sm:w-auto lg:w-full xl:w-auto"
                data-testid="owner-open"
              >
                Show transactions
              </Button>
            </div>
            {ownerError && (
              <p id="owner-error" role="alert" className="text-xs text-rose-700" data-testid="owner-error">
                {ownerError}
              </p>
            )}
          </form>
        </Panel>
      </div>

      <DataProtectionNote className="mt-2.5" />

      {ownerOpen && (
        <Panel
          className="mt-4 h-auto"
          title={
            <span className="flex flex-wrap items-center gap-2">
              <span>Transactions for</span>
              <span className="font-mono">{ownerOpen.customerId}</span>
              {ownerOpen.walletId && <span className="font-mono text-ink-muted">· {ownerOpen.walletId}</span>}
            </span>
          }
          actions={
            <Link
              href={`/customers/${ownerOpen.customerId}`}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-brand-accent hover:underline"
            >
              Open customer record
              <ArrowRight size={12} />
            </Link>
          }
        >
          {!ownerOpen.walletId ? (
            <p className="text-sm text-ink-muted">This customer has no wallet yet.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <UcChips value={uc} onChange={setUc} include={['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6']} counts={ucCounts} />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className={cx(inputCls, 'h-9 w-48 py-1 font-mono text-xs')}
                    placeholder="Filter by TXN ID"
                    value={txq}
                    onChange={(e) => setTxq(e.target.value)}
                    aria-label="Filter by transaction ID"
                    data-testid="owner-txq"
                  />
                  {hasTxFilter && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-9 whitespace-nowrap"
                      onClick={() => {
                        setUc('all');
                        setTxq('');
                      }}
                    >
                      Clear
                    </Button>
                  )}
                  <span className="whitespace-nowrap text-xs tabular-nums text-ink-muted">
                    {txns.length} transaction(s)
                  </span>
                </div>
              </div>
              <Table
                head={['Transaction ID', 'Use case', { label: 'Amount', align: 'right' }, 'Status', 'Customer sees', 'Created']}
                minWidth={760}
              >
                {txns.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <Td>
                      <Link
                        href={`/transactions/${t.id}`}
                        className="font-mono text-[12px] text-brand-accent hover:underline"
                        data-testid={`owner-tx-${t.id}`}
                      >
                        {t.id}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">{USE_CASE_LABEL[t.useCase]}</Td>
                    <Td className="whitespace-nowrap text-right font-medium tabular-nums">{fmtMoney(t.amount, t.currency)}</Td>
                    <Td className="whitespace-nowrap">
                      <StatusBadge status={t.status} />
                    </Td>
                    <Td>{t.customerStatus}</Td>
                    <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(t.createdAt)}</Td>
                  </tr>
                ))}
              </Table>
              {!txns.length && <p className="mt-3 text-sm text-ink-muted">No transactions match this filter.</p>}
            </>
          )}
        </Panel>
      )}

      <div className={cx('mt-4 grid grid-cols-1 gap-4', showAssigned && 'lg:grid-cols-2')}>
        <Panel
          title="Recent lookups"
          subtitle="Records opened by you via exact-ID lookup"
          actions={
            admin.sees('audit') ? (
              <Link href="/audit" className="whitespace-nowrap text-xs font-medium text-brand-accent hover:underline">
                Audit trail
              </Link>
            ) : undefined
          }
        >
          {!recentLookups.length ? (
            <p className="text-xs leading-relaxed text-ink-muted">
              No records opened by you yet in this session. Enter an exact ID above to look up a transaction, wallet, customer, card, or exception.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentLookups.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <Badge tone="slate">{item.kind}</Badge>
                    <Link href={item.href} className="truncate font-mono font-medium text-brand-accent hover:underline">
                      {item.id}
                    </Link>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-ink-muted">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] tabular-nums">
                      <Clock size={11} aria-hidden />
                      {fmtDateTime(item.at)}
                    </span>
                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-ink hover:text-brand-accent hover:underline"
                    >
                      {item.unlocked ? 'Open' : 'Prefill ID'}
                      <ArrowRight size={11} />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {showAssigned && (
          <Panel
            title="Assigned investigations"
            subtitle="Unresolved exceptions claimed under your name"
            actions={
              admin.sees('exceptions') ? (
                <Link href="/exceptions" className="whitespace-nowrap text-xs font-medium text-brand-accent hover:underline">
                  Exception queue
                </Link>
              ) : undefined
            }
          >
            {!assignedInvestigations.length ? (
              <p className="text-xs leading-relaxed text-ink-muted">
                No exceptions are currently assigned to you.{' '}
                {admin.sees('exceptions') && (
                  <Link href="/exceptions" className="font-medium text-brand-accent hover:underline">
                    Open Exception Queue
                  </Link>
                )}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {assignedInvestigations.map(({ exc, updatedAt }) => (
                  <li key={exc.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/exceptions/${exc.id}`} className="font-mono font-medium text-brand-accent hover:underline">
                          {exc.id}
                        </Link>
                        <SeverityBadge s={exc.severity} />
                        <ExceptionStatusBadge s={exc.status} />
                      </div>
                      <p className="mt-0.5 truncate text-ink">{exc.title}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-ink-muted">
                      <span className="whitespace-nowrap text-[11px] tabular-nums">{fmtDateTime(updatedAt)}</span>
                      <Link
                        href={`/exceptions/${exc.id}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-ink hover:text-brand-accent hover:underline"
                      >
                        Open
                        <ArrowRight size={11} />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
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
