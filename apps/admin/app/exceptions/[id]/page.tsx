'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EXCEPTION_DEFS, fmtDateTime, fmtMoney, USE_CASE_LABEL, type Command } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, Card, ExceptionStatusBadge, inputCls, KV, Modal, SeverityBadge, StatusBadge, Timeline, useToast } from '@wallet/core/ui';
import { DisputePanel } from '@/components/cards/DisputePanel';
import { ProposalCard } from '@/components/ProposalCard';
import { ProposalForm } from '@/components/ProposalForm';
import { useAdmin } from '@/components/session';
import { PageHeader, TxLink } from '@/components/ui';

export default function ExceptionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [proposing, setProposing] = useState(false);
  const exc = state.exceptions[decodeURIComponent(id)];
  const def = exc ? EXCEPTION_DEFS[exc.type] : undefined;
  const [retry, setRetry] = useState(def?.retryOutcomes?.[0]?.value ?? '');
  if (!exc || !def) return <p className="text-sm text-ink-muted">Exception not found.</p>;
  const txn = exc.txnId ? state.transactions[exc.txnId] : undefined;
  const proposals = exc.proposalIds.map((p) => state.proposals[p]).filter(Boolean);
  const resolved = exc.status === 'resolved';
  const run = (cmd: Command, ok: string) => {
    const r = dispatch(cmd, admin.actor);
    toast(r.ok ? (r.message ?? ok) : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
    if (r.ok) setNote('');
  };
  const action = (a: 'investigate' | 'escalate' | 'resolve' | 'retry_status_query' | 'match', ok: string, result?: string) => run({ type: 'EXCEPTION_ACTION', exceptionId: exc.id, action: a, note: note || undefined, result }, ok);
  const hasOpenProposal = proposals.some((p) => ['pending_checker', 'resubmitted', 'draft'].includes(p.status));
  const canWork = admin.can('exception.work');
  return (
    <div>
      <PageHeader
        title={
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="truncate">{exc.title}</span> <SeverityBadge s={exc.severity} /> <ExceptionStatusBadge s={exc.status} />
          </span>
        }
        parent={{ label: 'Exception Queue', href: '/exceptions' }}
        subtitle={
          <span>
            <span className="font-mono">{exc.id}</span> · {USE_CASE_LABEL[exc.useCase]} · raised {fmtDateTime(exc.createdAt)}
          </span>
        }
        info={exc.type === 'card_dispute' ? 'cards' : 'exceptions'}
        actions={
          <Link href="/exceptions">
            <Button size="sm" variant="secondary">
              Exception queue
            </Button>
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Details">
          <dl>
            <KV k="Type">{exc.type.replace(/_/g, ' ')}</KV>
            <KV k="Severity">
              <SeverityBadge s={exc.severity} />
            </KV>
            <KV k="Amount">{fmtMoney(exc.amount, exc.currency)}</KV>
            <KV k="Reference">
              <span className="font-mono text-xs">{exc.reference}</span>
            </KV>
            <KV k="Business date">{exc.businessDate}</KV>
            <KV k="Related transaction">
              <TxLink id={exc.txnId} /> {txn && <span className="text-xs text-ink-muted">({txn.customerStatus})</span>}
            </KV>
            {exc.account && (
              <KV k="Account">
                <Link className="text-brand-accent hover:underline" href={`/accounts/${exc.account}`}>
                  {exc.account}
                </Link>
              </KV>
            )}
            <KV k="Owner">{exc.owner ?? 'Unassigned'}</KV>
            <KV k="Money impact">{exc.moneyImpact ? 'Yes — maker-checker required for adjustments' : 'No'}</KV>
            {exc.awaiting && (
              <KV k="Assumption">
                <AwaitingTag compact />
              </KV>
            )}
          </dl>
        </Card>
        <Card title="Likely cause and recommended action">
          <p className="text-sm">{exc.likelyCause}</p>
          <p className="mt-3 rounded-lg bg-brand-soft/60 p-2.5 text-sm text-ink">
            <strong>Recommended:</strong> {exc.recommendedAction}
          </p>
          <h4 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-faint">Evidence</h4>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {exc.evidence.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
            {!exc.evidence.length && <li className="text-ink-muted">None recorded.</li>}
          </ul>
          {exc.resolution && (
            <p className="mt-3 rounded-lg bg-emerald-50 p-2.5 text-sm text-emerald-900">
              <strong>Resolution:</strong> {exc.resolution}
            </p>
          )}
        </Card>
        {exc.data.disputeId ? (
          <DisputePanel disputeId={String(exc.data.disputeId)} />
        ) : (
        <Card title="Actions">
          {resolved ? (
            <p className="text-sm text-ink-muted">Resolved — no further actions.</p>
          ) : (
            <div className="space-y-2">
              <input className={inputCls} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="secondary" disabled={!canWork} onClick={() => action('investigate', 'Assigned to you')} data-testid="exc-investigate">
                  Investigate
                </Button>
                <Button size="sm" variant="secondary" disabled={!canWork} onClick={() => action('escalate', 'Escalated')}>
                  Escalate
                </Button>
              </div>
              {def.retryOutcomes && (
                <div className="rounded-lg border border-surface-line p-2">
                  <div className="mb-1 text-[11px] font-medium text-ink-muted">Retry status query — simulated response</div>
                  <div className="flex gap-2">
                    <select className={inputCls + ' h-9 py-1 text-xs'} value={retry} onChange={(e) => setRetry(e.target.value)}>
                      {def.retryOutcomes.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <Button size="sm" disabled={!canWork} onClick={() => action('retry_status_query', 'Status query processed', retry)} data-testid="exc-retry">
                      Retry
                    </Button>
                  </div>
                </div>
              )}
              {exc.type === 'p2p_review' && txn && (
                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" variant="success" disabled={!admin.can('p2p.review')} onClick={() => run({ type: 'UC6_REVIEW', txnId: txn.id, decision: 'release' }, 'Released and posted (no bank movement)')}>
                    Release transfer
                  </Button>
                  <Button size="sm" variant="danger" disabled={!admin.can('p2p.review')} onClick={() => run({ type: 'UC6_REVIEW', txnId: txn.id, decision: 'reject' }, 'Rejected; hold released')}>
                    Reject transfer
                  </Button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="secondary" disabled={exc.moneyImpact ? !admin.can('proposal.create') : !canWork} onClick={() => (exc.moneyImpact ? setProposing(true) : action('match', 'Matched and closed'))}>
                  Match
                </Button>
                <Button size="sm" disabled={!admin.can('proposal.create') || hasOpenProposal} onClick={() => setProposing(true)} data-testid="exc-propose">
                  Propose adjustment
                </Button>
              </div>
              <Button size="sm" variant="success" className="w-full" disabled={!canWork} onClick={() => action('resolve', 'Resolved')} data-testid="exc-resolve">
                Resolve
              </Button>
              {hasOpenProposal && <p className="text-[11px] text-amber-800">A proposal is already open for this exception.</p>}
              {!canWork && !admin.can('proposal.create') && <p className="text-[11px] text-ink-muted">Read-only for {admin.role?.name ?? 'your role'}.</p>}
            </div>
          )}
        </Card>
        )}
      </div>

      {txn && (
        <Card className="mt-4" title={<span className="flex flex-wrap items-center gap-2">Transaction <StatusBadge status={txn.status} /></span>}>
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-muted">
            <span>
              <span className="font-mono text-ink">{txn.id}</span> · {USE_CASE_LABEL[txn.useCase]}
            </span>
            <span>Amount {fmtMoney(txn.amount, txn.currency)}</span>
            <span>Customer status: {txn.customerStatus}</span>
          </div>
          <Timeline txn={txn} compact />
        </Card>
      )}

      {!exc.data.disputeId && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold">Maker-checker proposals</h2>
          <div className="space-y-3">
            {proposals.map((p) => (
              <ProposalCard key={p.id} p={p} />
            ))}
            {!proposals.length && <p className="text-sm text-ink-muted">No proposals yet.</p>}
          </div>
        </>
      )}

      <Card className="mt-6" title="Resolution history">
        <ol className="space-y-2 text-xs">
          {exc.history.map((h, i) => (
            <li key={i}>
              <Badge tone="slate">{h.action}</Badge> {h.note}
              <span className="block text-ink-faint">
                {fmtDateTime(h.at)} · {h.actor}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <Modal open={proposing} onClose={() => setProposing(false)} title={`Maker — propose action for ${exc.id}`} wide>
        <ProposalForm exc={exc} onDone={() => setProposing(false)} />
      </Modal>
    </div>
  );
}
