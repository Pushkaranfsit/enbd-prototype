'use client';

import Link from 'next/link';
import { useState } from 'react';
import { accountName, approvalCapFor, CAP_META, CHANGE_KIND_LABEL, fmtAmount, fmtDateTime, fmtMoney, isChangeKind, type Proposal } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, cx, inputCls, Mono, Modal, ProposalStatusBadge, ToolButton, useToast } from '@wallet/core/ui';
import { ProposalForm } from './ProposalForm';
import { useAdmin } from './session';

export function ProposalCard({ p, showException }: { p: Proposal; showException?: boolean }) {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  const exc = p.exceptionId ? state.exceptions[p.exceptionId] : undefined;
  const pending = p.status === 'pending_checker' || p.status === 'resubmitted';
  const isMaker = admin.user.id === p.maker.id;
  const change = isChangeKind(p.kind);
  const cap = approvalCapFor(p.kind);
  const canDecide = admin.can(cap);
  const decide = (decision: 'approve' | 'reject') => {
    const r = dispatch({ type: 'PROPOSAL_DECIDE', proposalId: p.id, decision, comment }, admin.actor);
    toast(r.ok ? (change ? (r.message ?? (decision === 'approve' ? 'Approved' : 'Rejected')) : decision === 'approve' ? 'Approved — posted to the simulated ledger only' : 'Rejected — returned to maker') : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
    if (r.ok) setComment('');
  };
  return (
    <div className="rounded-xl border border-surface-line bg-white p-4 shadow-card" data-testid={`proposal-${p.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Mono className="text-ink-muted">{p.id}</Mono>
        <ProposalStatusBadge s={p.status} />
        <Badge tone={change ? 'violet' : 'slate'}>{change ? CHANGE_KIND_LABEL[p.kind as keyof typeof CHANGE_KIND_LABEL] : p.kind.replace('_', ' ')}</Badge>
        <span className="font-semibold">{p.title}</span>
        {!change && <span className="ml-auto text-lg font-semibold tabular-nums">{fmtMoney(p.amount, p.currency)}</span>}
        <ToolButton k={change ? (p.kind === 'access_change' ? 'adm.access' : p.kind === 'branding_change' ? 'adm.branding' : 'adm.config') : pending ? 'adm.mc.approve' : 'adm.mc.propose'} size="xs" className={change ? 'ml-auto' : undefined} />
      </div>
      {showException && exc && (
        <div className="mt-1 text-xs">
          Exception{' '}
          <Link href={`/exceptions/${exc.id}`} className="text-brand-accent hover:underline">
            {exc.id} — {exc.title}
          </Link>
        </div>
      )}
      <div className="mt-2 grid grid-cols-1 gap-3 text-xs lg:grid-cols-3">
        <div>
          <div className="font-semibold text-ink-muted">Reason</div>
          <div>{p.reason}</div>
          {!change && (
            <>
              <div className="mt-2 font-semibold text-ink-muted">Evidence</div>
              <div>{p.evidence || '—'}</div>
              <div className="mt-2 font-semibold text-ink-muted">References</div>
              <div className="font-mono">{p.refs.join(', ') || '—'}</div>
            </>
          )}
        </div>
        {change ? (
          <div>
            <div className="font-semibold text-ink-muted">Requested change</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {(p.target.summary ?? p.evidence).split(/ \| |; /).map((x, i) => (
                <li key={i} className="break-words">
                  {x}
                </li>
              ))}
            </ul>
            <div className="mt-2 text-ink-muted">No ledger impact. Applied only after a different approver signs off.</div>
          </div>
        ) : (
        <div>
          <div className="font-semibold text-ink-muted">Journal (simulated ledger)</div>
          <table className="mt-1 w-full">
            <tbody>
              {p.lines.map((l, i) => (
                <tr key={i}>
                  <td className="pr-1">{l.debit ? 'Dr' : 'Cr'}</td>
                  <td>
                    <Mono>{l.account}</Mono> {accountName(l.account)}
                    {l.sub ? ` · ${l.sub}` : ''}
                  </td>
                  <td className="text-right tabular-nums">{fmtAmount(l.debit || l.credit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {p.journalIds.length > 0 && <div className="mt-1 text-emerald-700">Posted: {p.journalIds.join(', ')}</div>}
          {exc && (
            <div className="mt-2 text-ink-muted">
              Reconciliation impact: resolves {exc.type.replace(/_/g, ' ')} ({fmtMoney(exc.amount, exc.currency)}); related account {exc.account ?? '—'}
            </div>
          )}
        </div>
        )}
        <div>
          <div className="font-semibold text-ink-muted">Maker / checker</div>
          <div>
            Maker: <strong>{p.maker.name}</strong>
          </div>
          <div>
            Checker: <strong>{p.checker?.name ?? '—'}</strong>
          </div>
          <div className="mt-2 font-semibold text-ink-muted">Status history</div>
          <ul className="space-y-0.5">
            {p.history.map((h, i) => (
              <li key={i}>
                {fmtDateTime(h.at)} · {h.by} · <strong>{h.status.replace('_', ' ')}</strong> — {h.note}
              </li>
            ))}
          </ul>
          {p.comments.length > 0 && (
            <>
              <div className="mt-2 font-semibold text-ink-muted">Comments</div>
              <ul>
                {p.comments.map((c, i) => (
                  <li key={i}>
                    {c.by} ({c.role}): {c.text}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      {pending && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-surface-line pt-3">
          <label className="min-w-[220px] flex-1">
            <span className="mb-1 block text-[11px] font-medium text-ink-muted">{change ? 'Approver' : 'Checker'} comment (required to reject)</span>
            <input className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} data-testid={`comment-${p.id}`} />
          </label>
          <Button variant="success" disabled={!canDecide} onClick={() => decide('approve')} data-testid={`approve-${p.id}`}>
            Approve
          </Button>
          <Button variant="danger" disabled={!canDecide} onClick={() => decide('reject')} data-testid={`reject-${p.id}`}>
            Reject
          </Button>
          <p className={cx('w-full text-[11px]', isMaker ? 'font-medium text-rose-700' : 'text-ink-muted')}>
            {isMaker
              ? 'You are the maker of this request — segregation of duties will block your approval (try it to see the audit entry).'
              : canDecide
                ? change
                  ? 'Approval applies the change immediately and is recorded in the audit trail.'
                  : 'Approval posts only to the simulated wallet platform ledger; no real money moves.'
                : `Your role cannot ${CAP_META[cap].verb}. Switch user in the header to a role that can.`}
          </p>
        </div>
      )}
      {!change && (p.status === 'rejected' || p.status === 'draft') && (
        <div className="mt-3 border-t border-surface-line pt-3">
          {isMaker ? (
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              {p.status === 'rejected' ? 'Revise and resubmit' : 'Edit draft'}
            </Button>
          ) : (
            <p className="text-[11px] text-ink-muted">Only the original maker ({p.maker.name}) can revise and resubmit.</p>
          )}
        </div>
      )}
      <Modal open={editing} onClose={() => setEditing(false)} title={`Revise ${p.id}`} wide>
        <ProposalForm exc={exc} existing={p} onDone={() => setEditing(false)} />
      </Modal>
    </div>
  );
}
