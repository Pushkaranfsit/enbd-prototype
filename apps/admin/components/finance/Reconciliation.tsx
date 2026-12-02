'use client';

import { AlertTriangle, Check, Clock, Minus, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { accountName, bankMirrorRecon, fivePoint, fmtDateTime, fmtMoney, safeguarding, transactionMatching, USE_CASE_LABEL, type BankMirrorRow, type MatchSource, type TxnMatchRow } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, cx, inputCls, Mono, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { AdminTabs, Panel, Stat, Table, Td, TxLink } from '@/components/ui';

type Tab = 'transactions' | 'uc5' | 'mirror' | 'safeguarding';
type TxnFilter = 'all' | 'exceptions' | 'timing' | 'not_due' | 'no_external' | 'matched';

const RESULT_PRIORITY: Record<TxnMatchRow['result'], number> = {
  Variance: 0,
  Unmatched: 1,
  'Timing difference': 2,
  'Not yet due': 3,
  'No external records': 4,
  Matched: 5,
};

const MIRROR_PRIORITY: Record<BankMirrorRow['status'], number> = {
  Unreconciled: 0,
  'Timing differences': 1,
  Reconciled: 2,
};

const RESULT_TONE: Record<string, 'green' | 'amber' | 'red' | 'orange' | 'slate'> = {
  Matched: 'green',
  'Timing difference': 'amber',
  Unmatched: 'red',
  Variance: 'orange',
  'Not yet due': 'slate',
  'No external records': 'slate',
};

function Point({ s }: { s: MatchSource }) {
  const tone =
    s.status === 'matched'
      ? 'bg-slate-50/80 text-ink ring-slate-200/80'
      : s.status === 'missing'
        ? 'bg-rose-50 text-rose-800 ring-rose-200'
        : s.status === 'variance'
          ? 'bg-orange-50 text-orange-800 ring-orange-200'
          : s.status === 'timing'
            ? 'bg-amber-50 text-amber-900 ring-amber-200'
            : 'bg-slate-50/50 text-slate-500 ring-slate-200/70';
  const icon =
    s.status === 'matched' ? (
      <Check size={12} className="shrink-0 text-emerald-600" aria-label="Matched" />
    ) : s.status === 'missing' ? (
      <X size={12} className="shrink-0 text-rose-600" aria-label="Missing" />
    ) : s.status === 'variance' ? (
      <AlertTriangle size={12} className="shrink-0 text-orange-600" aria-label="Variance" />
    ) : s.status === 'timing' ? (
      <Clock size={12} className="shrink-0 text-amber-600" aria-label="Timing" />
    ) : (
      <Minus size={12} className="shrink-0 text-slate-400" aria-label="Not due" />
    );
  return (
    <div className={cx('rounded-md px-2 py-1.5 text-[11px] ring-1 ring-inset', tone)}>
      <div className="flex items-center justify-between gap-2 font-medium">
        {icon}
        <span className="tabular-nums whitespace-nowrap">{s.amount === null ? '—' : fmtMoney(s.amount)}</span>
      </div>
      {s.note && <div className="mt-0.5 text-[10.5px] opacity-80">{s.note}</div>}
    </div>
  );
}

function ReconInner({ initialTab }: { initialTab?: Tab }) {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(initialTab ?? 'transactions');
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('all');
  const [comment, setComment] = useState('');
  const run = (kind: 'transactions' | 'uc5' | 'bank_mirror' | 'safeguarding') => {
    const r = dispatch({ type: 'RECON_RUN', kind }, admin.actor);
    toast(r.message ?? 'Run complete', r.ok ? 'success' : 'error');
  };
  const lastRun = (kind: string) => [...state.reconRuns].reverse().find((r) => r.kind === kind);

  const tmRaw = transactionMatching(state);
  const tmSorted = useMemo(
    () =>
      tmRaw
        .map((row, index) => ({ row, index }))
        .sort((a, b) => RESULT_PRIORITY[a.row.result] - RESULT_PRIORITY[b.row.result] || a.index - b.index)
        .map((x) => x.row),
    [tmRaw],
  );
  const tmCounts = useMemo(() => {
    let exceptions = 0;
    let timing = 0;
    let notDue = 0;
    let noExternal = 0;
    let matched = 0;
    for (const r of tmSorted) {
      if (r.result === 'Unmatched' || r.result === 'Variance') exceptions += 1;
      else if (r.result === 'Timing difference') timing += 1;
      else if (r.result === 'Not yet due') notDue += 1;
      else if (r.result === 'No external records') noExternal += 1;
      else if (r.result === 'Matched') matched += 1;
    }
    return { total: tmSorted.length, exceptions, timing, notDue, noExternal, matched };
  }, [tmSorted]);

  const tmFiltered = useMemo(() => {
    switch (txnFilter) {
      case 'exceptions':
        return tmSorted.filter((r) => r.result === 'Unmatched' || r.result === 'Variance');
      case 'timing':
        return tmSorted.filter((r) => r.result === 'Timing difference');
      case 'not_due':
        return tmSorted.filter((r) => r.result === 'Not yet due');
      case 'no_external':
        return tmSorted.filter((r) => r.result === 'No external records');
      case 'matched':
        return tmSorted.filter((r) => r.result === 'Matched');
      default:
        return tmSorted;
    }
  }, [tmSorted, txnFilter]);

  const uc5Raw = Object.values(state.transactions).filter((t) => t.kind === 'visa_purchase' && !['declined'].includes(t.status));
  const uc5MatchById = useMemo(() => new Map(tmRaw.map((r) => [r.txn.id, r.result])), [tmRaw]);
  const uc5Sorted = useMemo(
    () =>
      uc5Raw
        .map((t, index) => ({ t, index, rank: RESULT_PRIORITY[uc5MatchById.get(t.id) ?? 'Matched'] }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((x) => x.t),
    [uc5Raw, uc5MatchById],
  );

  const mirrorRaw = bankMirrorRecon(state);
  const mirrorSorted = useMemo(
    () =>
      mirrorRaw
        .map((row, index) => ({ row, index }))
        .sort((a, b) => MIRROR_PRIORITY[a.row.status] - MIRROR_PRIORITY[b.row.status] || a.index - b.index)
        .map((x) => x.row),
    [mirrorRaw],
  );

  const sg = safeguarding(state);
  const reviews = [...state.safeguardingReviews].reverse();

  const RunBar = ({ kind, tool, summaryText }: { kind: 'transactions' | 'uc5' | 'bank_mirror' | 'safeguarding'; tool: string; summaryText?: string }) => {
    const lr = lastRun(kind);
    return (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/85 bg-white p-3 text-xs shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <Button size="sm" onClick={() => run(kind)} disabled={!admin.can('recon.run')} data-testid={`run-${kind}`}>
          Run reconciliation
        </Button>
        <ToolButton k={tool} size="xs" />
        <span className="text-ink-muted">
          {lr ? `Last run ${fmtDateTime(lr.at)} by ${lr.actor}` : 'Not run yet in this session.'}
          {summaryText ? ` · ${summaryText}` : lr ? `: ${lr.summary}` : ''}
        </span>
      </div>
    );
  };

  const filterChips: Array<{ id: TxnFilter; label: string; count: number; tone: 'slate' | 'red' | 'amber' | 'green' }> = [
    { id: 'all', label: 'All', count: tmCounts.total, tone: 'slate' },
    { id: 'exceptions', label: 'Unmatched / Variance', count: tmCounts.exceptions, tone: 'red' },
    { id: 'timing', label: 'Timing', count: tmCounts.timing, tone: 'amber' },
    { id: 'not_due', label: 'Not yet due', count: tmCounts.notDue, tone: 'slate' },
    { id: 'no_external', label: 'No external records', count: tmCounts.noExternal, tone: 'slate' },
    { id: 'matched', label: 'Matched', count: tmCounts.matched, tone: 'green' },
  ];

  const liveTxSummary = `${tmCounts.total} transactions: ${tmCounts.exceptions} unmatched/variance, ${tmCounts.timing} timing, ${tmCounts.notDue} not yet due, ${tmCounts.noExternal} no external records, ${tmCounts.matched} matched`;
  const uc5ExceptionsCount = uc5Sorted.filter((t) => {
    const res = uc5MatchById.get(t.id);
    return res === 'Unmatched' || res === 'Variance';
  }).length;
  const uc5TimingCount = uc5Sorted.filter((t) => uc5MatchById.get(t.id) === 'Timing difference').length;
  const uc5NotDueCount = uc5Sorted.filter((t) => uc5MatchById.get(t.id) === 'Not yet due').length;
  const uc5MatchedCount = uc5Sorted.filter((t) => uc5MatchById.get(t.id) === 'Matched').length;
  const liveUc5Summary = `${uc5Sorted.length} purchases: ${uc5ExceptionsCount} unmatched/variance, ${uc5TimingCount} timing, ${uc5NotDueCount} not yet due, ${uc5MatchedCount} matched`;

  return (
    <div>
      {initialTab !== 'safeguarding' && (
        <AdminTabs
          variant="pills"
          className="mb-4"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'transactions', label: 'A · Transaction matching' },
            { id: 'uc5', label: 'A · UC5 five-point match' },
            { id: 'mirror', label: 'B · Bank mirror' },
            { id: 'safeguarding', label: 'C · Safeguarding' },
          ]}
        />
      )}

      {tab === 'transactions' && (
        <>
          <RunBar kind="transactions" tool="adm.recon.transactions" summaryText={liveTxSummary} />
          <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filter transactions by reconciliation status">
            {filterChips.map((chip) => {
              const active = txnFilter === chip.id;
              const activeCls =
                chip.tone === 'red'
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : chip.tone === 'amber'
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : chip.tone === 'green'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-brand bg-brand text-white';
              const idleCls =
                chip.tone === 'red' && chip.count > 0
                  ? 'border-rose-200 bg-rose-50/70 text-rose-800 hover:border-rose-300'
                  : chip.tone === 'amber' && chip.count > 0
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900 hover:border-amber-300'
                    : chip.tone === 'green'
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800 hover:border-emerald-300'
                      : 'border-slate-200 bg-white text-ink-muted hover:border-slate-300 hover:text-ink';
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTxnFilter((cur) => (cur === chip.id && chip.id !== 'all' ? 'all' : chip.id))}
                  data-recon-filter={chip.id}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-1',
                    active ? activeCls : idleCls,
                  )}
                >
                  <span className="tabular-nums font-semibold">{chip.count}</span>
                  <span>{chip.label}</span>
                </button>
              );
            })}
            {txnFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setTxnFilter('all')}
                className="ml-auto rounded-lg px-2.5 py-1.5 text-xs font-medium text-brand-accent transition-colors hover:bg-brand-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
              >
                Show all ({tmCounts.total})
              </button>
            )}
          </div>
          <Table
            head={[
              'Transaction',
              'Use case',
              { label: 'Ledger amount', align: 'right' },
              'Records compared (source · amount · reference · status)',
              'Result',
            ]}
            minWidth={1020}
          >
            {tmFiltered.map((r) => {
              const isExc = r.result === 'Unmatched' || r.result === 'Variance';
              const isTiming = r.result === 'Timing difference';
              return (
                <tr
                  key={r.txn.id}
                  className={cx(
                    'transition-colors',
                    isExc ? 'bg-rose-50/25 hover:bg-rose-50/45' : isTiming ? 'bg-amber-50/25 hover:bg-amber-50/45' : 'hover:bg-slate-50/80',
                  )}
                >
                  <Td className={cx('border-l-[3px]', isExc ? 'border-l-rose-500' : isTiming ? 'border-l-amber-400' : 'border-l-transparent')}>
                    <TxLink id={r.txn.id} />
                    <div className="mt-0.5 text-[11px] text-ink-muted">{r.txn.title}</div>
                  </Td>
                  <Td className="whitespace-nowrap">{USE_CASE_LABEL[r.txn.useCase]}</Td>
                  <Td className="whitespace-nowrap text-right font-medium tabular-nums">{fmtMoney(r.ledgerAmount, r.txn.currency)}</Td>
                  <Td>
                    <ul className="space-y-1">
                      {r.sources.map((s, i) => (
                        <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 gap-y-0.5 text-[11.5px]">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {s.status === 'matched' ? (
                              <span title="Matched" className="inline-flex shrink-0 items-center text-emerald-600">
                                <Check size={13} strokeWidth={2.5} aria-hidden />
                                <span className="sr-only">matched</span>
                              </span>
                            ) : s.status === 'not_due' ? (
                              <span title="Not yet due" className="inline-flex shrink-0 items-center text-slate-400">
                                <Clock size={12} aria-hidden />
                                <span className="sr-only">not due</span>
                              </span>
                            ) : s.status === 'n/a' ? (
                              <span title="Internal / N/A" className="inline-flex shrink-0 items-center text-slate-400">
                                <Minus size={12} aria-hidden />
                                <span className="sr-only">n/a</span>
                              </span>
                            ) : (
                              <Badge tone={s.status === 'missing' ? 'red' : s.status === 'variance' ? 'orange' : 'amber'}>{s.status}</Badge>
                            )}
                            <span className={cx('truncate', s.status === 'n/a' || s.status === 'not_due' ? 'text-ink-muted' : 'text-ink')}>{s.label}</span>
                          </span>
                          <span className="min-w-[84px] whitespace-nowrap text-right tabular-nums text-ink-muted">
                            {s.amount === null ? '—' : fmtMoney(s.amount, r.txn.currency)}
                          </span>
                          <Mono className="min-w-[80px] text-right text-[11px] text-ink-faint">{s.ref}</Mono>
                        </li>
                      ))}
                    </ul>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <Badge tone={RESULT_TONE[r.result]}>{r.result}</Badge>
                  </Td>
                </tr>
              );
            })}
          </Table>
          {!tmFiltered.length && <p className="mt-2 text-xs text-ink-muted">No transactions match this reconciliation status.</p>}
        </>
      )}

      {tab === 'uc5' && (
        <>
          <RunBar kind="uc5" tool="adm.recon.uc5" summaryText={liveUc5Summary} />
          <Table
            stickyFirstCol
            head={['Purchase', 'Route', '① Wallet platform ledger', '② Visa settlement file', '③ Issuer processor', '④ Visa Settlement account', '⑤ FAB (domestic) / international account']}
            minWidth={1200}
          >
            {uc5Sorted.map((t) => {
              const fp = fivePoint(state, t);
              return (
                <tr key={t.id} className="hover:bg-slate-50/80">
                  <Td>
                    <TxLink id={t.id} />
                    <div className="mt-0.5 text-[11px] text-ink-muted">
                      {t.title} · {t.customerStatus}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <Badge tone="blue">{String(t.meta.region)}</Badge>
                  </Td>
                  {fp.points.map((p, i) => (
                    <Td key={i}>
                      <Point s={p} />
                    </Td>
                  ))}
                </tr>
              );
            })}
          </Table>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-muted">
            Domestic/international rule, FAB ownership and data feed, international account identity and currencies are awaiting client confirmation. <AwaitingTag compact />
          </div>
        </>
      )}

      {tab === 'mirror' && (
        <>
          <RunBar kind="bank_mirror" tool="adm.recon.mirror" />
          <Table
            stickyFirstCol
            head={[
              'Account',
              { label: 'Bank-reported', align: 'right' },
              { label: 'Mirror', align: 'right' },
              { label: 'Variance', align: 'right' },
              'Missing / unmatched',
              'Duplicates',
              'Timing differences',
              'Wrong postings',
              'Status',
            ]}
            minWidth={1080}
          >
            {mirrorSorted.map((r) => (
              <tr key={r.code} className="hover:bg-slate-50/80">
                <Td>
                  <Link href={`/accounts/${r.code}`} className="font-medium text-brand-accent hover:underline">
                    {r.code} {r.name}
                  </Link>
                  <div className="text-[11px] text-ink-faint">{r.heldAt}</div>
                </Td>
                <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(r.bankBalance)}</Td>
                <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(r.mirrorBalance)}</Td>
                <Td className={cx('whitespace-nowrap text-right tabular-nums', r.variance && 'font-semibold text-rose-700')}>{fmtMoney(r.variance)}</Td>
                <Td>
                  {r.unmatchedBank.map((b) => (
                    <div key={b.id} className="text-[11px] text-rose-700">
                      Bank-only: {b.description} ({fmtMoney(b.amount, b.currency, { sign: true })})
                    </div>
                  ))}
                  {r.ledgerWithoutBank.map((j) => (
                    <div key={j.id} className="text-[11px] text-rose-700">
                      Ledger-only: {j.description}
                    </div>
                  ))}
                  {!r.unmatchedBank.length && !r.ledgerWithoutBank.length && <span className="text-ink-faint">—</span>}
                </Td>
                <Td className="whitespace-nowrap">{r.duplicates.length ? <span className="text-[11px]">{r.duplicates.length} ignored</span> : '—'}</Td>
                <Td>
                  {r.pending.map((m) => (
                    <div key={m.id} className="text-[11px] text-amber-800">
                      {m.description} ({fmtMoney(m.amount)})
                    </div>
                  ))}
                  {!r.pending.length && <span className="text-ink-faint">—</span>}
                </Td>
                <Td className="text-[11px]">{state.exceptions && Object.values(state.exceptions).some((e) => e.type === 'misrouted' && e.account === r.code && e.status !== 'resolved') ? 'Misrouted posting under investigation' : '—'}</Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={r.status === 'Reconciled' ? 'green' : r.status === 'Timing differences' ? 'amber' : 'red'}>{r.status}</Badge>
                </Td>
              </tr>
            ))}
          </Table>
        </>
      )}

      {tab === 'safeguarding' && (
        <>
          <RunBar kind="safeguarding" tool="adm.recon.safeguarding" />
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50 p-3 text-xs text-amber-900">
            <span>
              Accounts counted as safeguarded: <strong>{state.config.safeguardingAccounts.map((c) => `${c} ${accountName(c)}`).join(', ')}</strong> (default: Safeguard only). Pending liabilities added: <strong>{state.config.safeguardingPendingLiabilities.map((c) => `${c} ${accountName(c)}`).join(', ') || 'none'}</strong>.{' '}
              <AwaitingTag compact />
            </span>
            <Link href="/branding?tab=rules" className="ml-auto shrink-0 font-medium underline hover:text-amber-950">
              Change in Business rules
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Customer liabilities (2100)" value={fmtMoney(sg.liabilities)} hint={`${sg.walletCount} wallets`} />
            <Stat label="Requirement (liabilities + pending per policy)" value={fmtMoney(sg.requirement)} />
            <Stat label="Eligible safeguarded funds (bank-reported)" value={fmtMoney(sg.eligible)} />
            <Stat label="Surplus / (shortfall)" value={fmtMoney(sg.difference)} tone={sg.difference < 0 ? 'bad' : 'good'} hint={sg.status} tool="ops.safeguarding_shortfall" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel title="Calculation">
              <table className="w-full text-[13px]">
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 text-ink">Customer wallet liabilities</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{fmtMoney(sg.liabilities)}</td>
                  </tr>
                  {sg.pendingItems.map((p) => (
                    <tr key={p.code}>
                      <td className="py-2 text-ink">
                        + Pending liabilities: {p.code} {p.name}
                      </td>
                      <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{fmtMoney(p.amount)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-2 text-ink">= Safeguarding requirement</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{fmtMoney(sg.requirement)}</td>
                  </tr>
                  {sg.eligibleAccounts.map((a) => (
                    <tr key={a.code}>
                      <td className="py-2 text-ink">
                        Eligible funds: {a.code} {a.name} <span className="text-xs text-ink-muted">(bank-reported; mirror {fmtMoney(a.mirror)})</span>
                      </td>
                      <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{fmtMoney(a.bank)}</td>
                    </tr>
                  ))}
                  <tr className={cx('font-semibold', sg.difference < 0 ? 'text-rose-700' : 'text-emerald-700')}>
                    <td className="py-2">= Surplus / (shortfall)</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{fmtMoney(sg.difference)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 text-ink">Outstanding settlement items (net)</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{fmtMoney(sg.outstandingNet)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-medium text-ink">Projected position after outstanding items</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right font-medium tabular-nums">{fmtMoney(sg.projected)}</td>
                  </tr>
                </tbody>
              </table>
            </Panel>
            <Panel title="Outstanding settlement items" actions={<ToolButton k="ops.bank_unconfirmed" size="xs" />}>
              {sg.outstanding.length ? (
                <ul className="divide-y divide-slate-100 text-xs">
                  {sg.outstanding.map((o, i) => (
                    <li key={i} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
                      <span className="min-w-0 flex-1 text-ink">{o.label}</span>
                      {o.txnId && <TxLink id={o.txnId} />}
                      <span className={cx('whitespace-nowrap font-medium tabular-nums', o.amount < 0 ? 'text-ink' : 'text-emerald-700')}>{fmtMoney(o.amount, undefined, { sign: true })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-muted">None.</p>
              )}
              <h4 className="mb-1.5 mt-4 border-t border-slate-100 pt-3 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Approved adjustments affecting safeguarded accounts</h4>
              {sg.approvedAdjustments.length ? (
                <ul className="space-y-1 text-xs">
                  {sg.approvedAdjustments.map((j) => (
                    <li key={j.id}>
                      <Mono>{j.id}</Mono> {j.description}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-ink-muted">None.</p>
              )}
            </Panel>
          </div>
          <Panel className="mt-4 h-auto" title="Review and approval (maker-checker)" actions={<ToolButton k="adm.mc.approve" size="xs" />}>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[240px] flex-1">
                <span className="mb-1 block text-[11px] font-medium text-ink-muted">Comment</span>
                <input className={cx(inputCls, 'h-9 text-xs')} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentary on the position" />
              </label>
              <Button
                size="sm"
                className="h-9"
                disabled={!admin.can('safeguarding.prepare')}
                onClick={() => {
                  const r = dispatch({ type: 'SAFEGUARDING_REVIEW', action: 'prepare', comment: comment || sg.status }, admin.actor);
                  toast(r.ok ? 'Prepared and submitted for checker approval' : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
                  setComment('');
                }}
              >
                Prepare & submit (maker)
              </Button>
            </div>
            <ul className="mt-3 space-y-2.5">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-lg border border-slate-200/85 bg-slate-50/45 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Mono>{r.id}</Mono>
                      <Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>{r.status === 'pending_checker' ? 'Pending Checker Approval' : r.status}</Badge>
                      <span className="text-ink-muted">
                        {r.businessDate} · prepared by {r.preparedBy}
                        {r.approvedBy ? ` · decided by ${r.approvedBy}` : ''}
                      </span>
                    </div>
                    <span className="tabular-nums text-ink-muted">
                      Req {fmtMoney(r.snapshot.requirement)} · Eligible {fmtMoney(r.snapshot.eligible)} · Diff {fmtMoney(r.snapshot.difference)}
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-0.5 text-ink-muted">
                    {r.history.map((h, i) => (
                      <li key={i}>
                        {fmtDateTime(h.at)} · {h.by}: {h.action} {h.comment && `— ${h.comment}`}
                      </li>
                    ))}
                  </ul>
                  {r.status === 'pending_checker' && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="success"
                        disabled={!admin.can('safeguarding.approve')}
                        onClick={() => {
                          const x = dispatch({ type: 'SAFEGUARDING_REVIEW', reviewId: r.id, action: 'approve', comment: comment || 'Reviewed' }, admin.actor);
                          toast(x.ok ? 'Approved' : (x.message ?? 'Not allowed'), x.ok ? 'success' : 'error');
                        }}
                      >
                        Approve (checker)
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!admin.can('safeguarding.approve')}
                        onClick={() => {
                          const x = dispatch({ type: 'SAFEGUARDING_REVIEW', reviewId: r.id, action: 'reject', comment: comment || '' }, admin.actor);
                          toast(x.ok ? 'Rejected' : (x.message ?? 'Not allowed'), x.ok ? 'success' : 'error');
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}

export function ReconciliationView({ initialTab }: { initialTab?: Tab }) {
  return <ReconInner initialTab={initialTab} />;
}
