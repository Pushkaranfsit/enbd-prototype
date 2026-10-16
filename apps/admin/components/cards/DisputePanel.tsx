'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DISPUTE_REASON_LABEL, DISPUTE_STATUS_LABEL, fmtDateTime, fmtMoney } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, cx, inputCls, useToast } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { TxLink } from '@/components/ui';

/** Card dispute maker-checker: maker proposes chargeback / decline, a different checker approves. */
export function DisputePanel({ disputeId }: { disputeId: string }) {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [decision, setDecision] = useState<'chargeback' | 'decline'>('chargeback');
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const d = state.disputes[disputeId];
  if (!d) return null;
  const run = (ok: string, cmd: Parameters<typeof dispatch>[0]) => {
    const r = dispatch(cmd, admin.actor);
    toast(r.ok ? ok : (r.message ?? 'Not permitted'), r.ok ? 'success' : 'error');
    if (r.ok) {
      setNote('');
      setComment('');
    }
  };
  const own = d.proposal?.byId === admin.user.id;
  return (
    <Card title={<span className="flex items-center gap-2">Dispute {d.id} <Badge tone={d.status === 'won' ? 'green' : ['declined', 'lost'].includes(d.status) ? 'slate' : 'amber'}>{DISPUTE_STATUS_LABEL[d.status]}</Badge></span>} className="xl:col-span-1" >
      <dl className="space-y-1.5 text-sm">
        <Row k="Payment" v={<TxLink id={d.txnId} />} />
        <Row k="Card" v={d.cardId ? <Link className="font-mono text-[12px] text-brand-accent" href={`/cards/${d.cardId}`}>{d.cardId}</Link> : '—'} />
        <Row k="Amount" v={fmtMoney(d.amount, d.currency)} />
        <Row k="Reason" v={DISPUTE_REASON_LABEL[d.reason]} />
        <Row k="Raised" v={fmtDateTime(d.raisedAt)} />
      </dl>

      {d.status === 'submitted' && (
        <div className="mt-4 space-y-2" data-testid="dispute-maker">
          <div className="grid grid-cols-2 gap-2">
            {(['chargeback', 'decline'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setDecision(k)} className={cx('rounded-lg border px-3 py-2 text-sm', decision === k ? 'border-brand bg-brand-soft/50 font-medium' : 'border-surface-line')}>
                {k === 'chargeback' ? 'Raise chargeback' : 'Decline'}
              </button>
            ))}
          </div>
          <textarea className={cx(inputCls, 'h-16')} placeholder="Note for the checker" value={note} onChange={(e) => setNote(e.target.value)} data-testid="dispute-note" />
          <Button className="w-full" disabled={!admin.can('dispute.review') || !note.trim()} onClick={() => run('Sent for approval', { type: 'DISPUTE_PROPOSE', disputeId: d.id, decision, note })} data-testid="dispute-propose">
            Send for approval
          </Button>
        </div>
      )}

      {d.status === 'pending_checker' && d.proposal && (
        <div className="mt-4 space-y-2" data-testid="dispute-checker">
          <div className="rounded-lg bg-surface-muted p-2.5 text-sm">
            <div className="font-medium">{d.proposal.decision === 'chargeback' ? 'Raise chargeback' : 'Decline'}</div>
            <div className="text-xs text-ink-muted">
              {d.proposal.by} · {fmtDateTime(d.proposal.at)}
            </div>
            <p className="mt-1 text-xs">{d.proposal.note}</p>
          </div>
          <input className={inputCls} placeholder="Comment" value={comment} onChange={(e) => setComment(e.target.value)} data-testid="dispute-comment" />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!admin.can('dispute.approve') || own} onClick={() => run('Sent back to maker', { type: 'DISPUTE_DECIDE', disputeId: d.id, approve: false, comment: comment || 'Sent back' })}>
              Send back
            </Button>
            <Button variant="success" disabled={!admin.can('dispute.approve') || own} onClick={() => run('Approved', { type: 'DISPUTE_DECIDE', disputeId: d.id, approve: true, comment: comment || 'Approved' })} data-testid="dispute-approve">
              Approve
            </Button>
          </div>
          {own && <p className="text-[11px] text-ink-muted">You proposed this — another checker must approve.</p>}
        </div>
      )}

      {d.status === 'chargeback_raised' && <p className="mt-4 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">Waiting for the Visa outcome.</p>}

      <ol className="mt-4 space-y-1.5 border-t border-surface-line pt-3 text-xs">
        {d.history.map((h, i) => (
          <li key={i}>
            <span className="font-medium">{h.action}</span> · {h.by}
            <span className="block text-ink-faint">{fmtDateTime(h.at)}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-ink-muted">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}
