import { CLIENT_QUOTES } from '../clientProcess';
import type { Command } from '../commands';
import {
  addNote,
  addRef,
  audit,
  confirmMovement,
  createTxn,
  cr,
  Ctx,
  dr,
  getTxn,
  markStep,
  moveNow,
  notify,
  openExceptions,
  post,
  raiseException,
  requestMovement,
  resolveTxnExceptions,
  setSettlement,
  setStatus,
  step,
  walletAvailable,
} from '../core';
import { addDays, fmtMoney, pctOf } from '../money';
import type { CommandResult, TimelineStep, Transaction } from '../types';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

const GATEWAY = 'Card gateway (name to be confirmed) — simulated';
const ACQUIRER = 'Acquirer settlement report (name/format to be confirmed) — simulated';

export function uc1Steps(): TimelineStep[] {
  return [
    step('uc1.amount', 'Amount entered and card chosen', 'T+0', 0),
    step('uc1.review', 'Amount and fees reviewed', 'T+0', 0),
    step('uc1.3ds', '3DS authentication (simulated)', 'T+0', 0),
    step('uc1.auth', 'Gateway authorization and capture (simulated)', 'T+0', 0),
    step('uc1.credit', 'Wallet credited', 'T+0', 0),
    step('uc1.prefund', 'Pre-fund → Safeguard', 'T+0', 0, { bank: true }),
    step('uc1.settle', 'Acquirer credits Collection (net of MDR)', 'T+1', 1, { bank: true }),
    step('uc1.refill', 'Collection → Pre-fund', 'T+1', 1, { bank: true }),
    step('uc1.mdrgap', 'Operational covers the MDR gap in Pre-fund', 'T+1', 1, { bank: true, awaiting: true }),
    step('uc1.recon', 'Reconciliation: ledger ↔ acquirer report ↔ bank records', 'T+1', 1),
  ];
}

function skipFrom(ctx: Ctx, txn: Transaction, keys: string[], note: string): void {
  for (const k of keys) markStep(ctx, txn, k, 'skipped', note);
}

const AFTER_AUTH = ['uc1.credit', 'uc1.prefund', 'uc1.settle', 'uc1.refill', 'uc1.mdrgap', 'uc1.recon'];

