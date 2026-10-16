import { domesticSettlementBank } from '../config/business';
import type { Command } from './commands';
import { movementFor } from './core';
import type { DemoState, Transaction } from './types';

export interface SimOption {
  value: string;
  label: string;
  toolKey: string;
}

/** A presenter-controlled simulation step available on a transaction. */
export interface SimAction {
  id: string;
  label: string;
  tday?: string;
  toolKey: string;
  hint?: string;
  options?: SimOption[];
  danger?: boolean;
  /** Admin-only operational decisions (e.g. P2P review). */
  adminOnly?: boolean;
  build: (option: string) => Command;
}

const stepDone = (t: Transaction, key: string) => t.steps.find((s) => s.key === key)?.status === 'done';

const MOVEMENT_TOOL: Record<string, string> = {
  'uc3.prefund': 'uc3.edge.accepted',
  'uc5.route_fab': 'uc5.edge.fab_missing',
  'uc5r.land': 'uc5.edge.fab_missing',
  'uc2.sweep': 'ops.bank_unconfirmed',
  'uc1.mdrgap': 'uc1.edge.mdr_missing',
  'uc4.funding': 'uc4.edge.operational_low',
};

export function txnActions(S: DemoState, t: Transaction): SimAction[] {
  const a: SimAction[] = [];
  const id = t.id;
  switch (t.kind) {
    case 'card_topup':
      if (t.status === 'pending') {
        a.push({
          id: 'uc1-capture',
          label: 'Simulate gateway capture result',
          tday: 'T+0',
          toolKey: 'uc1.edge.capture',
          options: [
            { value: 'captured', label: 'Captured', toolKey: 'uc1.auth' },
            { value: 'failed', label: 'Capture failed', toolKey: 'uc1.edge.capture' },
          ],
          build: (o) => ({ type: 'UC1_CAPTURE_RESULT', txnId: id, result: o === 'failed' ? 'failed' : 'captured' }),
        });
      }
      if (t.status === 'unknown') {
        a.push({
          id: 'uc1-status',
          label: 'Query payment status by original reference',
          tday: 'T+0',
          toolKey: 'uc1.edge.timeout',
          hint: 'Never re-charge the card — query first.',
          options: [
            { value: 'captured', label: 'Gateway: captured', toolKey: 'uc1.edge.timeout' },
            { value: 'not_captured', label: 'Gateway: not captured', toolKey: 'uc1.edge.timeout' },
          ],
          build: (o) => ({ type: 'UC1_STATUS_QUERY', txnId: id, result: o === 'not_captured' ? 'not_captured' : 'captured' }),
        });
      }
      if (['completed', 'needs_investigation'].includes(t.status) && ['waiting', 'overdue'].includes(t.settlement.code)) {
        a.push({
          id: 'uc1-settle',
          label: t.settlement.code === 'overdue' ? 'Simulate late acquirer settlement' : 'Simulate T+1 acquirer settlement',
          tday: 'T+1',
          toolKey: 'uc1.settle',
          options: [
            { value: 'normal', label: 'Settled net of MDR (Operational covers gap)', toolKey: 'uc1.settle' },
            ...(t.settlement.code === 'overdue' ? [] : [{ value: 'missing', label: 'Edge: settlement missing / late', toolKey: 'uc1.edge.settlement_missing' }]),
            { value: 'mismatch', label: 'Edge: settlement amount mismatch', toolKey: 'uc1.edge.settlement_mismatch' },
            { value: 'op_topup_missing', label: 'Edge: Operational top-up of Pre-fund missing', toolKey: 'uc1.edge.mdr_missing' },
            { value: 'duplicate_report', label: 'Edge: duplicate settlement report', toolKey: 'uc1.edge.duplicate_report' },
          ],
          build: (o) => ({ type: 'UC1_ACQUIRER_SETTLEMENT', txnId: id, scenario: (o || 'normal') as 'normal' }),
        });
      }
      if (t.status === 'completed') {
        a.push({ id: 'uc1-webhook', label: 'Replay capture webhook (duplicate)', toolKey: 'uc1.edge.duplicate', build: () => ({ type: 'UC1_WEBHOOK_REPLAY', txnId: id }) });
        a.push({ id: 'uc1-chargeback', label: 'Simulate chargeback after funds spent', toolKey: 'uc1.edge.chargeback', danger: true, build: () => ({ type: 'UC1_CHARGEBACK', txnId: id }) });
      }
      break;
    case 'viban_topup':
      if (t.status === 'completed') {
        a.push({ id: 'uc2-dup', label: 'Replay credit notification (duplicate)', toolKey: 'uc2.edge.duplicate', build: () => ({ type: 'UC2_NOTIFICATION_REPLAY', txnId: id }) });
      }
      break;
    case 'external_transfer':
      if (t.status === 'unknown') {
        a.push({
          id: 'uc3-status',
          label: 'Status enquiry using the original reference',
          tday: 'T+0',
          toolKey: 'uc3.edge.timeout',
          hint: 'Never resend a timed-out transfer.',
          options: [
            { value: 'completed', label: 'Bank: executed', toolKey: 'uc3.edge.timeout' },
            { value: 'rejected', label: 'Bank: not executed', toolKey: 'uc3.edge.timeout' },
          ],
          build: (o) => ({ type: 'UC3_STATUS_QUERY', txnId: id, result: o === 'rejected' ? 'rejected' : 'completed' }),
        });
      }
      if (t.status === 'completed' && movementFor(S, id, 'uc3.prefund')?.status === 'confirmed' && !movementFor(S, id, 'uc3.refill')) {
        a.push({ id: 'uc3-refill', label: 'Simulate T+1 Safeguard → Pre-fund refill', tday: 'T+1', toolKey: 'uc3.refill', build: () => ({ type: 'UC3_SAFEGUARD_REFILL', txnId: id }) });
      }
      if (t.status === 'completed') {
        a.push({ id: 'uc3-return', label: 'Simulate funds returned by beneficiary bank', toolKey: 'uc3.edge.returned', danger: true, build: () => ({ type: 'UC3_RETURN', txnId: id }) });
      }
      break;
    case 'cashback': {
      const state = t.meta.cashbackState;
      const purchase = Number(t.meta.purchaseAmount ?? 0);
      if (state === 'pending') {
        a.push({
          id: 'uc4-release',
          label: 'Qualifying purchase settles → cashback available',
          toolKey: 'uc4.available',
          options: [
            { value: 'normal', label: 'Wallet credited; Operational → Safeguard', toolKey: 'uc4.available' },
            { value: 'credit_failed', label: 'Edge: wallet credit failed', toolKey: 'uc4.edge.credit_failed' },
            { value: 'operational_low', label: 'Edge: Operational balance too low', toolKey: 'uc4.edge.operational_low' },
          ],
          build: (o) => ({ type: 'UC4_RELEASE', txnId: id, scenario: (o || 'normal') as 'normal' }),
        });
        a.push({
          id: 'uc4-refund-pending',
          label: 'Purchase refunded while cashback pending',
          toolKey: 'uc4.edge.refund_pending',
          options: [
            { value: 'full', label: 'Full refund → cancel pending cashback', toolKey: 'uc4.cancel' },
            { value: 'partial', label: 'Partial refund (50%) → reduce pending', toolKey: 'uc4.edge.refund_pending' },
          ],
          build: (o) => ({ type: 'UC4_PURCHASE_REFUNDED', txnId: id, refundAmount: o === 'partial' ? Math.round(purchase / 2) : purchase }),
        });
      }
      if (state === 'available') {
        a.push({
          id: 'uc4-clawback',
          label: 'Purchase refunded after cashback available',
          toolKey: 'uc4.clawback',
          options: [
            { value: 'full', label: 'Full refund → claw back', toolKey: 'uc4.clawback' },
            { value: 'partial', label: 'Partial refund (50%) → partial clawback', toolKey: 'uc4.clawback' },
            { value: 'spent', label: 'Edge: clawback larger than wallet balance (funds spent)', toolKey: 'uc4.edge.clawback_shortfall' },
          ],
          build: (o) => ({ type: 'UC4_PURCHASE_REFUNDED', txnId: id, refundAmount: o === 'partial' ? Math.round(purchase / 2) : purchase, assumeAvailable: o === 'spent' ? 0 : undefined }),
        });
      }
      break;
    }
    case 'visa_purchase':
      if (t.status === 'unknown') {
        a.push({
          id: 'uc5-auth-resolve',
          label: 'Query issuer processor for final authorization',
          toolKey: 'uc5.edge.auth_timeout',
          options: [
            { value: 'approved', label: 'Approved — keep hold', toolKey: 'uc5.edge.auth_timeout' },
            { value: 'declined', label: 'Declined — release hold', toolKey: 'uc5.edge.auth_timeout' },
          ],
          build: (o) => ({ type: 'UC5_AUTH_RESOLVE', txnId: id, result: o === 'declined' ? 'declined' : 'approved' }),
        });
      }
      if (t.status === 'authorized') {
        if (!stepDone(t, 'uc5.visa_settle')) {
          a.push({ id: 'uc5-t1', label: 'Simulate T+1 Visa settlement', tday: 'T+1', toolKey: 'uc5.visa_settle', hint: 'Still no money movement from Safeguard.', build: () => ({ type: 'UC5_VISA_SETTLEMENT', txnId: id }) });
        }
        a.push({
          id: 'uc5-t2',
          label: t.settlement.code === 'overdue' ? 'Settlement file arrives (late)' : 'Simulate T+2 settlement file',
          tday: 'T+2',
          toolKey: 'uc5.file',
          options: [
            { value: 'normal', label: 'File processed — final debit; Safeguard → Visa Settlement', toolKey: 'uc5.file' },
            ...(t.settlement.code === 'overdue' ? [] : [{ value: 'missing', label: 'Edge: settlement file missing / late', toolKey: 'uc5.edge.file_missing' }]),
            { value: 'amount_differs', label: 'Edge: settled amount differs from authorization', toolKey: 'uc5.edge.amount_differs' },
          ],
          build: (o) => ({ type: 'UC5_SETTLEMENT_FILE', txnId: id, scenario: (o || 'normal') as 'normal' }),
        });
        a.push({
          id: 'uc5-hold',
          label: 'Release hold (no settlement)',
          toolKey: 'uc5.edge.hold',
          options: [
            { value: 'reversal', label: 'Authorization reversal received', toolKey: 'uc5.edge.hold' },
            { value: 'expiry', label: 'Hold expiry', toolKey: 'uc5.edge.hold' },
          ],
          build: (o) => ({ type: 'UC5_HOLD_RELEASE', txnId: id, reason: o === 'expiry' ? 'expiry' : 'reversal' }),
        });
        a.push({ id: 'uc5-dup-auth', label: 'Replay authorization notification (duplicate)', toolKey: 'uc5.edge.duplicate_auth', build: () => ({ type: 'UC5_AUTH_REPLAY', txnId: id }) });
      }
      if (t.status === 'settled' && !movementFor(S, id, 'uc5.route') && !movementFor(S, id, 'uc5.route_fab')) {
        const domestic = t.meta.region === 'domestic';
        a.push({
          id: 'uc5-route',
          label: domestic ? `After T+2: transfer to ${domesticSettlementBank.short} Settlement` : 'After T+2: auto-debit dedicated international account',
          tday: 'After T+2',
          toolKey: 'uc5.route',
          options: domestic
            ? [
                { value: 'normal', label: `${domesticSettlementBank.short} record received — end of cycle`, toolKey: 'uc5.route' },
                { value: 'fab_missing', label: `Edge: ${domesticSettlementBank.short} settlement missing`, toolKey: 'uc5.edge.fab_missing' },
                { value: 'fab_late', label: `Edge: ${domesticSettlementBank.short} settlement late`, toolKey: 'uc5.edge.fab_late' },
                { value: 'fab_duplicate', label: `Edge: duplicate ${domesticSettlementBank.short} record`, toolKey: 'uc5.edge.fab_duplicate' },
                { value: 'misrouted', label: 'Edge: domestic/international misrouted', toolKey: 'uc5.edge.misrouted' },
              ]
            : [{ value: 'normal', label: 'Auto-debit confirmed — end of cycle', toolKey: 'uc5.route' }],
          build: (o) => ({ type: 'UC5_ROUTE', txnId: id, scenario: (o || 'normal') as 'normal' }),
        });
      }
      if (['settled', 'completed'].includes(t.status) && !t.meta.refundTxnId) {
        const amt = Number(t.meta.settledAmount ?? t.amount);
        a.push({
          id: 'uc5-refund',
          label: 'Customer requests refund with merchant (T+5 example)',
          tday: 'T+5',
          toolKey: 'uc5r.request',
          options: [
            { value: 'full', label: 'Full refund', toolKey: 'uc5r.request' },
            { value: 'partial', label: 'Partial refund (40%)', toolKey: 'uc5r.request' },
            { value: 'larger', label: 'Edge: refund larger than purchase', toolKey: 'uc5.edge.refund_larger' },
          ],
          build: (o) => ({
            type: 'UC5_REFUND_REQUEST',
            purchaseTxnId: id,
            walletId: t.walletId!,
            amount: o === 'partial' ? Math.round(amt * 0.4) : amt,
            scenario: o === 'larger' ? 'larger' : 'normal',
          }),
        });
      }
      if (t.meta.disputeId && S.disputes[String(t.meta.disputeId)]?.status === 'chargeback_raised' && ['settled', 'completed'].includes(t.status)) {
        const dId = String(t.meta.disputeId);
        a.push({
          id: 'card-chargeback',
          label: 'Chargeback outcome from Visa',
          toolKey: 'card.dispute_outcome',
          options: [
            { value: 'won', label: 'Won — credit customer', toolKey: 'card.dispute_outcome' },
            { value: 'lost', label: 'Lost — close dispute', toolKey: 'card.dispute_outcome' },
          ],
          build: (o) => ({ type: 'DISPUTE_OUTCOME', disputeId: dId, outcome: o === 'lost' ? 'lost' : 'won' }),
        });
      }
      break;
    case 'visa_refund':
      if (!stepDone(t, 'uc5r.merchant') && t.status === 'pending') {
        a.push({ id: 'uc5r-merchant', label: 'Merchant refunds through the Visa network', tday: 'T+2 after request', toolKey: 'uc5r.merchant', build: () => ({ type: 'UC5_REFUND_MERCHANT', txnId: id }) });
      }
      if (stepDone(t, 'uc5r.merchant') && t.status === 'pending') {
        a.push({ id: 'uc5r-file', label: 'Refund file received and processed', tday: 'T+1 after that', toolKey: 'uc5r.file', build: () => ({ type: 'UC5_REFUND_FILE', txnId: id }) });
      }
      if (t.status === 'refund_processing' && !movementFor(S, id, 'uc5r.land')) {
        const domestic = t.meta.region === 'domestic';
        a.push({
          id: 'uc5r-land',
          label: domestic ? `Refund lands in ${domesticSettlementBank.short} Settlement` : 'Refund lands in Visa Settlement',
          tday: 'After file',
          toolKey: 'uc5r.land',
          options: [
            { value: 'normal', label: 'Funds land → Operational return → Safeguard → customer', toolKey: 'uc5r.land' },
            ...(domestic ? [{ value: 'fab_missing', label: `Edge: ${domesticSettlementBank.short} credit missing`, toolKey: 'uc5.edge.fab_missing' }] : []),
            { value: 'interchange_mismatch', label: 'Edge: interchange/fee return mismatch', toolKey: 'uc5.edge.interchange_mismatch' },
          ],
          build: (o) => ({ type: 'UC5_REFUND_SETTLE', txnId: id, scenario: (o || 'normal') as 'normal' }),
        });
      }
      if (['refund_processing', 'completed'].includes(t.status)) {
        a.push({ id: 'uc5r-dup', label: 'Replay refund file line (duplicate refund)', toolKey: 'uc5.edge.refund_duplicate', build: () => ({ type: 'UC5_REFUND_FILE', txnId: id }) });
      }
      break;
    case 'p2p':
      if (t.status === 'unknown') {
        a.push({
          id: 'uc6-status',
          label: 'Query transfer status by reference',
          toolKey: 'uc6.edge.timeout',
          options: [
            { value: 'posted', label: 'Ledger: posted', toolKey: 'uc6.edge.timeout' },
            { value: 'not_posted', label: 'Ledger: not posted', toolKey: 'uc6.edge.timeout' },
          ],
          build: (o) => ({ type: 'UC6_STATUS_QUERY', txnId: id, result: o === 'not_posted' ? 'not_posted' : 'posted' }),
        });
      }
      if (t.status === 'on_hold') {
        a.push({
          id: 'uc6-review',
          label: 'Operations review decision',
          toolKey: 'uc6.edge.suspicious',
          adminOnly: true,
          options: [
            { value: 'release', label: 'Release and post', toolKey: 'uc6.edge.suspicious' },
            { value: 'reject', label: 'Reject and release hold', toolKey: 'uc6.edge.suspicious' },
          ],
          build: (o) => ({ type: 'UC6_REVIEW', txnId: id, decision: o === 'reject' ? 'reject' : 'release' }),
        });
      }
      if (t.status === 'completed') {
        a.push({ id: 'uc6-reverse', label: 'Reverse transfer (where permitted)', toolKey: 'uc6.edge.reversal', danger: true, build: () => ({ type: 'UC6_REVERSE', txnId: id, reason: 'Customer cancellation within the reversal window' }) });
      }
      break;
    default:
      break;
  }
  if (t.status !== 'unknown') {
    for (const mv of Object.values(S.movements)) {
      if (mv.txnId !== id || mv.status !== 'requested') continue;
      a.push({
        id: `confirm-${mv.id}`,
        label: `Bank record received: ${mv.description}`,
        toolKey: MOVEMENT_TOOL[mv.stepKey ?? ''] ?? 'ops.bank_unconfirmed',
        hint: 'A request is never proof that money moved — the mirror entry posts only now.',
        build: () => ({ type: 'BANK_MOVEMENT_CONFIRM', movementId: mv.id, late: true }),
      });
    }
  }
  return a;
}
