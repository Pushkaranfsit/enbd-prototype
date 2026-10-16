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
  txnIdFor,
  walletAvailable,
} from '../core';
import { fmtMoney, pctOf } from '../money';
import type { CommandResult, TimelineStep, Transaction } from '../types';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

export function uc4Steps(pendingEnabled: boolean): TimelineStep[] {
  return [
    step('uc4.eligible', 'Qualifying purchase identified', 'T+0', 0),
    step('uc4.calc', 'Eligibility and cashback calculation', 'T+0', 0),
    step('uc4.pending', pendingEnabled ? 'Cashback pending — visible, not spendable' : 'Pending state (disabled in configuration)', 'Until purchase settles', null, { awaiting: true }),
    step('uc4.available', 'Cashback available — wallet credited', 'T+0 of grant', null),
    step('uc4.funding', 'Operational → Safeguard', 'T+0 of grant', null, { bank: true }),
    step('uc4.receipt', 'Receipt and updated balance', 'T+0 of grant', null),
  ];
}

export function earn(ctx: Ctx, cmd: C<'UC4_EARN'>, idSuffix = ''): CommandResult {
  const S = ctx.S;
  const idemKey = `UC4:${cmd.idempotencyKey}`;
  if (S.idempotency[idemKey]) {
    const existing = S.idempotency[idemKey];
    const t = S.transactions[existing];
    if (t) addNote(ctx, t, `Duplicate cashback trigger for purchase ${cmd.purchaseRef} ignored — no second cashback`);
    audit(ctx, 'Duplicate cashback trigger ignored', 'Transaction', existing, `Purchase ${cmd.purchaseRef}`);
    return { ok: true, txnId: existing, duplicate: true, message: 'Duplicate cashback trigger ignored.' };
  }
  const w = S.wallets[cmd.walletId];
  if (!w) return { ok: false, message: 'Wallet not found' };
  const rate = S.config.cashbackRatePct;
  const amount = pctOf(cmd.purchaseAmount, rate);
  const pendingEnabled = S.config.cashbackPendingEnabled;
  const txn = createTxn(ctx, {
    id: txnIdFor(ctx, idSuffix),
    useCase: 'UC4',
    kind: 'cashback',
    title: `Cashback — ${cmd.merchant}`,
    walletId: w.id,
    customerId: w.customerId,
    amount,
    currency: w.currency,
    status: 'initiated',
    customerStatus: 'Processing',
    settlement: { code: 'na', label: 'Not applicable' },
    businessDate: ctx.today,
    idempotencyKey: cmd.idempotencyKey,
    direction: 'in',
    steps: uc4Steps(pendingEnabled),
    awaiting: pendingEnabled,
    meta: {
      merchant: cmd.merchant,
      purchaseAmount: cmd.purchaseAmount,
      purchaseRef: cmd.purchaseRef,
      purchaseTxnId: cmd.purchaseTxnId,
      ratePct: rate,
      cashbackState: 'calculating',
      cancelled: 0,
      clawedBack: 0,
      campaign: 'Everyday cashback (illustrative)',
    },
  });
  S.idempotency[idemKey] = txn.id;
  addRef(txn, 'Qualifying purchase', cmd.purchaseRef);
  if (cmd.purchaseTxnId && S.transactions[cmd.purchaseTxnId]) {
    S.transactions[cmd.purchaseTxnId].meta.cashbackTxnId = txn.id;
  }
  markStep(ctx, txn, 'uc4.eligible', 'done', `${cmd.merchant} purchase ${fmtMoney(cmd.purchaseAmount)}`);

  const eligible = cmd.scenario !== 'not_eligible' && cmd.purchaseAmount >= S.config.cashbackMinPurchase && w.status === 'active';
  if (!eligible) {
    const reason =
      cmd.scenario === 'not_eligible'
        ? 'Merchant category excluded from the campaign (illustrative)'
        : cmd.purchaseAmount < S.config.cashbackMinPurchase
          ? `Below minimum qualifying purchase ${fmtMoney(S.config.cashbackMinPurchase)}`
          : 'Wallet not active';
    markStep(ctx, txn, 'uc4.calc', 'failed', `Not eligible — ${reason}`);
    for (const k of ['uc4.pending', 'uc4.available', 'uc4.funding', 'uc4.receipt']) markStep(ctx, txn, k, 'skipped', 'Not eligible');
    txn.amount = 0;
    txn.meta.cashbackState = 'not_eligible';
    txn.meta.ineligibleReason = reason;
    setStatus(ctx, txn, 'declined', 'Not eligible for cashback', reason);
    return { ok: true, txnId: txn.id };
  }
  markStep(ctx, txn, 'uc4.calc', 'done', `${fmtMoney(cmd.purchaseAmount)} × ${rate}% = ${fmtMoney(amount)} (illustrative rate)`);

  if (cmd.scenario === 'calc_mismatch') {
    txn.meta.campaignAmount = amount + 100;
    raiseException(ctx, 'cashback_calc_mismatch', {
      txn,
      amount: 100,
      reference: cmd.purchaseRef,
      account: '2400',
      evidence: [`Campaign engine amount ${fmtMoney(amount + 100)}`, `Recalculated ${fmtMoney(amount)}`, 'Recalculated amount used for the pending posting'],
      data: { campaignAmount: amount + 100, recalculated: amount },
    });
    markStep(ctx, txn, 'uc4.calc', 'warning', `Campaign ${fmtMoney(amount + 100)} ≠ recalculated ${fmtMoney(amount)}`);
  }

  if (pendingEnabled) {
    post(ctx, {
      txn,
      stepKey: 'uc4.pending',
      description: 'UC4 cashback earned — pending until the qualifying purchase settles',
      lines: [dr('5200', amount), cr('2400', amount, w.id)],
      ref: cmd.purchaseRef,
      awaiting: true,
    });
    markStep(ctx, txn, 'uc4.pending', 'current', 'Visible, not spendable (Business rule awaiting client confirmation)');
    txn.meta.cashbackState = 'pending';
    setStatus(ctx, txn, 'pending', 'Cashback pending', 'Cashback pending until the qualifying purchase settles');
    notify(ctx, txn.customerId, 'Cashback on its way', `${fmtMoney(amount)} cashback is pending until your ${cmd.merchant} purchase settles.`, txn.id);
  } else {
    markStep(ctx, txn, 'uc4.pending', 'skipped', 'Pending state disabled — direct grant');
    releaseCashback(ctx, txn, 'normal');
  }
  return { ok: true, txnId: txn.id };
}