export function topup(ctx: Ctx, cmd: C<'UC1_TOPUP'>): CommandResult {
  const S = ctx.S;
  const idemKey = `UC1:${cmd.idempotencyKey}`;
  const existing = S.idempotency[idemKey];
  if (existing) {
    const t = S.transactions[existing];
    if (t) addNote(ctx, t, `Duplicate payment request ignored (idempotency key ${cmd.idempotencyKey}) — no second charge or posting`);
    audit(ctx, 'Duplicate request ignored', 'Transaction', existing, `Idempotency key ${cmd.idempotencyKey} already processed`);
    return { ok: true, txnId: existing, duplicate: true, message: 'Duplicate request ignored — the original top-up is shown.' };
  }
  const w = S.wallets[cmd.walletId];
  if (!w) return { ok: false, message: 'Wallet not found' };
  if (w.status !== 'active') return { ok: false, message: 'Wallet is not active — top-up blocked.' };
  if (cmd.amount < S.config.topupMin || cmd.amount > S.config.topupMax) {
    return { ok: false, message: `Amount must be between ${fmtMoney(S.config.topupMin)} and ${fmtMoney(S.config.topupMax)}.` };
  }
  const fc = S.fundingCards[cmd.fundingCardId];
  const mdr = pctOf(cmd.amount, S.config.mdrRatePct);
  const txn = createTxn(ctx, {
    useCase: 'UC1',
    kind: 'card_topup',
    title: 'Card top-up',
    walletId: w.id,
    customerId: w.customerId,
    amount: cmd.amount,
    currency: w.currency,
    status: 'initiated',
    customerStatus: 'Processing',
    settlement: { code: 'na', label: 'Not applicable' },
    businessDate: ctx.today,
    idempotencyKey: cmd.idempotencyKey,
    direction: 'in',
    steps: uc1Steps(),
    meta: {
      fundingCard: fc ? `${fc.scheme} •••• ${fc.last4}` : 'External card',
      gatewayRef: `GW-${ctx.ev.id}`,
      mdrRatePct: S.config.mdrRatePct,
      expectedMdr: mdr,
      expectedNet: cmd.amount - mdr,
      scenario: cmd.scenario,
    },
  });
  S.idempotency[idemKey] = txn.id;
  addRef(txn, 'Gateway reference', `GW-${ctx.ev.id}`);
  addRef(txn, 'Idempotency key', cmd.idempotencyKey);
  markStep(ctx, txn, 'uc1.amount', 'done');
  markStep(ctx, txn, 'uc1.review', 'done', 'No top-up fee applied (fee schedule to be confirmed)');
  audit(ctx, 'Card top-up initiated', 'Transaction', txn.id, `${fmtMoney(cmd.amount)} via ${txn.meta.fundingCard}`);

  switch (cmd.scenario) {
    case 'declined':
      markStep(ctx, txn, 'uc1.3ds', 'done');
      markStep(ctx, txn, 'uc1.auth', 'failed', 'Card issuer declined the payment');
      skipFrom(ctx, txn, AFTER_AUTH, 'Not reached — payment declined');
      setStatus(ctx, txn, 'declined', 'Payment declined', 'Gateway authorization declined by the card issuer (simulated)');
      notify(ctx, txn.customerId, 'Top-up declined', `Your card declined the ${fmtMoney(txn.amount)} top-up. No money was taken.`, txn.id);
      break;
    case '3ds_failed':
      markStep(ctx, txn, 'uc1.3ds', 'failed', '3DS authentication failed');
      skipFrom(ctx, txn, ['uc1.auth', ...AFTER_AUTH], 'Not reached — 3DS failed');
      setStatus(ctx, txn, 'failed', 'Card verification failed', '3DS authentication failed (simulated)');
      break;
    case '3ds_cancelled':
      markStep(ctx, txn, 'uc1.3ds', 'failed', '3DS cancelled by the customer');
      skipFrom(ctx, txn, ['uc1.auth', ...AFTER_AUTH], 'Not reached — 3DS cancelled');
      setStatus(ctx, txn, 'cancelled', 'Top-up cancelled', 'Customer cancelled 3DS authentication (simulated)');
      break;
    case 'capture_pending':
      markStep(ctx, txn, 'uc1.3ds', 'done');
      markStep(ctx, txn, 'uc1.auth', 'current', 'Authorized — capture pending at the gateway');
      setStatus(ctx, txn, 'pending', 'Waiting for payment confirmation', 'Authorization approved; capture pending (simulated)');
      break;
    case 'capture_failed':
      markStep(ctx, txn, 'uc1.3ds', 'done');
      markStep(ctx, txn, 'uc1.auth', 'failed', 'Capture failed — authorization reversed');
      skipFrom(ctx, txn, AFTER_AUTH, 'Not reached — capture failed');
      setStatus(ctx, txn, 'failed', 'Top-up failed — no money taken', 'Capture failed; authorization reversed (simulated)');
      notify(ctx, txn.customerId, 'Top-up failed', 'We could not complete your top-up. No money was taken.', txn.id);
      break;
    case 'timeout':
      markStep(ctx, txn, 'uc1.3ds', 'done');
      markStep(ctx, txn, 'uc1.auth', 'warning', 'Gateway timeout — status unknown. Query by original reference; never re-charge.');
      setStatus(ctx, txn, 'unknown', 'Checking payment status', 'Gateway timeout with unknown status (simulated)');
      raiseException(ctx, 'gateway_timeout', { txn, amount: txn.amount, reference: String(txn.meta.gatewayRef) });
      break;
    case 'credit_missing':
      markStep(ctx, txn, 'uc1.3ds', 'done');
      recordCapture(ctx, txn);
      markStep(ctx, txn, 'uc1.credit', 'failed', 'Wallet posting failed after gateway success');
      markStep(ctx, txn, 'uc1.prefund', 'upcoming', 'Held until the wallet credit is posted');
      setStatus(ctx, txn, 'needs_investigation', 'Needs investigation', 'Gateway captured the payment but the wallet credit is missing (simulated)');
      setSettlement(txn, 'waiting', 'Waiting for settlement (acquirer T+1)');
      raiseException(ctx, 'missing_wallet_credit', {
        txn,
        amount: txn.amount,
        reference: String(txn.meta.gatewayRef),
        evidence: ['Gateway capture record present', 'No 2100 Customer wallets posting for this transaction'],
        data: { source: 'UC1' },
      });
      notify(ctx, txn.customerId, 'We are checking your top-up', 'Your card was charged but your wallet is not yet updated. Our team is investigating.', txn.id);
      break;
    default:
      markStep(ctx, txn, 'uc1.3ds', 'done');
      completeCapture(ctx, txn);
  }
  return { ok: true, txnId: txn.id };
}

