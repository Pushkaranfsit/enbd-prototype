'use client';

import { AlertCircle, AlertTriangle, Check, ChevronRight, Clock, X } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { DISPUTE_REASON_LABEL, DISPUTE_STATUS_LABEL, fmtMoney, formatIban, NO_SAFEGUARD_MOVEMENT, type DisputeReason, type TimelineStep } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx, useToast } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Amount, Button, fieldCls, Screen, Section, Sheet, StatusPill, statusTone, txnView, when } from '@/components/ui';

export default function TxnPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const { state } = useDemo();
  const session = useSession();
  const [dispute, setDispute] = useState(false);
  const t = state.transactions[id];
  const wallet = session.wallet;
  if (!t || !wallet) {
    return (
      <Screen title="Transaction" back="/activity">
        <Section>
          <p className="text-sm text-ink-muted">Not found.</p>
        </Section>
      </Screen>
    );
  }
  const mine = t.walletId === wallet.id || t.counterpartyWalletId === wallet.id;
  const { dir, title, incoming } = txnView(t, wallet.id);
  const d = t.meta.disputeId ? state.disputes[String(t.meta.disputeId)] : undefined;
  const refund = t.meta.refundTxnId ? state.transactions[String(t.meta.refundTxnId)] : undefined;
  const fee = t.meta.atmFeeTxnId ? state.transactions[String(t.meta.atmFeeTxnId)] : undefined;
  const updates = t.history.filter((h, i, arr) => i === 0 || h.customerStatus !== arr[i - 1].customerStatus);
  const canDispute = mine && t.kind === 'visa_purchase' && !d && !['declined', 'failed', 'cancelled', 'reversed'].includes(t.status);
  const bad = ['failed', 'declined', 'cancelled', 'reversed'].includes(t.status);
  const info = t.kind === 'visa_purchase' || t.kind === 'visa_refund' || t.kind === 'card_fee' ? 'payments' : t.kind === 'cashback' ? 'cashback' : t.kind === 'p2p' ? 'send-wallet' : t.kind === 'external_transfer' ? 'send-bank' : t.kind === 'viban_topup' ? 'add-bank' : t.kind === 'card_topup' ? 'add-card' : 'activity';

  return (
    <Screen title="" back info={info}>
      <section className="surface relative overflow-hidden px-5 pb-5 pt-6 text-center">
        <span className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-brand-soft/70 to-transparent" aria-hidden />
        <div className="relative">
          <div className="text-sm font-medium text-ink-muted">{title}</div>
          <Amount t={t} dir={dir} muted={bad} className="mt-1.5 block !text-center !text-[36px] !font-bold leading-tight" />
          <StatusPill tone={bad ? 'red' : t.customerStatus.match(/Completed|Received|Sent|Credited|Refund processed/i) ? 'green' : 'amber'} className="mt-3 !text-xs" testid="tx-customer-status">
            {t.customerStatus}
          </StatusPill>
        </div>
      </section>

      {t.kind === 'visa_purchase' && t.status === 'authorized' && (
        <div className="flex gap-3 rounded-2xl border border-amber-300/50 bg-gradient-to-b from-amber-50 to-amber-50/40 p-3.5" role="note">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Clock size={16} />
          </span>
          <div className="min-w-0 text-xs leading-relaxed">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusPill tone="amber" className="!py-0.5">
                Pending
              </StatusPill>
              <span className="font-mono text-[11px] font-semibold text-amber-800">T+2 settlement</span>
            </div>
            <p className="mt-1.5 text-amber-900">On hold until the merchant collects it (about 2 days).</p>
            <p className="mt-0.5 text-amber-800/80">{NO_SAFEGUARD_MOVEMENT}</p>
          </div>
        </div>
      )}

      <Section title="Details">
        <dl className="divide-y divide-slate-100">
          <D k="Date">{when(t.createdAt)}</D>
          {t.kind === 'card_topup' && <D k="Card">{String(t.meta.fundingCard)}</D>}
          {t.kind === 'viban_topup' && <D k="From">{String(t.meta.senderName)}</D>}
          {t.kind === 'external_transfer' && <D k="To">{String(t.meta.beneficiary)}</D>}
          {t.kind === 'external_transfer' && <D k="IBAN">{<span className="font-mono text-xs">{formatIban(String(t.meta.iban))}</span>}</D>}
          {t.kind === 'external_transfer' && <D k="Fee">{fmtMoney(t.fee)}</D>}
          {(t.kind === 'visa_purchase' || t.kind === 'visa_refund') && <D k="Merchant">{String(t.meta.merchant)}</D>}
          {t.kind === 'visa_purchase' && t.meta.originalCurrency && t.meta.originalCurrency !== 'AED' && <D k="Original amount">{fmtMoney(Number(t.meta.originalAmount), String(t.meta.originalCurrency))}</D>}
          {(t.kind === 'visa_purchase' || t.kind === 'card_fee') && <D k="Card">Visa •••• {String(t.meta.cardLast4)}</D>}
          {t.meta.tokenWallet && <D k="Paid with">{String(t.meta.tokenWallet)}</D>}
          {t.kind === 'cashback' && <D k="For">{String(t.meta.merchant)}</D>}
          {t.kind === 'p2p' && <D k={incoming ? 'From' : 'To'}>{incoming ? String(t.meta.senderName) : String(t.meta.recipientName)}</D>}
          {t.kind === 'p2p' && t.meta.note && <D k="Note">{String(t.meta.note)}</D>}
          <D k="Reference">
            <span className="font-mono text-xs">{t.id}</span>
          </D>
        </dl>
      </Section>

      {fee && <Linked href={`/tx/${fee.id}`} label={fee.title} value={`−${fmtMoney(fee.amount)}`} />}
      {refund && <Linked href={`/tx/${refund.id}`} label={refund.title} value={refund.customerStatus} />}

      {d && (
        <Section title="Dispute" className="!pb-3">
          <div className="flex items-center gap-2 text-sm" data-testid="tx-dispute">
            <AlertCircle size={16} className="text-amber-600" />
            <span className="flex-1 font-medium">{DISPUTE_STATUS_LABEL[d.status]}</span>
            <span className="text-xs text-ink-muted">{when(d.raisedAt)}</span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">{DISPUTE_REASON_LABEL[d.reason]}</p>
        </Section>
      )}

      {updates.length > 1 && (
        <Section title="Updates">
          <ol className="relative">
            {updates.map((h, i) => {
              const last = i === updates.length - 1;
              return (
                <li key={i} className="relative flex items-start gap-3 pb-4 text-sm last:pb-0">
                  {!last && <span className="absolute left-[9px] top-5 h-[calc(100%-12px)] w-0.5 rounded-full bg-slate-200" aria-hidden />}
                  <span className={cx('relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', last ? 'bg-brand text-white shadow-[0_0_0_4px_rgb(var(--brand-primary)/0.12)]' : 'bg-slate-200 text-slate-500')} aria-hidden>
                    <Check size={11} strokeWidth={3} />
                  </span>
                  <span className={cx('flex-1', last ? 'font-semibold text-ink' : 'text-ink-muted')}>{h.customerStatus}</span>
                  <span className="shrink-0 text-xs tabular-nums text-ink-faint">{when(h.at)}</span>
                </li>
              );
            })}
          </ol>
        </Section>
      )}

      <Milestones steps={t.steps} tone={statusTone(t.status)} />

      {canDispute && (
        <Button variant="secondary" size="lg" className="w-full" onClick={() => setDispute(true)} data-testid="tx-raise-dispute">
          Raise a dispute
        </Button>
      )}
      {canDispute && <DisputeSheet open={dispute} onClose={() => setDispute(false)} txnId={t.id} />}
    </Screen>
  );
}

