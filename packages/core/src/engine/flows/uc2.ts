import { partnerBank } from '../../config/business';
import { CLIENT_QUOTES } from '../clientProcess';
import type { Command } from '../commands';
import {
  addNote,
  addRef,
  audit,
  createTxn,
  cr,
  Ctx,
  dr,
  getTxn,
  markStep,
  moveNow,
  notify,
  post,
  raiseException,
  requestMovement,
  setSettlement,
  setStatus,
  step,
} from '../core';
import { fmtMoney } from '../money';
import type { CommandResult, TimelineStep, Transaction } from '../types';
import { normalizeIban } from '../validation';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

const NOTIF_SOURCE = `${partnerBank.short} incoming credit notification — simulated`;

export function uc2Steps(): TimelineStep[] {
  return [
    step('uc2.show', 'VIBAN and payment instructions shared', 'T+0', 0),
    step('uc2.incoming', 'Incoming bank transfer credited to VIBAN Pool (simulated)', 'T+0', 0, { bank: true }),
    step('uc2.notify', 'Credit notification received', 'T+0', 0),
    step('uc2.match', 'VIBAN and reference matched; amount, currency and duplicates validated', 'T+0', 0),
    step('uc2.credit', 'Wallet credited', 'T+0', 0),
    step('uc2.sweep', 'VIBAN Pool → Safeguard', 'T+0', 0, { bank: true }),
    step('uc2.recon', 'Reconciliation: notification ↔ account transaction ↔ ledger', 'T+0', 0),
  ];
}

function ignoreDuplicate(ctx: Ctx, originalTxnId: string, notificationId: string, amount: number, currency: string): CommandResult {
  const txn = ctx.S.transactions[originalTxnId];
  ctx.S.external.push({
    id: ctx.id('EXT'),
    type: 'credit_notification',
    source: NOTIF_SOURCE,
    txnId: originalTxnId,
    reference: notificationId,
    amount,
    currency,
    receivedAt: ctx.at,
    businessDate: ctx.today,
    status: 'ignored_duplicate',
    details: { notificationId },
  });
  if (txn) {
    addNote(ctx, txn, `Duplicate credit notification ${notificationId} ignored — wallet not credited twice`);
    raiseException(ctx, 'duplicate_webhook', {
      txn,
      amount,
      currency,
      reference: notificationId,
      status: 'resolved',
      resolution: 'Duplicate credit notification ignored by notification ID. No posting created.',
      titleSuffix: 'duplicate VIBAN credit notification',
    });
  }
  audit(ctx, 'Duplicate notification ignored', 'Transaction', originalTxnId, `Notification ${notificationId}`);
  return { ok: true, txnId: originalTxnId, duplicate: true, message: 'Duplicate credit notification ignored.' };
}

function toSuspense(ctx: Ctx, txn: Transaction, type: string, amount: number, evidence: string[], note: string): void {
  post(ctx, {
    txn,
    stepKey: 'uc2.match',
    description: 'UC2 credit could not be matched — moved to suspense',
    lines: [dr('2105', amount), cr('2300', amount)],
    ref: String(txn.meta.notificationId),
  });
  markStep(ctx, txn, 'uc2.match', 'failed', note);
  markStep(ctx, txn, 'uc2.credit', 'skipped', 'Held in suspense — not credited');
  markStep(ctx, txn, 'uc2.sweep', 'skipped', 'Funds stay in VIBAN Pool until resolved');
  markStep(ctx, txn, 'uc2.recon', 'warning', 'Exception raised');
  setStatus(ctx, txn, 'in_suspense', 'Needs investigation', note);
  raiseException(ctx, type, {
    txn,
    amount,
    reference: String(txn.meta.notificationId),
    account: '2300',
    evidence,
    data: { viban: String(txn.meta.viban), senderIban: String(txn.meta.senderIban) },
  });
}

/** VIBAN Pool → Safeguard (T+0). */
export function sweepToSafeguard(ctx: Ctx, txn: Transaction, amount: number, confirm = true) {
  const m = {
    txn,
    stepKey: 'uc2.sweep',
    from: '1130',
    to: '1100',
    amount,
    timing: 'T+0',
    description: 'UC2 T+0 VIBAN Pool funds Safeguard',
    clientQuote: CLIENT_QUOTES.uc2_t0_sweep,
    lines: [dr('1100', amount), cr('1130', amount)],
  };
  if (confirm) {
    const mv = moveNow(ctx, m);
    markStep(ctx, txn, 'uc2.sweep', 'done');
    return mv;
  }
  const mv = requestMovement(ctx, m);
  markStep(ctx, txn, 'uc2.sweep', 'warning', 'Sweep requested — bank confirmation not received');
  return mv;
}