function recordCapture(ctx: Ctx, txn: Transaction): void {
  markStep(ctx, txn, 'uc1.auth', 'done', 'Authorized and captured');
  ctx.S.external.push({
    id: ctx.id('EXT'),
    type: 'gateway_capture',
    source: GATEWAY,
    txnId: txn.id,
    reference: String(txn.meta.gatewayRef),
    amount: txn.amount,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: txn.businessDate,
    status: 'processed',
    details: { result: 'captured' },
  });
  ctx.S.processedMessages[`webhook:${txn.meta.gatewayRef}:captured`] = txn.id;
}

/** Wallet credit (T+0) and Pre-fund → Safeguard (T+0). */
export function postWalletCreditAndFund(ctx: Ctx, txn: Transaction, viaAdjustment = false): void {
  if (!viaAdjustment) {
    post(ctx, {
      txn,
      stepKey: 'uc1.credit',
      description: 'Card top-up captured — wallet credited',
      lines: [dr('1200', txn.amount), cr('2100', txn.amount, txn.walletId)],
      ref: String(txn.meta.gatewayRef),
    });
  }
  markStep(ctx, txn, 'uc1.credit', 'done', viaAdjustment ? 'Posted by approved maker-checker adjustment' : undefined);
  moveNow(ctx, {
    txn,
    stepKey: 'uc1.prefund',
    from: '1110',
    to: '1100',
    amount: txn.amount,
    timing: 'T+0',
    description: 'UC1 T+0 Pre-fund funds Safeguard',
    clientQuote: CLIENT_QUOTES.uc1_t0,
    lines: [dr('1100', txn.amount), cr('1110', txn.amount)],
  });
  markStep(ctx, txn, 'uc1.prefund', 'done');
}

function completeCapture(ctx: Ctx, txn: Transaction): void {
  recordCapture(ctx, txn);
  postWalletCreditAndFund(ctx, txn);
  setStatus(ctx, txn, 'completed', 'Wallet balance updated', 'Payment captured; wallet credited; Pre-fund → Safeguard confirmed (T+0)');
  setSettlement(txn, 'waiting', 'Waiting for settlement (acquirer T+1)');
  markStep(ctx, txn, 'uc1.settle', 'current');
  notify(ctx, txn.customerId, 'Payment confirmed', `${fmtMoney(txn.amount)} added to your wallet.`, txn.id);
  audit(ctx, 'Wallet credited', 'Transaction', txn.id, `Card top-up ${fmtMoney(txn.amount)} credited; Pre-fund → Safeguard confirmed`);
}

export function captureResult(ctx: Ctx, cmd: C<'UC1_CAPTURE_RESULT'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'pending') return { ok: false, message: 'Capture result applies only to a pending capture.' };
  if (cmd.result === 'captured') {
    completeCapture(ctx, txn);
  } else {
    markStep(ctx, txn, 'uc1.auth', 'failed', 'Capture failed — authorization reversed');
    skipFrom(ctx, txn, AFTER_AUTH, 'Not reached — capture failed');
    setStatus(ctx, txn, 'failed', 'Top-up failed — no money taken', 'Capture failed after pending (simulated)');
  }
  return { ok: true, txnId: txn.id };
}