function D({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 text-sm">
      <dt className="text-ink-muted">{k}</dt>
      <dd className="min-w-0 break-words text-right font-semibold tabular-nums text-ink">{children}</dd>
    </div>
  );
}

function Linked({ href, label, value }: { href: string; label: string; value: string }) {
  return (
    <Link href={href} className="surface flex items-center gap-3 p-4 text-sm transition active:scale-[0.99]">
      <span className="flex-1 font-medium text-ink">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
      <ChevronRight size={16} className="text-ink-faint" />
    </Link>
  );
}

function DisputeSheet({ open, onClose, txnId }: { open: boolean; onClose: () => void; txnId: string }) {
  const { dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  const [reason, setReason] = useState<DisputeReason>('not_recognised');
  const [note, setNote] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Raise a dispute">
      <div className="space-y-2">
        {(Object.keys(DISPUTE_REASON_LABEL) as DisputeReason[]).map((k) => (
          <label key={k} className={cx('flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-sm transition', reason === k ? 'border-brand/40 bg-brand-soft/50 font-medium' : 'border-slate-200/80 hover:bg-slate-50')}>
            <input type="radio" name="reason" className="h-4 w-4 accent-brand" checked={reason === k} onChange={() => setReason(k)} />
            {DISPUTE_REASON_LABEL[k]}
          </label>
        ))}
      </div>
      <textarea className={cx(fieldCls, '!h-24 mt-3 py-3')} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add details (optional)" aria-label="Details" />
      <Button
        size="lg"
        className="mt-3 w-full"
        data-testid="dispute-submit"
        onClick={() => {
          const r = dispatch({ type: 'DISPUTE_RAISE', txnId, reason, details: note.trim() || undefined }, session.customerActor);
          toast(r.ok ? 'Dispute raised' : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
          if (r.ok) onClose();
        }}
      >
        Raise a dispute
      </Button>
    </Sheet>
  );
}

const AWAITING_RE = /awaiting client confirmation/i;

const STEP_ICON: Record<TimelineStep['status'], ReactNode> = {
  done: <Check size={11} strokeWidth={3} />,
  current: <span className="h-1.5 w-1.5 rounded-full bg-white" />,
  upcoming: null,
  failed: <X size={11} strokeWidth={3} />,
  skipped: null,
  warning: <AlertTriangle size={10} strokeWidth={3} />,
};

/**
 * Customer view of the engine's own T+ milestones (T, T+1, T+2 …) for this transaction.
 * Steps that are internal bank-account movements are left to the Help & info technical view.
 */
function Milestones({ steps, tone }: { steps: TimelineStep[]; tone: ReturnType<typeof statusTone> }) {
  const shown = steps.filter((s) => !s.bank);
  if (shown.length < 2) return null;
  return (
    <Section title="Processing timeline" action={<StatusPill tone={tone} dot={false} className="!py-0.5 !text-[10px]">{shown.filter((s) => s.status === 'done').length}/{shown.length}</StatusPill>}>
      <ol className="relative" data-testid="tx-milestones">
        {shown.map((s, i) => {
          const last = i === shown.length - 1;
          const dim = s.status === 'upcoming' || s.status === 'skipped';
          return (
            <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
              {!last && <span className={cx('absolute left-[9px] top-5 h-[calc(100%-12px)] w-0.5 rounded-full', s.status === 'done' ? 'bg-brand/40' : 'bg-slate-200')} aria-hidden />}
              <span
                className={cx(
                  'relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white',
                  s.status === 'done' && 'bg-brand',
                  s.status === 'current' && 'bg-brand-accent shadow-[0_0_0_4px_rgb(var(--brand-accent)/0.15)]',
                  s.status === 'failed' && 'bg-rose-500',
                  s.status === 'warning' && 'bg-amber-500',
                  dim && 'border-2 border-slate-200 bg-white',
                )}
                aria-hidden
              >
                {STEP_ICON[s.status]}
              </span>
              <div className={cx('min-w-0 flex-1', dim && 'opacity-60')}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-block rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-600">{s.tday}</span>
                  {(s.awaiting || AWAITING_RE.test(s.note ?? '')) && (
                    <StatusPill tone="amber" dot={false} className="!py-0.5 !text-[10px]">
                      <span aria-hidden>⚑</span> Awaiting client confirmation
                    </StatusPill>
                  )}
                </div>
                <div className={cx('mt-1 text-sm leading-snug', s.status === 'current' ? 'font-semibold text-ink' : 'text-ink')}>{s.label}</div>
                {s.note && s.note !== s.label && <div className="mt-0.5 text-xs text-ink-muted">{s.note.startsWith(s.label) ? s.note.slice(s.label.length).trim() : s.note}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
