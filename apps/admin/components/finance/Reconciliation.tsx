'use client';

import Link from 'next/link';
import { useState } from 'react';
import { accountName, bankMirrorRecon, fivePoint, fmtDateTime, fmtMoney, safeguarding, transactionMatching, USE_CASE_LABEL, type MatchSource } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, Card, cx, inputCls, Mono, Tabs, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { Stat, Table, Td, TxLink } from '@/components/ui';

type Tab = 'transactions' | 'uc5' | 'mirror' | 'safeguarding';

const RESULT_TONE: Record<string, 'green' | 'amber' | 'red' | 'orange' | 'slate'> = {
  Matched: 'green',
  'Timing difference': 'amber',
  Unmatched: 'red',
  Variance: 'orange',
  'Not yet due': 'slate',
  'No external records': 'slate',
};

function Point({ s }: { s: MatchSource }) {
  const tone = s.status === 'matched' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : s.status === 'missing' ? 'bg-rose-50 text-rose-800 ring-rose-200' : s.status === 'variance' ? 'bg-orange-50 text-orange-800 ring-orange-200' : s.status === 'timing' ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-slate-50 text-slate-600 ring-slate-200';
  return (
    <div className={cx('rounded-md px-2 py-1 text-[11px] ring-1 ring-inset', tone)}>
      <div className="font-medium">{s.status === 'matched' ? '✓ ' : s.status === 'missing' ? '✗ ' : s.status === 'variance' ? '≠ ' : s.status === 'timing' ? '⏱ ' : '… '}{s.amount === null ? '—' : fmtMoney(s.amount)}</div>
      {s.note && <div className="opacity-80">{s.note}</div>}
    </div>
  );
}