export function statusQuery(ctx: Ctx, cmd: C<'UC1_STATUS_QUERY'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'unknown') return { ok: false, message: 'Status query applies only to unknown-status top-ups.' };
  addNote(ctx, txn, `Status query sent using original reference ${txn.meta.gatewayRef} — the card was not re-charged`);
  if (cmd.result === 'captured') {
    completeCapture(ctx, txn);
    resolveTxnExceptions(ctx, txn, 'gateway_timeout', 'Status query: captured — wallet credited once');
  } else {
    markStep(ctx, txn, 'uc1.auth', 'failed', 'Status query: not captured');
    skipFrom(ctx, txn, AFTER_AUTH, 'Not reached — not captured');
    setStatus(ctx, txn, 'failed', 'Top-up failed — no money taken', 'Status query: not captured');
    resolveTxnExceptions(ctx, txn, 'gateway_timeout', 'Status query: not captured — no posting required');
  }
  return { ok: true, txnId: txn.id };
}

export function webhookReplay(ctx: Ctx, cmd: C<'UC1_WEBHOOK_REPLAY'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  const key = `webhook:${txn.meta.gatewayRef}:captured`;
  ctx.S.external.push({
    id: ctx.id('EXT'),
    type: 'gateway_webhook',
    source: GATEWAY,
    txnId: txn.id,
    reference: String(txn.meta.gatewayRef),
    amount: txn.amount,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: ctx.today,
    status: ctx.S.processedMessages[key] ? 'ignored_duplicate' : 'processed',
    details: { event: 'payment.captured' },
  });
  if (ctx.S.processedMessages[key]) {
    addNote(ctx, txn, 'Duplicate capture webhook received and ignored — no duplicate posting');
    raiseException(ctx, 'duplicate_webhook', {
      txn,
      amount: txn.amount,
      reference: String(txn.meta.gatewayRef),
      status: 'resolved',
      resolution: 'Ignored by idempotency check (message already processed). No posting created.',
      titleSuffix: 'card gateway capture webhook',
    });
    return { ok: true, txnId: txn.id, duplicate: true, message: 'Duplicate webhook ignored — no second wallet credit.' };
  }
  return { ok: false, message: 'Webhook not yet processed for this transaction.' };
}