export function incomingCredit(ctx: Ctx, cmd: C<'UC2_INCOMING_CREDIT'>): CommandResult {
  const S = ctx.S;
  const notifKey = `notif:${cmd.notificationId}`;
  if (S.processedMessages[notifKey]) {
    return ignoreDuplicate(ctx, S.processedMessages[notifKey], cmd.notificationId, cmd.amount, cmd.currency);
  }
  const vibanN = normalizeIban(cmd.viban);
  const wallet = Object.values(S.wallets).find((w) => normalizeIban(w.viban) === vibanN);
  const bankAmount = cmd.scenario === 'amount_mismatch' ? Math.round(cmd.amount * 0.9) : cmd.amount;
  const txn = createTxn(ctx, {
    useCase: 'UC2',
    kind: 'viban_topup',
    title: 'Bank transfer top-up (VIBAN)',
    walletId: wallet?.id,
    customerId: wallet?.customerId,
    amount: bankAmount,
    currency: cmd.currency,
    status: 'initiated',
    customerStatus: 'Processing',
    settlement: { code: 'na', label: 'Not applicable' },
    businessDate: ctx.today,
    direction: 'in',
    steps: uc2Steps(),
    meta: {
      viban: cmd.viban,
      senderName: cmd.senderName,
      senderIban: cmd.senderIban,
      reference: cmd.reference ?? '',
      notificationId: cmd.notificationId,
      notifiedAmount: cmd.amount,
      simulated: 'Simulated incoming transfer',
      scenario: cmd.scenario,
    },
  });
  addRef(txn, 'Credit notification ID', cmd.notificationId);
  if (cmd.reference) addRef(txn, 'Sender reference', cmd.reference);
  markStep(ctx, txn, 'uc2.show', 'done');

  // Bank credit into the VIBAN Pool (confirmed by account-transaction record).
  moveNow(ctx, {
    txn,
    stepKey: 'uc2.incoming',
    from: 'EXT:SENDER',
    to: '1130',
    amount: bankAmount,
    timing: 'T+0',
    description: 'UC2 T+0 credit into VIBAN Pool',
    clientQuote: CLIENT_QUOTES.uc2_t0_credit,
    lines: [dr('1130', bankAmount), cr('2105', bankAmount)],
  });
  markStep(ctx, txn, 'uc2.incoming', 'done', `${cmd.senderName} → ${cmd.viban} (simulated)`);
  S.external.push({
    id: ctx.id('EXT'),
    type: 'credit_notification',
    source: NOTIF_SOURCE,
    txnId: txn.id,
    reference: cmd.notificationId,
    amount: cmd.amount,
    currency: cmd.currency,
    receivedAt: ctx.at,
    businessDate: ctx.today,
    status: cmd.scenario === 'late' ? 'late' : cmd.scenario === 'amount_mismatch' ? 'mismatch' : 'processed',
    details: { viban: cmd.viban, sender: cmd.senderName, reference: cmd.reference ?? '(none)' },
  });
  S.processedMessages[notifKey] = txn.id;
  markStep(
    ctx,
    txn,
    'uc2.notify',
    cmd.scenario === 'late' ? 'warning' : 'done',
    cmd.scenario === 'late' ? 'Notification arrived late — timing difference vs account transaction' : undefined,
  );
  audit(ctx, 'Incoming VIBAN credit (simulated)', 'Transaction', txn.id, `${fmtMoney(bankAmount, cmd.currency)} to ${cmd.viban}`);

  // Validation and matching.
  if (!wallet) {
    toSuspense(ctx, txn, 'unmapped_viban', bankAmount, [`VIBAN ${cmd.viban} not mapped to any wallet`, `Sender ${cmd.senderName} (${cmd.senderIban})`], 'Unknown or unmapped VIBAN — moved to suspense');
    return { ok: true, txnId: txn.id, message: 'VIBAN not mapped — credit held in suspense.' };
  }
  if (wallet.vibanStatus !== 'active' || wallet.status === 'inactive' || wallet.status === 'closed') {
    toSuspense(ctx, txn, 'inactive_viban', bankAmount, [`VIBAN status ${wallet.vibanStatus}`, `Wallet status ${wallet.status}`], 'Closed or inactive VIBAN — moved to suspense');
    return { ok: true, txnId: txn.id, message: 'VIBAN inactive — credit held in suspense.' };
  }
  if (cmd.currency !== wallet.currency) {
    toSuspense(ctx, txn, 'currency_mismatch', bankAmount, [`Received ${cmd.currency}, wallet holds ${wallet.currency}`], 'Wrong currency — moved to suspense');
    return { ok: true, txnId: txn.id, message: 'Currency mismatch — credit held in suspense.' };
  }
  if (cmd.scenario === 'amount_mismatch') {
    toSuspense(
      ctx,
      txn,
      'viban_amount_mismatch',
      bankAmount,
      [`Notification amount ${fmtMoney(cmd.amount)}`, `Account transaction amount ${fmtMoney(bankAmount)}`],
      'Notification amount differs from bank record — moved to suspense',
    );
    return { ok: true, txnId: txn.id, message: 'Amount mismatch — credit held in suspense.' };
  }
  if (cmd.reference) {
    const dup = Object.values(S.transactions).find(
      (t) =>
        t.id !== txn.id &&
        t.kind === 'viban_topup' &&
        t.walletId === wallet.id &&
        t.meta.reference === cmd.reference &&
        t.amount === bankAmount &&
        t.status === 'completed',
    );
    if (dup) {
      toSuspense(ctx, txn, 'duplicate_reference', bankAmount, [`Same reference "${cmd.reference}" and amount as ${dup.id}`], 'Duplicate reference — held for review');
      return { ok: true, txnId: txn.id, message: 'Duplicate reference — held for review.' };
    }
  }
  const matchNote = cmd.reference
    ? `Matched VIBAN ${cmd.viban} → ${wallet.id}; reference "${cmd.reference}"`
    : 'Reference missing — matched on VIBAN only (Business rule awaiting client confirmation)';
  markStep(ctx, txn, 'uc2.match', cmd.reference ? 'done' : 'warning', matchNote);
  if (!cmd.reference) txn.awaiting = true;

  if (cmd.scenario === 'credit_missing') {
    markStep(ctx, txn, 'uc2.credit', 'failed', 'Wallet posting failed after bank credit');
    markStep(ctx, txn, 'uc2.sweep', 'upcoming', 'Held until the wallet credit is posted');
    setStatus(ctx, txn, 'needs_investigation', 'Needs investigation', 'Bank credit received but wallet credit missing (simulated)');
    raiseException(ctx, 'missing_wallet_credit', {
      txn,
      amount: bankAmount,
      reference: cmd.notificationId,
      account: '2105',
      evidence: ['VIBAN Pool account transaction present', 'Funds in 2105 VIBAN clearing', 'No wallet posting'],
      data: { source: 'UC2' },
    });
    return { ok: true, txnId: txn.id };
  }

  creditWallet(ctx, txn);
  const sweep = sweepToSafeguard(ctx, txn, bankAmount, cmd.scenario !== 'sweep_unconfirmed');
  if (cmd.scenario === 'sweep_unconfirmed') {
    raiseException(ctx, 'bank_movement_unconfirmed', {
      txn,
      amount: bankAmount,
      reference: sweep.id,
      account: '1100',
      evidence: ['VIBAN Pool → Safeguard transfer requested', 'No Safeguard account-transaction record yet'],
      data: { movementId: sweep.id },
      titleSuffix: 'VIBAN Pool → Safeguard',
    });
    markStep(ctx, txn, 'uc2.recon', 'warning', 'Sweep unconfirmed');
  } else {
    markStep(ctx, txn, 'uc2.recon', cmd.scenario === 'late' ? 'warning' : 'done', cmd.scenario === 'late' ? 'Matched with timing difference' : 'Notification, account transaction and ledger matched');
    txn.reconStatus = cmd.scenario === 'late' ? 'timing' : 'matched';
  }
  return { ok: true, txnId: txn.id };
}

export function creditWallet(ctx: Ctx, txn: Transaction, viaAdjustment = false): void {
  if (!viaAdjustment) {
    post(ctx, {
      txn,
      stepKey: 'uc2.credit',
      description: 'UC2 VIBAN matched — wallet credited',
      lines: [dr('2105', txn.amount), cr('2100', txn.amount, txn.walletId)],
      ref: String(txn.meta.notificationId),
    });
  }
  markStep(ctx, txn, 'uc2.credit', 'done', viaAdjustment ? 'Posted by approved maker-checker proposal' : undefined);
  setStatus(ctx, txn, 'completed', 'Wallet balance updated', 'Wallet credited from VIBAN Pool');
  setSettlement(txn, 'settled', 'Funds received in VIBAN Pool');
  notify(ctx, txn.customerId, 'Wallet balance updated', `${fmtMoney(txn.amount, txn.currency)} received by bank transfer from ${txn.meta.senderName}.`, txn.id);
}

export function notificationReplay(ctx: Ctx, cmd: C<'UC2_NOTIFICATION_REPLAY'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  return ignoreDuplicate(ctx, txn.id, String(txn.meta.notificationId), Number(txn.meta.notifiedAmount ?? txn.amount), txn.currency);
}
