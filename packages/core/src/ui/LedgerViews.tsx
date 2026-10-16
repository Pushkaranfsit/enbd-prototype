'use client';

import { ArrowRight } from 'lucide-react';
import { accountName, endpointLabel } from '../engine/accounts';
import { fmtAmount, fmtDateTime } from '../engine/money';
import type { BankMovement, Hold, Journal, PendingPosting } from '../engine/types';
import { AwaitingTag, Badge, cx, Empty, Money, Mono } from './primitives';

const TYPE_TONE = { standard: 'green', reversal: 'violet', adjustment: 'blue', opening: 'slate' } as const;
const TYPE_LABEL = { standard: 'Posted', reversal: 'Posted · reversal', adjustment: 'Posted · adjustment', opening: 'Posted · opening' } as const;

export function JournalTable({ journals, compact, onTxnClick }: { journals: Journal[]; compact?: boolean; onTxnClick?: (txnId: string) => void }) {
  if (!journals.length) return <Empty>No posted journals.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-xs">
        <thead className="text-[11px] uppercase tracking-wide text-ink-faint">
          <tr className="border-b border-surface-line">
            <th className="py-2 pr-2 font-medium">Journal</th>
            {!compact && <th className="py-2 pr-2 font-medium">Transaction</th>}
            <th className="py-2 pr-2 font-medium">Account</th>
            <th className="py-2 pr-2 text-right font-medium">Debit</th>
            <th className="py-2 pr-2 text-right font-medium">Credit</th>
            <th className="py-2 pr-2 font-medium">Ccy</th>
            {!compact && <th className="py-2 pr-2 font-medium">Posted</th>}
            <th className="py-2 pr-2 font-medium">Status / refs</th>
          </tr>
        </thead>
        <tbody>
          {journals.map((j) =>
            j.lines.map((l, i) => (
              <tr key={`${j.id}-${i}`} className={cx('align-top', i === j.lines.length - 1 && 'border-b border-surface-line')}>
                <td className="py-1.5 pr-2">
                  {i === 0 && (
                    <div>
                      <Mono>{j.id}</Mono>
                      <div className="mt-0.5 max-w-[220px] text-[11px] text-ink-muted">{j.description}</div>
                    </div>
                  )}
                </td>
                {!compact && (
                  <td className="py-1.5 pr-2">
                    {i === 0 && j.txnId && (onTxnClick ? (
                      <button type="button" className="font-mono text-[12px] text-brand-accent hover:underline" onClick={() => onTxnClick(j.txnId!)}>
                        {j.txnId}
                      </button>
                    ) : (
                      <Mono>{j.txnId}</Mono>
                    ))}
                  </td>
                )}
                <td className="py-1.5 pr-2">
                  <span className={cx(l.credit > 0 && 'pl-4')}>
                    <Mono>{l.account}</Mono> {accountName(l.account)}
                  </span>
                  {l.sub && <span className="ml-1 text-[11px] text-ink-muted">· {l.sub}</span>}
                  {l.memo && <div className={cx('text-[11px] text-ink-faint', l.credit > 0 && 'pl-4')}>{l.memo}</div>}
                </td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{l.debit ? fmtAmount(l.debit) : ''}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{l.credit ? fmtAmount(l.credit) : ''}</td>
                <td className="py-1.5 pr-2">{j.currency}</td>
                {!compact && <td className="py-1.5 pr-2 whitespace-nowrap text-ink-muted">{i === 0 && fmtDateTime(j.postedAt)}</td>}
                <td className="py-1.5 pr-2">
                  {i === 0 && (
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={TYPE_TONE[j.type]}>{TYPE_LABEL[j.type]}</Badge>
                      {j.awaiting && <AwaitingTag compact />}
                      <span className="text-[11px] text-ink-muted">
                        Ref <Mono>{j.ref}</Mono>
                      </span>
                      {j.reversalOf && (
                        <span className="text-[11px] text-ink-muted">
                          Reverses <Mono>{j.reversalOf}</Mono>
                        </span>
                      )}
                      {j.adjustmentRef && (
                        <span className="text-[11px] text-ink-muted">
                          Adjustment <Mono>{j.adjustmentRef}</Mono>
                        </span>
                      )}
                      {j.bankMovementId && (
                        <span className="text-[11px] text-ink-muted">
                          Bank-confirmed <Mono>{j.bankMovementId}</Mono>
                        </span>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PendingTable({ items }: { items: PendingPosting[] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-2">
      {items.map((p) => (
        <div key={p.id} className={cx('rounded-lg border border-dashed p-2.5 text-xs', p.status === 'awaiting_confirmation' ? 'border-amber-300 bg-amber-50/50' : 'border-surface-line bg-surface-muted/50')}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={p.status === 'awaiting_confirmation' ? 'amber' : p.status === 'posted' ? 'green' : 'slate'}>
              {p.status === 'awaiting_confirmation' ? 'Pending — awaiting bank confirmation (not posted)' : p.status === 'posted' ? `Converted → ${p.journalId}` : 'Cancelled'}
            </Badge>
            <Mono>{p.id}</Mono>
            {p.awaiting && <AwaitingTag compact />}
          </div>
          <div className="mt-1 text-ink-muted">{p.description}</div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
            {p.lines.map((l, i) => (
              <span key={i}>
                {l.debit ? 'Dr' : 'Cr'} <Mono>{l.account}</Mono> {accountName(l.account)}
                {l.sub ? ` · ${l.sub}` : ''} {fmtAmount(l.debit || l.credit)}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function HoldTable({ holds }: { holds: Hold[] }) {
  if (!holds.length) return null;
  return (
    <div className="space-y-2">
      {holds.map((h) => (
        <div key={h.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-sky-300 bg-sky-50/50 p-2.5 text-xs">
          <Badge tone={h.status === 'active' ? 'blue' : 'slate'}>Hold (memo) · {h.status}</Badge>
          <Mono>{h.id}</Mono>
          <span>
            Wallet <Mono>{h.walletId}</Mono>
          </span>
          <Money v={h.amount} currency={h.currency} className="font-medium" />
          <span className="text-ink-muted">{h.kind === 'card_authorization' ? 'Card authorization' : 'P2P review'}</span>
          {h.note && <span className="text-ink-muted">— {h.note}</span>}
        </div>
      ))}
    </div>
  );
}

const MV_TONE = { requested: 'amber', confirmed: 'green', failed: 'red' } as const;
const MV_LABEL = { requested: 'Requested — no bank record yet', confirmed: 'Confirmed by bank record', failed: 'Failed' } as const;

export function MovementTable({ movements }: { movements: BankMovement[] }) {
  if (!movements.length) return <Empty>No bank movements.</Empty>;
  return (
    <div className="space-y-2">
      {movements.map((m) => (
        <div key={m.id} className="rounded-lg border border-surface-line p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={MV_TONE[m.status]}>{MV_LABEL[m.status]}</Badge>
            <Badge tone="slate">{m.timing}</Badge>
            {m.late && <Badge tone="orange">Late — timing difference</Badge>}
            {m.awaiting && <AwaitingTag compact />}
            <Mono className="text-ink-muted">{m.id}</Mono>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{endpointLabel(m.from)}</span>
            <ArrowRight size={14} className="text-ink-faint" />
            <span className="font-medium">{endpointLabel(m.to)}</span>
            <Money v={m.amount} currency={m.currency} className="ml-auto font-semibold" />
          </div>
          <div className="mt-1 text-ink-muted">{m.description}</div>
          {m.clientQuote && <div className="mt-1 italic text-ink-muted">Client process: “{m.clientQuote}”</div>}
          <div className="mt-1 text-[11px] text-ink-faint">
            Business date {m.businessDate} · requested {fmtDateTime(m.requestedAt)}
            {m.confirmedAt ? ` · confirmed ${fmtDateTime(m.confirmedAt)}` : ''}
            {m.bankRecordIds.length ? ` · bank records ${m.bankRecordIds.join(', ')}` : ''}
            {m.journalId ? ` · mirror journal ${m.journalId}` : ''}
          </div>
        </div>
      ))}
    </div>
  );
}