export function acquirerSettlement(ctx: Ctx, cmd: C<'UC1_ACQUIRER_SETTLEMENT'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.settlement.code === 'settled' || txn.settlement.code === 'partial') {
    return { ok: false, message: 'Acquirer settlement already processed for this top-up.' };
  }
  if (!['completed', 'needs_investigation'].includes(txn.status)) {
    return { ok: false, message: 'Acquirer settlement applies only to captured top-ups.' };
  }
  const t1 = addDays(txn.businessDate, 1);
  const wasOverdue = txn.settlement.code === 'overdue';
  if (cmd.scenario === 'missing') {
    markStep(ctx, txn, 'uc1.settle', 'warning', 'Acquirer settlement not received at T+1');
    setSettlement(txn, 'overdue', 'Acquirer settlement overdue');
    if (!openExceptions(S, txn.id, 'acquirer_settlement_missing').length) {
      raiseException(ctx, 'acquirer_settlement_missing', {
        txn,
        amount: txn.amount - Number(txn.meta.expectedMdr ?? 0),
        reference: String(txn.meta.gatewayRef),
        account: '1120',
        evidence: ['No acquirer settlement report line', 'No Collection account credit on T+1'],
      });
    }
    addNote(ctx, txn, 'T+1: acquirer settlement missing — tracked as acquirer receivable');
    return { ok: true, txnId: txn.id };
  }
  const gross = txn.amount;
  const mdr = pctOf(gross, S.config.mdrRatePct);
  const expectedNet = gross - mdr;
  const shortfall = cmd.scenario === 'mismatch' ? Math.max(100, pctOf(gross, 0.5)) : 0;
  const net = expectedNet - shortfall;
  const settlementRef = `ACQ-${ctx.ev.id}`;
  addRef(txn, 'Acquirer settlement reference', settlementRef);
  S.external.push({
    id: ctx.id('EXT'),
    type: 'acquirer_settlement',
    source: ACQUIRER,
    txnId: txn.id,
    reference: settlementRef,
    amount: net,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: t1,
    fileName: `acquirer_settlement_${t1}.csv`,
    status: shortfall ? 'mismatch' : wasOverdue ? 'late' : 'processed',
    details: { gross, mdr, net, expectedNet, gatewayRef: String(txn.meta.gatewayRef) },
  });
  S.processedMessages[`acq:${txn.id}`] = settlementRef;

  moveNow(ctx, {
    txn,
    stepKey: 'uc1.settle',
    from: 'EXT:ACQUIRER',
    to: '1120',
    amount: net,
    timing: 'T+1',
    businessDate: t1,
    description: 'UC1 T+1 acquirer settles into Collection (net of MDR)',
    clientQuote: CLIENT_QUOTES.uc1_t1,
    lines: [dr('1120', net), dr('5100', mdr), cr('1200', net + mdr)],
  }, { late: wasOverdue });
  markStep(ctx, txn, 'uc1.settle', 'done', `Gross ${fmtMoney(gross)} − MDR ${fmtMoney(mdr)} (illustrative ${S.config.mdrRatePct}%) = ${fmtMoney(net)}`);
  moveNow(ctx, {
    txn,
    stepKey: 'uc1.refill',
    from: '1120',
    to: '1110',
    amount: net,
    timing: 'T+1',
    businessDate: t1,
    description: 'UC1 T+1 Collection refills Pre-fund',
    clientQuote: CLIENT_QUOTES.uc1_t1,
    lines: [dr('1110', net), cr('1120', net)],
  });
  markStep(ctx, txn, 'uc1.refill', 'done');

  if (S.config.operationalCoversMdrGap) {
    const mv = requestMovement(ctx, {
      txn,
      stepKey: 'uc1.mdrgap',
      from: '1140',
      to: '1110',
      amount: mdr,
      timing: 'T+1',
      businessDate: t1,
      description: 'UC1 T+1 Operational covers the Pre-fund (MDR) gap',
      clientQuote: CLIENT_QUOTES.uc1_t1,
      lines: [dr('1110', mdr), cr('1140', mdr)],
      awaiting: true,
    });
    if (cmd.scenario === 'op_topup_missing') {
      markStep(ctx, txn, 'uc1.mdrgap', 'warning', 'Operational → Pre-fund movement not confirmed');
      raiseException(ctx, 'mdr_topup_missing', {
        txn,
        amount: mdr,
        reference: mv.id,
        account: '1110',
        evidence: [`Pre-fund refilled with ${fmtMoney(net)} only`, `Gap ${fmtMoney(mdr)} not covered by Operational`],
        data: { movementId: mv.id },
      });
    } else {
      confirmMovement(ctx, mv.id);
      markStep(ctx, txn, 'uc1.mdrgap', 'done', `Operational paid ${fmtMoney(mdr)} into Pre-fund (Business rule awaiting client confirmation)`);
    }
  } else {
    markStep(ctx, txn, 'uc1.mdrgap', 'skipped', 'Disabled in configuration (business rule awaiting client confirmation)');
  }

  if (shortfall) {
    setSettlement(txn, 'partial', 'Settlement received — amount mismatch');
    markStep(ctx, txn, 'uc1.recon', 'warning', `Expected net ${fmtMoney(expectedNet)}, received ${fmtMoney(net)}`);
    raiseException(ctx, 'acquirer_settlement_mismatch', {
      txn,
      amount: shortfall,
      reference: settlementRef,
      account: '1200',
      evidence: [`Expected net ${fmtMoney(expectedNet)}`, `Received ${fmtMoney(net)}`, `Residual ${fmtMoney(shortfall)} remains in 1200 Acquirer receivable`],
      data: { expectedNet, received: net, residual: shortfall },
    });
  } else {
    setSettlement(txn, 'settled', wasOverdue ? 'Settlement received (late)' : 'Settlement received');
    markStep(ctx, txn, 'uc1.recon', cmd.scenario === 'op_topup_missing' ? 'warning' : 'done', cmd.scenario === 'op_topup_missing' ? 'Pre-fund gap open' : 'Ledger, acquirer report and bank records matched');
    if (cmd.scenario !== 'op_topup_missing') txn.reconStatus = wasOverdue ? 'timing' : 'matched';
  }
  if (cmd.scenario === 'duplicate_report') {
    S.external.push({
      id: ctx.id('EXT'),
      type: 'acquirer_settlement',
      source: ACQUIRER,
      txnId: txn.id,
      reference: settlementRef,
      amount: net,
      currency: txn.currency,
      receivedAt: ctx.at,
      businessDate: t1,
      fileName: `acquirer_settlement_${t1}_resend.csv`,
      status: 'ignored_duplicate',
      details: { gross, mdr, net },
    });
    addNote(ctx, txn, 'Duplicate acquirer settlement report received and ignored — no second Collection posting');
    raiseException(ctx, 'duplicate_webhook', {
      txn,
      amount: net,
      reference: settlementRef,
      status: 'resolved',
      resolution: 'Duplicate settlement report ignored by reference check. No posting created.',
      titleSuffix: 'duplicate acquirer settlement report',
    });
  }
  if (wasOverdue) resolveTxnExceptions(ctx, txn, 'acquirer_settlement_missing', 'Late acquirer settlement received and matched (timing difference)');
  audit(ctx, 'Acquirer settlement processed', 'Transaction', txn.id, `Net ${fmtMoney(net)} into Collection; Collection → Pre-fund`);
  return { ok: true, txnId: txn.id };
}