function ReconInner({ initialTab }: { initialTab?: Tab }) {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(initialTab ?? 'transactions');
  const [comment, setComment] = useState('');
  const run = (kind: 'transactions' | 'uc5' | 'bank_mirror' | 'safeguarding') => {
    const r = dispatch({ type: 'RECON_RUN', kind }, admin.actor);
    toast(r.message ?? 'Run complete', r.ok ? 'success' : 'error');
  };
  const lastRun = (kind: string) => [...state.reconRuns].reverse().find((r) => r.kind === kind);
  const RunBar = ({ kind, tool }: { kind: 'transactions' | 'uc5' | 'bank_mirror' | 'safeguarding'; tool: string }) => {
    const lr = lastRun(kind);
    return (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-surface-line bg-white p-3 text-xs shadow-card">
        <Button size="sm" onClick={() => run(kind)} disabled={!admin.can('recon.run')} data-testid={`run-${kind}`}>
          Run reconciliation
        </Button>
        <ToolButton k={tool} size="xs" />
        <span className="text-ink-muted">{lr ? `Last run ${fmtDateTime(lr.at)} by ${lr.actor}: ${lr.summary}` : 'Not run yet in this session.'}</span>
      </div>
    );
  };

  const tm = transactionMatching(state);
  const uc5 = Object.values(state.transactions).filter((t) => t.kind === 'visa_purchase' && !['declined'].includes(t.status));
  const mirror = bankMirrorRecon(state);
  const sg = safeguarding(state);
  const reviews = [...state.safeguardingReviews].reverse();

  return (
    <div>

      <Tabs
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

      {tab === 'transactions' && (
        <>
          <RunBar kind="transactions" tool="adm.recon.transactions" />
          <Table head={['Transaction', 'Use case', 'Ledger amount', 'Records compared (source · amount · reference · status)', 'Result']} minWidth={1100}>
            {tm.map((r) => (
              <tr key={r.txn.id}>
                <Td>
                  <TxLink id={r.txn.id} />
                  <div className="text-[11px] text-ink-muted">{r.txn.title}</div>
                </Td>
                <Td>{USE_CASE_LABEL[r.txn.useCase]}</Td>
                <Td className="tabular-nums">{fmtMoney(r.ledgerAmount, r.txn.currency)}</Td>
                <Td>
                  <ul className="space-y-0.5">
                    {r.sources.map((s, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={s.status === 'matched' ? 'green' : s.status === 'missing' ? 'red' : s.status === 'variance' ? 'orange' : s.status === 'timing' ? 'amber' : 'slate'}>{s.status}</Badge>
                        <span>{s.label}</span>
                        <span className="tabular-nums text-ink-muted">{s.amount === null ? '' : fmtMoney(s.amount, r.txn.currency)}</span>
                        <Mono className="text-ink-faint">{s.ref}</Mono>
                      </li>
                    ))}
                  </ul>
                </Td>
                <Td>
                  <Badge tone={RESULT_TONE[r.result]}>{r.result}</Badge>
                </Td>
              </tr>
            ))}
          </Table>
        </>
      )}

      {tab === 'uc5' && (
        <>
          <RunBar kind="uc5" tool="adm.recon.uc5" />
          <Table head={['Purchase', 'Route', '① Wallet platform ledger', '② Visa settlement file', '③ Issuer processor', '④ Visa Settlement account', '⑤ FAB (domestic) / international account']} minWidth={1250}>
            {uc5.map((t) => {
              const fp = fivePoint(state, t);
              return (
                <tr key={t.id}>
                  <Td>
                    <TxLink id={t.id} />
                    <div className="text-[11px] text-ink-muted">
                      {t.title} · {t.customerStatus}
                    </div>
                  </Td>
                  <Td>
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
          <Table head={['Account', 'Bank-reported', 'Mirror', 'Variance', 'Missing / unmatched', 'Duplicates', 'Timing differences', 'Wrong postings', 'Status']} minWidth={1100}>
            {mirror.map((r) => (
              <tr key={r.code}>
                <Td>
                  <Link href={`/accounts/${r.code}`} className="font-medium text-brand-accent hover:underline">
                    {r.code} {r.name}
                  </Link>
                  <div className="text-[11px] text-ink-faint">{r.heldAt}</div>
                </Td>
                <Td className="tabular-nums">{fmtMoney(r.bankBalance)}</Td>
                <Td className="tabular-nums">{fmtMoney(r.mirrorBalance)}</Td>
                <Td className={cx('tabular-nums', r.variance && 'font-semibold text-rose-700')}>{fmtMoney(r.variance)}</Td>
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
                <Td>{r.duplicates.length ? <span className="text-[11px]">{r.duplicates.length} ignored</span> : '—'}</Td>
                <Td>
                  {r.pending.map((m) => (
                    <div key={m.id} className="text-[11px] text-amber-800">
                      {m.description} ({fmtMoney(m.amount)})
                    </div>
                  ))}
                  {!r.pending.length && <span className="text-ink-faint">—</span>}
                </Td>
                <Td className="text-[11px]">{state.exceptions && Object.values(state.exceptions).some((e) => e.type === 'misrouted' && e.account === r.code && e.status !== 'resolved') ? 'Misrouted posting under investigation' : '—'}</Td>
                <Td>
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
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Accounts counted as safeguarded: <strong>{state.config.safeguardingAccounts.map((c) => `${c} ${accountName(c)}`).join(', ')}</strong> (default: Safeguard only). Pending liabilities added: <strong>{state.config.safeguardingPendingLiabilities.map((c) => `${c} ${accountName(c)}`).join(', ') || 'none'}</strong>. <AwaitingTag compact />
            <Link href="/configuration" className="ml-auto font-medium underline">
              Change in Configuration
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Customer liabilities (2100)" value={fmtMoney(sg.liabilities)} hint={`${sg.walletCount} wallets`} />
            <Stat label="Requirement (liabilities + pending per policy)" value={fmtMoney(sg.requirement)} />
            <Stat label="Eligible safeguarded funds (bank-reported)" value={fmtMoney(sg.eligible)} />
            <Stat label="Surplus / (shortfall)" value={fmtMoney(sg.difference)} tone={sg.difference < 0 ? 'bad' : 'good'} hint={sg.status} tool="ops.safeguarding_shortfall" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card title="Calculation">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-surface-line">
                  <tr>
                    <td className="py-1.5">Customer wallet liabilities</td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(sg.liabilities)}</td>
                  </tr>
                  {sg.pendingItems.map((p) => (
                    <tr key={p.code}>
                      <td className="py-1.5">
                        + Pending liabilities: {p.code} {p.name}
                      </td>
                      <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(p.amount)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-1.5">= Safeguarding requirement</td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(sg.requirement)}</td>
                  </tr>
                  {sg.eligibleAccounts.map((a) => (
                    <tr key={a.code}>
                      <td className="py-1.5">
                        Eligible funds: {a.code} {a.name} (bank-reported; mirror {fmtMoney(a.mirror)})
                      </td>
                      <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(a.bank)}</td>
                    </tr>
                  ))}
                  <tr className={cx('font-semibold', sg.difference < 0 ? 'text-rose-700' : 'text-emerald-700')}>
                    <td className="py-1.5">= Surplus / (shortfall)</td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(sg.difference)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5">Outstanding settlement items (net)</td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(sg.outstandingNet)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5">Projected position after outstanding items</td>
                    <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums">{fmtMoney(sg.projected)}</td>
                  </tr>
                </tbody>
              </table>
            </Card>
            <Card title="Outstanding settlement items" actions={<ToolButton k="ops.bank_unconfirmed" size="xs" />}>
              {sg.outstanding.length ? (
                <ul className="space-y-1.5 text-xs">
                  {sg.outstanding.map((o, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="flex-1">{o.label}</span>
                      {o.txnId && <TxLink id={o.txnId} />}
                      <span className={cx('tabular-nums', o.amount < 0 ? 'text-ink' : 'text-emerald-700')}>{fmtMoney(o.amount, undefined, { sign: true })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-muted">None.</p>
              )}
              <h4 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-faint">Approved adjustments affecting safeguarded accounts</h4>
              {sg.approvedAdjustments.length ? (
                <ul className="text-xs">
                  {sg.approvedAdjustments.map((j) => (
                    <li key={j.id}>
                      <Mono>{j.id}</Mono> {j.description}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-ink-muted">None.</p>
              )}
            </Card>
          </div>
          <Card className="mt-4" title="Review and approval (maker-checker)" actions={<ToolButton k="adm.mc.approve" size="xs" />}>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[240px] flex-1">
                <span className="mb-1 block text-[11px] font-medium text-ink-muted">Comment</span>
                <input className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentary on the position" />
              </label>
              <Button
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
            <ul className="mt-3 space-y-2">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-lg border border-surface-line p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Mono>{r.id}</Mono>
                    <Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>{r.status === 'pending_checker' ? 'Pending Checker Approval' : r.status}</Badge>
                    <span>
                      {r.businessDate} · prepared by {r.preparedBy}
                      {r.approvedBy ? ` · decided by ${r.approvedBy}` : ''}
                    </span>
                    <span className="ml-auto tabular-nums">
                      Req {fmtMoney(r.snapshot.requirement)} · Eligible {fmtMoney(r.snapshot.eligible)} · Diff {fmtMoney(r.snapshot.difference)}
                    </span>
                  </div>
                  <ul className="mt-1 text-ink-muted">
                    {r.history.map((h, i) => (
                      <li key={i}>
                        {fmtDateTime(h.at)} · {h.by}: {h.action} {h.comment && `— ${h.comment}`}
                      </li>
                    ))}
                  </ul>
                  {r.status === 'pending_checker' && (
                    <div className="mt-2 flex gap-2">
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
          </Card>
        </>
      )}
    </div>
  );
}

export function ReconciliationView({ initialTab }: { initialTab?: Tab }) {
  return <ReconInner initialTab={initialTab} />;
}
