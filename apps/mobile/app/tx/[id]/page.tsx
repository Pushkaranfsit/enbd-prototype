'use client';

import { AlertCircle, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { DISPUTE_REASON_LABEL, DISPUTE_STATUS_LABEL, fmtMoney, formatIban, type DisputeReason } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, inputCls, useToast } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Amount, Screen, Section, Sheet, txnView, when } from '@/components/ui';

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
      <div className="flex flex-col items-center pb-2 text-center">
        <div className="text-sm text-ink-muted">{title}</div>
        <Amount t={t} dir={dir} muted={bad} className="mt-1 !text-[32px]" />
        <span className={cx('mt-2 rounded-full px-3 py-1 text-xs font-semibold', bad ? 'bg-rose-50 text-rose-700' : t.customerStatus.match(/Completed|Received|Sent|Credited|Refund processed/i) ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')} data-testid="tx-customer-status">
          {t.customerStatus}
        </span>
      </div>

      {t.kind === 'visa_purchase' && t.status === 'authorized' && <p className="text-center text-xs text-ink-muted">On hold until the merchant collects it (about 2 days).</p>}

      <Section>
        <dl className="divide-y divide-surface-line">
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
          <ol className="space-y-2">
            {updates.map((h, i) => (
              <li key={i} className="flex items-start gap-3 text-sm">
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', i === updates.length - 1 ? 'bg-brand' : 'bg-slate-300')} />
                <span className="flex-1 text-ink">{h.customerStatus}</span>
                <span className="text-xs text-ink-muted">{when(h.at)}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {canDispute && (
        <Button variant="secondary" size="lg" className="w-full rounded-xl" onClick={() => setDispute(true)} data-testid="tx-raise-dispute">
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
      <dd className="text-right font-medium text-ink">{children}</dd>
    </div>
  );
}

function Linked({ href, label, value }: { href: string; label: string; value: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm shadow-card">
      <span className="flex-1 text-ink">{label}</span>
      <span className="font-medium">{value}</span>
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
          <label key={k} className={cx('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm', reason === k ? 'border-brand bg-brand-soft/40' : 'border-surface-line')}>
            <input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} />
            {DISPUTE_REASON_LABEL[k]}
          </label>
        ))}
      </div>
      <textarea className={cx(inputCls, 'mt-3 h-20')} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add details (optional)" aria-label="Details" />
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