export function chargeback(ctx: Ctx, cmd: C<'UC1_CHARGEBACK'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.kind !== 'card_topup' || !['completed'].includes(txn.status)) {
    return { ok: false, message: 'Chargeback applies to a completed card top-up.' };
  }
  const walletId = txn.walletId!;
  const recover = Math.max(0, Math.min(walletAvailable(S, walletId), txn.amount));
  const shortfall = txn.amount - recover;
  txn.steps.push(step('uc1.chargeback', 'Chargeback — acquirer debits Collection', 'After settlement', null, { bank: true, awaiting: true }));
  markStep(ctx, txn, 'uc1.chargeback', 'warning', `Recovered ${fmtMoney(recover)}; shortfall ${fmtMoney(shortfall)}`);
  moveNow(ctx, {
    txn,
    stepKey: 'uc1.chargeback',
    from: '1120',
    to: 'EXT:ACQUIRER',
    amount: txn.amount,
    timing: 'After settlement',
    description: 'Chargeback — acquirer debits Collection',
    lines: [dr('2100', recover, walletId, 'Recovered from wallet'), dr('2300', shortfall, undefined, 'Unrecovered — receivable from customer'), cr('1120', txn.amount)],
    awaiting: true,
  });
  setStatus(ctx, txn, 'reversed', 'Top-up charged back', `Chargeback received; ${fmtMoney(recover)} recovered from wallet, ${fmtMoney(shortfall)} shortfall`);
  const w = S.wallets[walletId];
  if (w && shortfall > 0) w.status = 'restricted';
  const c = txn.customerId ? S.customers[txn.customerId] : undefined;
  if (c && shortfall > 0 && !c.restrictions.includes('Chargeback under review')) c.restrictions.push('Chargeback under review');
  raiseException(ctx, 'chargeback', {
    txn,
    amount: shortfall || txn.amount,
    reference: String(txn.meta.gatewayRef),
    account: '2300',
    evidence: [`Chargeback ${fmtMoney(txn.amount)}`, `Recovered from wallet ${fmtMoney(recover)}`, `Shortfall ${fmtMoney(shortfall)} in 2300 Suspense`],
    data: { recovered: recover, shortfall },
  });
  notify(ctx, txn.customerId, 'Top-up reversed', 'Your card issuer reversed a top-up. Please contact support.', txn.id);
  return { ok: true, txnId: txn.id };
}