export function releaseCashback(ctx: Ctx, txn: Transaction, scenario: 'normal' | 'credit_failed' | 'operational_low'): void {
  const S = ctx.S;
  const wasPending = txn.meta.cashbackState === 'pending';
  const amount = txn.amount - Number(txn.meta.cancelled ?? 0);
  if (amount <= 0) return;
  if (scenario === 'credit_failed') {
    markStep(ctx, txn, 'uc4.available', 'failed', 'Wallet credit failed — cashback stays pending; no Operational funding sent');
    raiseException(ctx, 'cashback_credit_failed', { txn, amount, reference: String(txn.meta.purchaseRef), account: '2400' });
    addNote(ctx, txn, 'Wallet credit for cashback failed (simulated)');
    return;
  }
  post(ctx, {
    txn,
    stepKey: 'uc4.available',
    description: wasPending ? 'UC4 cashback becomes available — wallet credited' : 'UC4 T+0 cashback granted — wallet credited',
    lines: wasPending ? [dr('2400', amount, txn.walletId), cr('2100', amount, txn.walletId)] : [dr('5200', amount), cr('2100', amount, txn.walletId)],
    ref: String(txn.meta.purchaseRef),
    awaiting: wasPending,
    businessDate: ctx.today,
  });
  if (wasPending) markStep(ctx, txn, 'uc4.pending', 'done', 'Qualifying purchase settled');
  markStep(ctx, txn, 'uc4.available', 'done', `Granted ${ctx.today} (T+0 of grant)`);
  txn.meta.cashbackState = 'available';
  txn.meta.grantDate = ctx.today;
  const m = {
    txn,
    stepKey: 'uc4.funding',
    from: '1140',
    to: '1100',
    amount,
    timing: 'T+0',
    businessDate: ctx.today,
    description: 'UC4 T+0 Operational funds Safeguard (cashback)',
    clientQuote: CLIENT_QUOTES.uc4_t0,
    lines: [dr('1100', amount), cr('1140', amount)],
  };
  if (scenario === 'operational_low') {
    const mv = requestMovement(ctx, m);
    mv.history.push({ at: ctx.at, note: 'Rejected by bank: Operational balance too low (simulated) — retry required' });
    markStep(ctx, txn, 'uc4.funding', 'failed', 'Operational balance too low — Safeguard not funded');
    raiseException(ctx, 'cashback_funding_missing', {
      txn,
      amount,
      reference: mv.id,
      account: '1100',
      evidence: ['Wallet credited with cashback', 'Operational → Safeguard movement not confirmed', 'Creates a safeguarding shortfall until funded'],
      data: { movementId: mv.id },
    });
    setSettlement(txn, 'failed', 'Operational funding missing');
  } else {
    moveNow(ctx, m);
    markStep(ctx, txn, 'uc4.funding', 'done');
    setSettlement(txn, 'settled', 'Funded from Operational (T+0)');
    txn.reconStatus = 'matched';
  }
  markStep(ctx, txn, 'uc4.receipt', 'done');
  setStatus(ctx, txn, 'completed', 'Cashback added', `Cashback ${fmtMoney(amount)} credited to wallet`);
  notify(ctx, txn.customerId, 'Cashback added', `${fmtMoney(amount)} cashback is now in your wallet.`, txn.id);
  audit(ctx, 'Cashback granted', 'Transaction', txn.id, `${fmtMoney(amount)} credited; Operational → Safeguard ${scenario === 'operational_low' ? 'failed' : 'confirmed'}`);
  void S;
}

export function release(ctx: Ctx, cmd: C<'UC4_RELEASE'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.meta.cashbackState !== 'pending') return { ok: false, message: 'Only pending cashback can be released.' };
  releaseCashback(ctx, txn, cmd.scenario);
  return { ok: true, txnId: txn.id };
}

/** Purchase refunded: cancel pending cashback or claw back available cashback. (awaiting) */
export function purchaseRefunded(ctx: Ctx, cmd: C<'UC4_PURCHASE_REFUNDED'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  const purchase = Number(txn.meta.purchaseAmount ?? 0);
  if (!purchase) return { ok: false, message: 'No qualifying purchase on this cashback.' };
  const ratio = Math.min(1, cmd.refundAmount / purchase);
  const remaining = txn.amount - Number(txn.meta.cancelled ?? 0) - Number(txn.meta.clawedBack ?? 0);
  const affected = Math.min(remaining, Math.round(txn.amount * ratio));
  if (affected <= 0) return { ok: false, message: 'Nothing left to cancel or claw back.' };
  const state = txn.meta.cashbackState;
  if (state === 'pending') {
    txn.steps.push(step('uc4.cancel', 'Pending cashback cancelled — purchase refunded', 'On refund', null, { awaiting: true }));
    post(ctx, {
      txn,
      stepKey: 'uc4.cancel',
      description: 'UC4 clawback before available — pending cashback cancelled',
      lines: [dr('2400', affected, txn.walletId), cr('5200', affected)],
      ref: String(txn.meta.purchaseRef),
      awaiting: true,
      businessDate: ctx.today,
    });
    txn.meta.cancelled = Number(txn.meta.cancelled ?? 0) + affected;
    const full = txn.amount - Number(txn.meta.cancelled) <= 0;
    markStep(ctx, txn, 'uc4.cancel', 'done', `${fmtMoney(affected)} cancelled (${full ? 'full' : 'partial'} refund)`);
    if (full) {
      txn.meta.cashbackState = 'cancelled';
      for (const k of ['uc4.pending', 'uc4.available', 'uc4.funding', 'uc4.receipt']) markStep(ctx, txn, k, 'skipped', 'Cancelled before available');
      setStatus(ctx, txn, 'cancelled', 'Cashback cancelled — purchase refunded', 'Pending cashback cancelled; no wallet or bank movement');
    } else {
      setStatus(ctx, txn, 'pending', 'Cashback pending (reduced)', `Partial refund — pending cashback reduced by ${fmtMoney(affected)}`);
    }
  } else if (state === 'available') {
    const avail = cmd.assumeAvailable ?? walletAvailable(S, txn.walletId!);
    const recover = Math.max(0, Math.min(avail, affected));
    if (cmd.assumeAvailable !== undefined) addNote(ctx, txn, `Simulated: customer has already spent the funds — only ${fmtMoney(Math.max(0, cmd.assumeAvailable))} recoverable`);
    const shortfall = affected - recover;
    txn.steps.push(step('uc4.clawback', 'Cashback clawed back from wallet', 'On refund', null, { awaiting: true }));
    txn.steps.push(step('uc4.clawback_return', 'Safeguard → Operational (clawed-back money returned)', 'On refund', null, { awaiting: true, bank: true }));
    if (recover > 0) {
      post(ctx, {
        txn,
        stepKey: 'uc4.clawback',
        description: 'UC4 clawback after available — wallet debited',
        lines: [dr('2100', recover, txn.walletId), cr('5200', recover)],
        ref: String(txn.meta.purchaseRef),
        awaiting: true,
        businessDate: ctx.today,
      });
      moveNow(ctx, {
        txn,
        stepKey: 'uc4.clawback_return',
        from: '1100',
        to: '1140',
        amount: recover,
        timing: 'On clawback',
        businessDate: ctx.today,
        description: 'UC4 clawed-back money returned Safeguard → Operational',
        lines: [dr('1140', recover), cr('1100', recover)],
        awaiting: true,
      });
      markStep(ctx, txn, 'uc4.clawback_return', 'done');
    } else {
      markStep(ctx, txn, 'uc4.clawback_return', 'skipped', 'Nothing recovered');
    }
    markStep(ctx, txn, 'uc4.clawback', shortfall ? 'warning' : 'done', `Recovered ${fmtMoney(recover)}${shortfall ? `; shortfall ${fmtMoney(shortfall)}` : ''}`);
    txn.meta.clawedBack = Number(txn.meta.clawedBack ?? 0) + recover;
    txn.meta.cashbackState = 'clawed_back';
    setStatus(ctx, txn, 'clawed_back', 'Cashback reversed — purchase refunded', `Clawback ${fmtMoney(recover)} from wallet`);
    if (shortfall > 0) {
      raiseException(ctx, 'clawback_shortfall', {
        txn,
        amount: shortfall,
        reference: String(txn.meta.purchaseRef),
        account: '5200',
        evidence: [`Clawback due ${fmtMoney(affected)}`, `Wallet available ${fmtMoney(recover)}`, `Unrecovered ${fmtMoney(shortfall)}`],
        data: { shortfall },
      });
    }
    notify(ctx, txn.customerId, 'Cashback reversed', `Your purchase was refunded, so ${fmtMoney(recover)} cashback was reversed.`, txn.id);
  } else {
    return { ok: false, message: `Cashback is ${state}; nothing to cancel or claw back.` };
  }
  audit(ctx, 'Cashback clawback/cancel', 'Transaction', txn.id, `Purchase refund ${fmtMoney(cmd.refundAmount)}; affected ${fmtMoney(affected)}`);
  return { ok: true, txnId: txn.id };
}
