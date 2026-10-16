import { domesticSettlementBank, NO_SAFEGUARD_MOVEMENT, partnerBank, type DemoConfig } from '../../config/business';
import { CLIENT_QUOTES } from '../clientProcess';
import type { Command } from '../commands';
import {
  addNote,
  addRef,
  audit,
  closeHolds,
  confirmMovement,
  createTxn,
  cr,
  Ctx,
  dr,
  getTxn,
  markStep,
  movementFor,
  moveNow,
  notify,
  openExceptions,
  placeHold,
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
import { earn, purchaseRefunded, releaseCashback } from './uc4';
import { ATM_LOCATION_LABEL, atmFee, canUseAtm, chargeCardFee, TOKEN_WALLET_LABEL } from './cards';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

const ISSUER = 'Issuer processor (name to be confirmed) — simulated';
const VISA_FILE = 'Visa settlement file via issuer processor — simulated';
const VISA_REFUND_FILE = 'Visa refund file via issuer processor — simulated';
const FAB_FEED = `${domesticSettlementBank.short} data feed (to be confirmed) — simulated`;

export function classifyRegion(config: DemoConfig, merchantCountry: string, originalCurrency: string): 'domestic' | 'international' {
  const ae = merchantCountry.toUpperCase() === 'AE';
  if (config.domesticRule === 'merchant_country_ae_and_aed') return ae && originalCurrency === 'AED' ? 'domestic' : 'international';
  return ae ? 'domestic' : 'international';
}

export function uc5PurchaseSteps(region: 'domestic' | 'international'): TimelineStep[] {
  return [
    step('uc5.card', 'Card and controls checked', 'T', 0),
    step('uc5.auth', 'Authorization approved — wallet hold placed', 'T', 0),
    step('uc5.rule', NO_SAFEGUARD_MOVEMENT, 'T → T+1', 0),
    step('uc5.visa_settle', 'Visa settlement', 'T+1', 1),
    step('uc5.file', 'Settlement file received and processed — hold becomes final debit', 'T+2', 2),
    step('uc5.safeguard', 'Safeguard → Visa Settlement (settlement value)', 'T+2', 2, { bank: true }),
    step('uc5.interchange', 'Interchange and fee revenue credited to Operational', 'With settlement', 2, { bank: true }),
    region === 'domestic'
      ? step('uc5.route', `Visa Settlement → ${domesticSettlementBank.short} Settlement; settled`, 'After T+2', 3, { bank: true, awaiting: true })
      : step('uc5.route', 'Auto-debited from the dedicated international settlement account', 'After T+2', 3, { bank: true, awaiting: true }),
    step('uc5.complete', 'End of purchase cycle', 'After T+2', 3),
  ];
}

export function uc5RefundSteps(region: 'domestic' | 'international'): TimelineStep[] {
  return [
    step('uc5r.request', 'Customer requests refund with the merchant', 'T+5 (example)', 5),
    step('uc5r.merchant', 'Merchant refunds through the Visa network', 'T+7 (T+2 after that)', 7),
    step('uc5r.file', 'Refund file received and processed — "Refund processing"', 'T+8 (T+1 after that)', 8),
    region === 'domestic'
      ? step('uc5r.land', `Refund lands in ${domesticSettlementBank.short} Settlement`, 'After file', 8, { bank: true })
      : step('uc5r.land', `Refund lands in Visa Settlement at ${partnerBank.short}`, 'After file', 8, { bank: true }),
    step('uc5r.operational', 'Operational returns interchange and fee revenue', 'After file', 8, { bank: true, awaiting: true }),
    step('uc5r.safeguard', 'Credit Safeguard', 'Then', 8, { bank: true }),
    step('uc5r.credit', 'Customer wallet credited — "Refund processed"', 'Then', 8),
  ];
}

const PURCHASE_AFTER_AUTH = ['uc5.rule', 'uc5.visa_settle', 'uc5.file', 'uc5.safeguard', 'uc5.interchange', 'uc5.route', 'uc5.complete'];

/* ---------------------------------------------------------------- purchase */

export function authorize(ctx: Ctx, cmd: C<'UC5_AUTHORIZE'>): CommandResult {
  const S = ctx.S;
  const authKey = `auth:${cmd.authId}`;
  if (S.processedMessages[authKey]) {
    const original = S.transactions[S.processedMessages[authKey]];
    if (original) duplicateAuth(ctx, original);
    return { ok: true, txnId: S.processedMessages[authKey], duplicate: true, message: 'Duplicate authorization notification ignored — no second hold.' };
  }
  const w = S.wallets[cmd.walletId];
  const card = S.cards[cmd.cardId];
  if (!w || !card) return { ok: false, message: 'Wallet or card not found' };
  const region = classifyRegion(S.config, cmd.merchantCountry, cmd.originalCurrency);
  const interchange = pctOf(cmd.amount, S.config.interchangeRatePct);
  const txn = createTxn(ctx, {
    useCase: 'UC5',
    kind: 'visa_purchase',
    title: cmd.merchant,
    walletId: w.id,
    customerId: w.customerId,
    amount: cmd.amount,
    currency: w.currency,
    status: 'initiated',
    customerStatus: 'Processing',
    settlement: { code: 'na', label: 'Not applicable' },
    businessDate: ctx.today,
    direction: 'out',
    steps: uc5PurchaseSteps(region),
    awaiting: true,
    meta: {
      merchant: cmd.merchant,
      merchantCountry: cmd.merchantCountry,
      mcc: cmd.mcc,
      channel: cmd.channel,
      originalAmount: cmd.originalAmount,
      originalCurrency: cmd.originalCurrency,
      region,
      authId: cmd.authId,
      cardId: card.id,
      cardLast4: card.last4,
      interchange,
      scenario: cmd.scenario,
    },
  });
  S.processedMessages[authKey] = txn.id;
  addRef(txn, 'Authorization ID', cmd.authId);
  addRef(txn, 'Card', `Visa •••• ${card.last4}`);

  const decline = (reason: string, toolNote: string) => {
    markStep(ctx, txn, 'uc5.auth', 'failed', reason);
    for (const k of PURCHASE_AFTER_AUTH) markStep(ctx, txn, k, 'skipped', 'Not reached — declined');
    setStatus(ctx, txn, 'declined', 'Declined', `${reason} (${toolNote})`);
    S.external.push({
      id: ctx.id('EXT'),
      type: 'issuer_authorization',
      source: ISSUER,
      txnId: txn.id,
      reference: cmd.authId,
      amount: cmd.amount,
      currency: txn.currency,
      receivedAt: ctx.at,
      businessDate: ctx.today,
      status: 'processed',
      details: { response: 'DECLINED', reason },
    });
    notify(ctx, txn.customerId, 'Card payment declined', `${cmd.merchant}: ${reason}.`, txn.id);
  };

  // Card controls (FAB is never part of the authorization path).
  const isAtm = cmd.channel === 'atm';
  const fee = isAtm ? atmFee(S.config, cmd.atmLocation ?? 'uae') : 0;
  if (isAtm) {
    txn.meta.atmLocation = cmd.atmLocation ?? 'uae';
    txn.meta.atmFee = fee;
  }
  if (cmd.wallet) txn.meta.tokenWallet = TOKEN_WALLET_LABEL[cmd.wallet];
  if (card.status === 'frozen') {
    markStep(ctx, txn, 'uc5.card', 'failed', 'Card frozen by customer');
    decline('Card is frozen', 'card control');
    return { ok: true, txnId: txn.id };
  }
  if (card.status === 'blocked') {
    markStep(ctx, txn, 'uc5.card', 'failed', 'Card blocked');
    decline('Card is blocked', 'card blocked');
    return { ok: true, txnId: txn.id };
  }
  if (isAtm && !canUseAtm(card)) {
    markStep(ctx, txn, 'uc5.card', 'failed', 'No active physical card / ATM use off / PIN not set');
    decline(card.controls.atm ? 'Physical card not active' : 'ATM withdrawals are turned off', 'card control');
    return { ok: true, txnId: txn.id };
  }
  if (cmd.wallet && !card.tokens.some((t) => t.wallet === cmd.wallet)) {
    markStep(ctx, txn, 'uc5.card', 'failed', `Card not added to ${TOKEN_WALLET_LABEL[cmd.wallet]}`);
    decline(`Card not added to ${TOKEN_WALLET_LABEL[cmd.wallet]}`, 'token');
    return { ok: true, txnId: txn.id };
  }
  if (cmd.channel === 'online' && !card.controls.online) {
    markStep(ctx, txn, 'uc5.card', 'failed', 'Online payments disabled');
    decline('Online payments are turned off', 'card control');
    return { ok: true, txnId: txn.id };
  }
  if (cmd.channel === 'in_store' && cmd.wallet && !card.controls.contactless) {
    markStep(ctx, txn, 'uc5.card', 'failed', 'Contactless disabled');
    decline('Contactless payments are turned off', 'card control');
    return { ok: true, txnId: txn.id };
  }
  if (region === 'international' && !card.controls.international) {
    markStep(ctx, txn, 'uc5.card', 'failed', 'International payments disabled');
    decline('International payments are turned off', 'card control');
    return { ok: true, txnId: txn.id };
  }
  markStep(ctx, txn, 'uc5.card', 'done', `${region === 'domestic' ? 'Domestic' : 'International'}${isAtm ? ` ATM (${ATM_LOCATION_LABEL[cmd.atmLocation ?? 'uae']})` : ''} (rule awaiting client confirmation)`);
  if (cmd.scenario === 'declined') {
    decline('Declined by the issuer processor', 'simulated decline');
    return { ok: true, txnId: txn.id };
  }
  if (walletAvailable(S, w.id) < cmd.amount + fee) {
    decline('Insufficient available balance', 'available balance check');
    return { ok: true, txnId: txn.id };
  }
  const spent = cardSpend(S, card.walletId, ctx.today);
  const lim = S.config;
  const limitHit = cmd.amount > lim.cardLimitPerTxn ? 'per-transaction' : spent.day + cmd.amount > lim.cardLimitDaily ? 'daily' : spent.month + cmd.amount > lim.cardLimitMonthly ? 'monthly' : null;
  if (limitHit) {
    decline(`Card ${limitHit} limit exceeded`, 'card limit');
    return { ok: true, txnId: txn.id };
  }

  placeHold(ctx, w.id, txn, cmd.amount, 'card_authorization', `Authorization ${cmd.authId}`);
  S.external.push({
    id: ctx.id('EXT'),
    type: 'issuer_authorization',
    source: ISSUER,
    txnId: txn.id,
    reference: cmd.authId,
    amount: cmd.amount,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: ctx.today,
    status: 'processed',
    details: { response: cmd.scenario === 'timeout' ? 'NO RESPONSE RECORDED' : 'APPROVED', merchant: cmd.merchant },
  });
  if (cmd.scenario === 'timeout') {
    markStep(ctx, txn, 'uc5.auth', 'warning', 'Unknown response — provisional hold placed to protect the balance');
    setStatus(ctx, txn, 'unknown', 'Pending', 'Authorization timeout / unknown response (simulated)');
    raiseException(ctx, 'auth_timeout', { txn, amount: cmd.amount, reference: cmd.authId, evidence: ['Provisional hold placed', 'No final response recorded'] });
  } else {
    markStep(ctx, txn, 'uc5.auth', 'done', `Hold ${fmtMoney(cmd.amount)} placed; available balance reduced`);
    setStatus(ctx, txn, 'authorized', 'Pending', 'Authorization approved; wallet hold placed');
  }
  markStep(ctx, txn, 'uc5.rule', 'current', `${NO_SAFEGUARD_MOVEMENT} The wallet ledger balance and Safeguard are unchanged; only available balance is reduced.`);
  setSettlement(txn, 'waiting', 'Awaiting Visa settlement (T+1)');
  notify(ctx, txn.customerId, 'Card payment pending', `${cmd.merchant} ${fmtMoney(cmd.amount)} — pending until settlement.`, txn.id);
  audit(ctx, 'Visa authorization', 'Transaction', txn.id, `${cmd.merchant} ${fmtMoney(cmd.amount)} — hold placed (no Safeguard movement)`);
  if (isAtm && fee > 0 && cmd.scenario !== 'timeout') {
    const ft = chargeCardFee(ctx, card, fee, `ATM withdrawal fee — ${ATM_LOCATION_LABEL[cmd.atmLocation ?? 'uae']}`, 'card.atm_fee', { atmLocation: cmd.atmLocation ?? 'uae', purchaseTxnId: txn.id });
    if (ft) txn.meta.atmFeeTxnId = ft.id;
  }

  if (cmd.scenario === 'duplicate_notification') duplicateAuth(ctx, txn);
  if (cmd.linkCashback) {
    earn(
      ctx,
      {
        type: 'UC4_EARN',
        walletId: w.id,
        merchant: cmd.merchant,
        purchaseAmount: cmd.amount,
        purchaseRef: cmd.authId,
        purchaseTxnId: txn.id,
        scenario: 'normal',
        idempotencyKey: `CB-${cmd.authId}`,
      },
      '-CB',
    );
  }
  return { ok: true, txnId: txn.id };
}

/** Card spend for limit checks: approved / settled card transactions today and this month. */
export function cardSpend(S: Ctx['S'], walletId: string, today: string): { day: number; month: number } {
  let day = 0;
  let month = 0;
  for (const t of Object.values(S.transactions)) {
    if (t.kind !== 'visa_purchase' || t.walletId !== walletId) continue;
    if (!['authorized', 'settled', 'completed', 'unknown'].includes(t.status)) continue;
    const d = t.createdAt.slice(0, 10);
    if (d === today) day += t.amount;
    if (d.slice(0, 7) === today.slice(0, 7)) month += t.amount;
  }
  return { day, month };
}

function duplicateAuth(ctx: Ctx, txn: Transaction): void {
  ctx.S.external.push({
    id: ctx.id('EXT'),
    type: 'issuer_authorization',
    source: ISSUER,
    txnId: txn.id,
    reference: String(txn.meta.authId),
    amount: txn.amount,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: ctx.today,
    status: 'ignored_duplicate',
    details: { response: 'APPROVED (duplicate message)' },
  });
  addNote(ctx, txn, 'Duplicate authorization notification ignored — no second hold placed');
  raiseException(ctx, 'duplicate_webhook', {
    txn,
    amount: txn.amount,
    reference: String(txn.meta.authId),
    status: 'resolved',
    resolution: 'Duplicate authorization ignored by authorization ID. No second hold.',
    titleSuffix: 'duplicate Visa authorization notification',
  });
}

export function authReplay(ctx: Ctx, cmd: C<'UC5_AUTH_REPLAY'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  duplicateAuth(ctx, txn);
  return { ok: true, txnId: txn.id, duplicate: true, message: 'Duplicate authorization notification ignored.' };
}

export function authResolve(ctx: Ctx, cmd: C<'UC5_AUTH_RESOLVE'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'unknown') return { ok: false, message: 'Only unknown-status authorizations can be resolved.' };
  if (cmd.result === 'approved') {
    markStep(ctx, txn, 'uc5.auth', 'done', 'Issuer processor confirmed: approved — hold kept');
    setStatus(ctx, txn, 'authorized', 'Pending', 'Status query: authorization approved');
    resolveTxnExceptions(ctx, txn, 'auth_timeout', 'Issuer processor confirmed approval; provisional hold kept');
  } else {
    closeHolds(ctx, txn.id, 'released', 'Authorization declined after status query');
    markStep(ctx, txn, 'uc5.auth', 'failed', 'Issuer processor confirmed: declined — hold released');
    for (const k of PURCHASE_AFTER_AUTH) markStep(ctx, txn, k, 'skipped', 'Declined');
    setStatus(ctx, txn, 'declined', 'Declined', 'Status query: declined; provisional hold released');
    setSettlement(txn, 'na', 'Not applicable');
    resolveTxnExceptions(ctx, txn, 'auth_timeout', 'Issuer processor confirmed decline; hold released');
  }
  return { ok: true, txnId: txn.id };
}

export function holdRelease(ctx: Ctx, cmd: C<'UC5_HOLD_RELEASE'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (!['authorized', 'unknown'].includes(txn.status)) return { ok: false, message: 'Hold can be released only before the settlement file is processed.' };
  const released = closeHolds(ctx, txn.id, cmd.reason === 'expiry' ? 'expired' : 'released', cmd.reason === 'expiry' ? `Hold expired after ${ctx.S.config.holdExpiryDays} days without settlement` : 'Authorization reversal received');
  for (const k of PURCHASE_AFTER_AUTH) markStep(ctx, txn, k, 'skipped', cmd.reason === 'expiry' ? 'Hold expired' : 'Reversed');
  setStatus(ctx, txn, 'reversed', 'Payment reversed — hold released', `${cmd.reason === 'expiry' ? 'Hold expiry' : 'Authorization reversal'}: ${fmtMoney(released)} released`);
  setSettlement(txn, 'na', 'No settlement — hold released');
  const cbId = txn.meta.cashbackTxnId as string | undefined;
  if (cbId && ctx.S.transactions[cbId]?.meta.cashbackState === 'pending') {
    purchaseRefunded(ctx, { type: 'UC4_PURCHASE_REFUNDED', txnId: cbId, refundAmount: txn.amount });
  }
  notify(ctx, txn.customerId, 'Card payment reversed', `${txn.title}: ${fmtMoney(released)} is available again.`, txn.id);
  return { ok: true, txnId: txn.id };
}

export function visaSettlement(ctx: Ctx, cmd: C<'UC5_VISA_SETTLEMENT'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'authorized') return { ok: false, message: 'Visa settlement applies to an authorized purchase.' };
  if (txn.steps.find((s) => s.key === 'uc5.visa_settle')?.status === 'done') return { ok: false, message: 'Visa settlement already simulated.' };
  markStep(ctx, txn, 'uc5.visa_settle', 'done', `T+1 ${addDays(txn.businessDate, 1)} — Visa settled; still ${NO_SAFEGUARD_MOVEMENT.toLowerCase()}`);
  markStep(ctx, txn, 'uc5.file', 'current');
  setSettlement(txn, 'in_progress', 'Visa settled (T+1) — awaiting settlement file (T+2)');
  addNote(ctx, txn, 'T+1 Visa settlement simulated. No Safeguard movement until the T+2 file is processed.');
  return { ok: true, txnId: txn.id };
}

export function settlementFile(ctx: Ctx, cmd: C<'UC5_SETTLEMENT_FILE'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.status !== 'authorized') return { ok: false, message: 'Settlement file applies to an authorized purchase (hold active).' };
  const t2 = addDays(txn.businessDate, 2);
  const wasOverdue = txn.settlement.code === 'overdue';
  if (txn.steps.find((s) => s.key === 'uc5.visa_settle')?.status !== 'done') {
    markStep(ctx, txn, 'uc5.visa_settle', 'done', 'T+1 Visa settlement');
  }
  if (cmd.scenario === 'missing') {
    markStep(ctx, txn, 'uc5.file', 'warning', 'T+2 settlement file not received');
    setSettlement(txn, 'overdue', 'Settlement file overdue (T+2)');
    if (!openExceptions(S, txn.id, 'visa_file_missing').length) {
      raiseException(ctx, 'visa_file_missing', {
        txn,
        amount: txn.amount,
        reference: String(txn.meta.authId),
        evidence: ['Hold still active', 'No settlement file line for this authorization', `${NO_SAFEGUARD_MOVEMENT}`],
      });
    }
    return { ok: true, txnId: txn.id };
  }
  const settled = cmd.scenario === 'amount_differs' ? txn.amount + pctOf(txn.amount, 2.3) : (cmd.settledAmount ?? txn.amount);
  const fileName = `VISA_SETTLEMENT_${t2.replace(/-/g, '')}.dat`;
  S.external.push({
    id: ctx.id('EXT'),
    type: 'visa_settlement_file',
    source: VISA_FILE,
    txnId: txn.id,
    reference: String(txn.meta.authId),
    amount: settled,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: t2,
    fileName,
    status: cmd.scenario === 'amount_differs' ? 'mismatch' : wasOverdue ? 'late' : 'processed',
    details: { authorized: txn.amount, settled, region: String(txn.meta.region), settlementCurrency: S.config.settlementCurrency },
  });
  addRef(txn, 'Settlement file', fileName);
  closeHolds(ctx, txn.id, 'converted', 'Converted to final debit on settlement file');
  post(ctx, {
    txn,
    stepKey: 'uc5.file',
    description: 'UC5 T+2 settlement file processed — hold becomes final wallet debit',
    lines: [dr('2100', settled, txn.walletId), cr('2200', settled)],
    ref: String(txn.meta.authId),
    businessDate: t2,
  });
  markStep(ctx, txn, 'uc5.rule', 'done', 'Rule respected: Safeguard untouched until the T+2 file');
  markStep(ctx, txn, 'uc5.file', cmd.scenario === 'amount_differs' ? 'warning' : 'done', cmd.scenario === 'amount_differs' ? `Settled ${fmtMoney(settled)} ≠ authorized ${fmtMoney(txn.amount)}` : `Final debit ${fmtMoney(settled)}`);
  moveNow(ctx, {
    txn,
    stepKey: 'uc5.safeguard',
    from: '1100',
    to: '1150',
    amount: settled,
    timing: 'T+2',
    businessDate: t2,
    description: 'UC5 T+2 Safeguard funds Visa Settlement',
    clientQuote: CLIENT_QUOTES.uc5_t2,
    lines: [dr('1150', settled), cr('1100', settled)],
  }, { late: wasOverdue });
  markStep(ctx, txn, 'uc5.safeguard', 'done');
  const interchange = pctOf(settled, S.config.interchangeRatePct);
  txn.meta.interchange = interchange;
  moveNow(ctx, {
    txn,
    stepKey: 'uc5.interchange',
    from: 'EXT:VISA',
    to: '1140',
    amount: interchange,
    timing: 'With settlement',
    businessDate: t2,
    description: 'UC5 interchange and fee revenue credited to Operational (illustrative rate)',
    clientQuote: CLIENT_QUOTES.uc5_revenue,
    lines: [dr('1140', interchange), cr('4200', interchange)],
  });
  markStep(ctx, txn, 'uc5.interchange', 'done', `${fmtMoney(interchange)} (illustrative ${S.config.interchangeRatePct}%)`);
  if (settled !== txn.amount) {
    txn.meta.settledAmount = settled;
    raiseException(ctx, 'settled_amount_mismatch', {
      txn,
      amount: settled - txn.amount,
      reference: String(txn.meta.authId),
      evidence: [`Authorized ${fmtMoney(txn.amount)}`, `Settled ${fmtMoney(settled)}`, `Difference ${fmtMoney(settled - txn.amount)}`],
      data: { authorized: txn.amount, settled },
    });
  }
  setStatus(ctx, txn, 'settled', 'Payment completed', `Settlement file processed (${wasOverdue ? 'late' : 'T+2'}); Safeguard → Visa Settlement confirmed`);
  setSettlement(txn, 'in_progress', txn.meta.region === 'domestic' ? `Awaiting transfer to ${domesticSettlementBank.short} Settlement` : 'Awaiting auto-debit from international account');
  markStep(ctx, txn, 'uc5.route', 'current');
  if (wasOverdue) resolveTxnExceptions(ctx, txn, 'visa_file_missing', 'Late settlement file received and processed');
  const cbId = txn.meta.cashbackTxnId as string | undefined;
  if (cbId && S.transactions[cbId]?.meta.cashbackState === 'pending') {
    releaseCashback(ctx, S.transactions[cbId], 'normal');
    addNote(ctx, txn, `Qualifying purchase settled — linked cashback ${cbId} released`);
  }
  audit(ctx, 'Visa settlement file processed', 'Transaction', txn.id, `Final debit ${fmtMoney(settled)}; Safeguard → Visa Settlement`);
  return { ok: true, txnId: txn.id };
}

function fabRecord(ctx: Ctx, txn: Transaction, amount: number, status: 'processed' | 'ignored_duplicate' | 'late', ref: string): void {
  ctx.S.external.push({
    id: ctx.id('EXT'),
    type: 'fab_record',
    source: FAB_FEED,
    txnId: txn.id,
    reference: ref,
    amount,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: addDays(txn.businessDate, 3),
    status,
    details: { feed: 'Statement / report / confirmation — to be confirmed' },
  });
}

/** Called once the Visa Settlement → FAB movement is confirmed. */
export function completeDomesticRoute(ctx: Ctx, txn: Transaction, late = false): void {
  const settled = Number(txn.meta.settledAmount ?? txn.amount);
  fabRecord(ctx, txn, settled, late ? 'late' : 'processed', String(txn.meta.authId));
  if (ctx.S.config.fabClientOwned) {
    moveNow(ctx, {
      txn,
      stepKey: 'uc5.route',
      from: '1160',
      to: 'EXT:VISA',
      amount: settled,
      timing: 'After T+2',
      businessDate: addDays(txn.businessDate, 3),
      description: `UC5 domestic purchase settled from ${domesticSettlementBank.short} Settlement`,
      clientQuote: CLIENT_QUOTES.uc5_after_t2,
      lines: [dr('2200', settled), cr('1160', settled)],
      awaiting: true,
    });
  }
  finishPurchase(ctx, txn, late ? `Domestic settlement confirmed by ${domesticSettlementBank.short} record (late)` : `Domestic settlement confirmed by ${domesticSettlementBank.short} record`);
}

function finishPurchase(ctx: Ctx, txn: Transaction, note: string): void {
  markStep(ctx, txn, 'uc5.route', 'done', note);
  markStep(ctx, txn, 'uc5.complete', 'done');
  setStatus(ctx, txn, 'completed', 'Payment completed', `End of purchase cycle — ${note}`);
  setSettlement(txn, 'settled', 'End of purchase cycle');
  if (!ctx.S.exceptions || !txn.exceptionIds.some((id) => ctx.S.exceptions[id]?.status !== 'resolved')) txn.reconStatus = 'matched';
}

export function route(ctx: Ctx, cmd: C<'UC5_ROUTE'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.status !== 'settled') return { ok: false, message: 'Routing happens after the T+2 settlement file is processed.' };
  if (movementFor(S, txn.id, 'uc5.route') || movementFor(S, txn.id, 'uc5.route_fab')) return { ok: false, message: 'Routing already started for this purchase.' };
  const settled = Number(txn.meta.settledAmount ?? txn.amount);
  const after = addDays(txn.businessDate, 3);
  if (txn.meta.region === 'international' || cmd.scenario === 'misrouted') {
    moveNow(ctx, {
      txn,
      stepKey: 'uc5.route',
      from: '1170',
      to: 'EXT:VISA',
      amount: settled,
      timing: 'After T+2',
      businessDate: after,
      description: 'UC5 international purchase auto-debited from the dedicated settlement account',
      clientQuote: CLIENT_QUOTES.uc5_after_t2,
      lines: [dr('2200', settled), cr('1170', settled)],
      awaiting: true,
    });
    if (cmd.scenario === 'misrouted' && txn.meta.region === 'domestic') {
      markStep(ctx, txn, 'uc5.route', 'warning', 'Domestic purchase was auto-debited from the international account');
      setStatus(ctx, txn, 'completed', 'Payment completed', 'Settled via the wrong route (misrouted) — under investigation');
      setSettlement(txn, 'settled', 'Settled — route under investigation');
      markStep(ctx, txn, 'uc5.complete', 'warning', 'Misrouted');
      raiseException(ctx, 'misrouted', {
        txn,
        amount: settled,
        reference: String(txn.meta.authId),
        account: '1170',
        evidence: [
          'Platform classification: domestic (rule awaiting client confirmation)',
          'Bank record: auto-debit on dedicated international account',
          `Settlement value ${fmtMoney(settled)} still in Visa Settlement instead of moving to ${domesticSettlementBank.short}`,
        ],
        data: { settled },
      });
      return { ok: true, txnId: txn.id };
    }
    finishPurchase(ctx, txn, 'International purchase auto-debited from the dedicated settlement account');
    return { ok: true, txnId: txn.id };
  }
  // Domestic route.
  if (!S.config.fabClientOwned) {
    moveNow(ctx, {
      txn,
      stepKey: 'uc5.route',
      from: '1150',
      to: 'EXT:VISA',
      amount: settled,
      timing: 'After T+2',
      businessDate: after,
      description: `UC5 domestic settlement via ${domesticSettlementBank.short} (account not client-owned — single entry)`,
      clientQuote: CLIENT_QUOTES.uc5_after_t2,
      lines: [dr('2200', settled), cr('1150', settled)],
      awaiting: true,
    });
    fabRecord(ctx, txn, settled, 'processed', String(txn.meta.authId));
    finishPurchase(ctx, txn, `Domestic settlement via ${domesticSettlementBank.short} (not client-owned configuration)`);
    return { ok: true, txnId: txn.id };
  }
  const mv = requestMovement(ctx, {
    txn,
    stepKey: 'uc5.route_fab',
    from: '1150',
    to: '1160',
    amount: settled,
    timing: 'After T+2',
    businessDate: after,
    description: `UC5 domestic: Visa Settlement → ${domesticSettlementBank.short} Settlement`,
    clientQuote: CLIENT_QUOTES.uc5_after_t2,
    lines: [dr('1160', settled), cr('1150', settled)],
    awaiting: true,
  });
  if (cmd.scenario === 'fab_missing') {
    markStep(ctx, txn, 'uc5.route', 'warning', `Transfer to ${domesticSettlementBank.short} requested — no ${domesticSettlementBank.short} record received`);
    setSettlement(txn, 'overdue', `${domesticSettlementBank.short} settlement missing`);
    raiseException(ctx, 'fab_settlement_missing', {
      txn,
      amount: settled,
      reference: String(txn.meta.authId),
      account: '1160',
      evidence: [`Movement ${mv.id} requested`, `No ${domesticSettlementBank.short} data-feed record (feed to be confirmed)`],
      data: { movementId: mv.id },
    });
    return { ok: true, txnId: txn.id };
  }
  confirmMovement(ctx, mv.id, { late: cmd.scenario === 'fab_late' });
  completeDomesticRoute(ctx, txn, cmd.scenario === 'fab_late');
  if (cmd.scenario === 'fab_late') {
    raiseException(ctx, 'fab_settlement_late', { txn, amount: settled, reference: String(txn.meta.authId), account: '1160', evidence: [`${domesticSettlementBank.short} record received after the expected window`] });
  }
  if (cmd.scenario === 'fab_duplicate') {
    fabRecord(ctx, txn, settled, 'ignored_duplicate', String(txn.meta.authId));
    addNote(ctx, txn, `Duplicate ${domesticSettlementBank.short} record received — not posted twice`);
    raiseException(ctx, 'fab_settlement_duplicate', {
      txn,
      amount: settled,
      reference: String(txn.meta.authId),
      account: '1160',
      evidence: [`Two ${domesticSettlementBank.short} records with the same reference`, 'Only one posting made'],
    });
  }
  return { ok: true, txnId: txn.id };
}

export function visaFees(ctx: Ctx, cmd: C<'UC5_VISA_FEES'>): CommandResult {
  const txn = createTxn(ctx, {
    useCase: 'UC5',
    kind: 'visa_fee',
    title: `Visa fees — ${cmd.period}`,
    amount: cmd.amount,
    currency: ctx.S.config.currency,
    status: 'completed',
    customerStatus: 'Posted',
    settlement: { code: 'settled', label: 'Debited from Operational' },
    businessDate: ctx.today,
    direction: 'none',
    steps: [step('uc5.visa_fees', 'Visa fees debited from Operational', 'Monthly / quarterly', 0, { bank: true })],
    meta: { period: cmd.period, invoice: `VISA-FEES-${cmd.period.replace(/\s+/g, '-').toUpperCase()}` },
  });
  addRef(txn, 'Visa fee invoice', String(txn.meta.invoice));
  moveNow(ctx, {
    txn,
    stepKey: 'uc5.visa_fees',
    from: '1140',
    to: 'EXT:VISA',
    amount: cmd.amount,
    timing: 'Monthly / quarterly',
    description: `UC5 Visa fees (${cmd.period})`,
    clientQuote: CLIENT_QUOTES.uc5_fees,
    lines: [dr('5300', cmd.amount), cr('1140', cmd.amount)],
  });
  markStep(ctx, txn, 'uc5.visa_fees', 'done', `${fmtMoney(cmd.amount)} (illustrative)`);
  txn.reconStatus = 'matched';
  audit(ctx, 'Visa fees debited', 'Transaction', txn.id, `${cmd.period}: ${fmtMoney(cmd.amount)} from Operational`);
  return { ok: true, txnId: txn.id };
}

/* ------------------------------------------------------------------ refund */

export function refundRequest(ctx: Ctx, cmd: C<'UC5_REFUND_REQUEST'>): CommandResult {
  const S = ctx.S;
  const purchase = cmd.purchaseTxnId ? S.transactions[cmd.purchaseTxnId] : undefined;
  if (purchase && !['settled', 'completed'].includes(purchase.status)) {
    return { ok: false, message: 'Refunds apply to settled purchases.' };
  }
  const w = S.wallets[cmd.walletId];
  if (!w) return { ok: false, message: 'Wallet not found' };
  const region = (purchase?.meta.region as 'domestic' | 'international' | undefined) ?? 'domestic';
  let amount = cmd.amount;
  if (cmd.scenario === 'larger' && purchase) amount = Math.max(cmd.amount, Math.round(purchase.amount * 1.2));
  const merchant = purchase?.title ?? cmd.merchant ?? 'Unknown merchant';
  const txn = createTxn(ctx, {
    useCase: 'UC5',
    kind: 'visa_refund',
    title: `Refund — ${merchant}`,
    walletId: w.id,
    customerId: w.customerId,
    amount,
    currency: w.currency,
    status: 'pending',
    customerStatus: 'Refund requested',
    settlement: { code: 'waiting', label: 'Merchant refund expected (T+2 after request)' },
    businessDate: purchase?.businessDate ?? addDays(ctx.today, -5),
    direction: 'in',
    steps: uc5RefundSteps(region),
    awaiting: true,
    meta: {
      merchant,
      purchaseTxnId: purchase?.id,
      region,
      refundRef: `RFD-${ctx.ev.id}`,
      scenario: cmd.scenario,
      interchangeReturn: pctOf(amount, S.config.interchangeRatePct),
      purchaseAmount: purchase ? Number(purchase.meta.settledAmount ?? purchase.amount) : 0,
      refundCurrency: S.config.refundCurrency,
    },
  });
  addRef(txn, 'Refund reference', `RFD-${ctx.ev.id}`);
  if (purchase) {
    addRef(txn, 'Original purchase', purchase.id);
    purchase.meta.refundTxnId = txn.id;
  }
  markStep(ctx, txn, 'uc5r.request', 'done', 'Example point on the timeline — not a system delay');
  markStep(ctx, txn, 'uc5r.merchant', 'current');
  audit(ctx, 'Refund requested with merchant', 'Transaction', txn.id, `${fmtMoney(amount)} for ${merchant}`);
  return { ok: true, txnId: txn.id };
}

export function refundMerchant(ctx: Ctx, cmd: C<'UC5_REFUND_MERCHANT'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.steps.find((s) => s.key === 'uc5r.merchant')?.status === 'done') return { ok: false, message: 'Merchant refund already simulated.' };
  markStep(ctx, txn, 'uc5r.merchant', 'done', 'Merchant refunded through the Visa network (simulated)');
  markStep(ctx, txn, 'uc5r.file', 'current');
  setStatus(ctx, txn, 'pending', 'Refund on its way', 'Merchant refunded via the Visa network');
  setSettlement(txn, 'waiting', 'Refund file expected (T+1 after merchant refund)');
  return { ok: true, txnId: txn.id };
}

export function refundFile(ctx: Ctx, cmd: C<'UC5_REFUND_FILE'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  const key = `refundfile:${txn.meta.refundRef}`;
  const fileDate = addDays(txn.businessDate, 8);
  const fileName = `VISA_REFUNDS_${fileDate.replace(/-/g, '')}.dat`;
  if (S.processedMessages[key]) {
    S.external.push({
      id: ctx.id('EXT'),
      type: 'visa_refund_file',
      source: VISA_REFUND_FILE,
      txnId: txn.id,
      reference: String(txn.meta.refundRef),
      amount: txn.amount,
      currency: txn.currency,
      receivedAt: ctx.at,
      businessDate: fileDate,
      fileName,
      status: 'ignored_duplicate',
      details: {},
    });
    addNote(ctx, txn, 'Duplicate refund line ignored — refund not processed twice');
    raiseException(ctx, 'duplicate_webhook', {
      txn,
      amount: txn.amount,
      reference: String(txn.meta.refundRef),
      status: 'resolved',
      resolution: 'Duplicate refund ignored by refund reference. No posting created.',
      titleSuffix: 'duplicate refund file line',
    });
    return { ok: true, txnId: txn.id, duplicate: true, message: 'Duplicate refund ignored.' };
  }
  if (txn.steps.find((s) => s.key === 'uc5r.merchant')?.status !== 'done') markStep(ctx, txn, 'uc5r.merchant', 'done');
  S.processedMessages[key] = txn.id;
  const R = txn.amount;
  const I = Number(txn.meta.interchangeReturn ?? 0);
  const net = R - I;
  S.external.push({
    id: ctx.id('EXT'),
    type: 'visa_refund_file',
    source: VISA_REFUND_FILE,
    txnId: txn.id,
    reference: String(txn.meta.refundRef),
    amount: net,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: fileDate,
    fileName,
    status: txn.meta.scenario === 'no_match' ? 'unmatched' : 'processed',
    details: { refund: R, interchangeReturn: I, net, purchase: String(txn.meta.purchaseTxnId ?? 'none'), refundCurrency: S.config.refundCurrency },
  });
  addRef(txn, 'Refund file', fileName);
  const purchaseAmount = Number(txn.meta.purchaseAmount ?? 0);
  if (txn.meta.scenario === 'no_match' || !txn.meta.purchaseTxnId) {
    post(ctx, {
      txn,
      stepKey: 'uc5r.file',
      description: 'UC5 refund file line without matching purchase — held in suspense',
      lines: [dr('1210', net), cr('2300', net)],
      ref: String(txn.meta.refundRef),
      businessDate: fileDate,
    });
    markStep(ctx, txn, 'uc5r.file', 'warning', 'No matching purchase — suspense');
    setStatus(ctx, txn, 'in_suspense', 'Needs investigation', 'Refund without a matching purchase');
    raiseException(ctx, 'unmatched_refund', { txn, amount: net, reference: String(txn.meta.refundRef), account: '2300', evidence: ['Refund file line has no matching purchase on the wallet platform ledger'] });
    return { ok: true, txnId: txn.id };
  }
  if (R > purchaseAmount) {
    const excess = R - purchaseAmount;
    txn.meta.excess = excess;
    post(ctx, {
      txn,
      stepKey: 'uc5r.file',
      description: 'UC5 refund file processed — excess over purchase held in suspense',
      lines: [dr('1210', net), cr('2130', net - excess, txn.walletId), cr('2300', excess)],
      ref: String(txn.meta.refundRef),
      businessDate: fileDate,
    });
    markStep(ctx, txn, 'uc5r.file', 'warning', `Refund ${fmtMoney(R)} > purchase ${fmtMoney(purchaseAmount)} — excess ${fmtMoney(excess)} in suspense`);
    raiseException(ctx, 'refund_exceeds_purchase', {
      txn,
      amount: excess,
      reference: String(txn.meta.refundRef),
      account: '2300',
      evidence: [`Purchase ${fmtMoney(purchaseAmount)}`, `Refund ${fmtMoney(R)}`, `Excess ${fmtMoney(excess)} held in 2300 Suspense`],
      data: { excess, walletId: txn.walletId },
    });
  } else {
    post(ctx, {
      txn,
      stepKey: 'uc5r.file',
      description: 'UC5 refund file processed (T+1) — refund pending',
      lines: [dr('1210', net), cr('2130', net, txn.walletId)],
      ref: String(txn.meta.refundRef),
      businessDate: fileDate,
    });
    markStep(ctx, txn, 'uc5r.file', 'done', `Matched to original purchase ${txn.meta.purchaseTxnId}`);
  }
  setStatus(ctx, txn, 'refund_processing', 'Refund processing', 'Refund file received and processed; matched to original purchase');
  setSettlement(txn, 'in_progress', txn.meta.region === 'domestic' ? `Awaiting refund in ${domesticSettlementBank.short} Settlement` : 'Awaiting refund in Visa Settlement');
  markStep(ctx, txn, 'uc5r.land', 'current');
  notify(ctx, txn.customerId, 'Refund processing', `${txn.title.replace('Refund — ', '')} refund of ${fmtMoney(R)} is being processed.`, txn.id);
  return { ok: true, txnId: txn.id };
}

export function refundSettle(ctx: Ctx, cmd: C<'UC5_REFUND_SETTLE'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.status !== 'refund_processing') return { ok: false, message: 'Refund must be processing (file received) before funds land.' };
  if (movementFor(S, txn.id, 'uc5r.land')) return { ok: false, message: 'Refund funds already requested/landed.' };
  const land = txn.meta.region === 'domestic' ? '1160' : '1150';
  const net = txn.amount - Number(txn.meta.interchangeReturn ?? 0);
  txn.meta.settleScenario = cmd.scenario;
  const mv = requestMovement(ctx, {
    txn,
    stepKey: 'uc5r.land',
    from: 'EXT:VISA',
    to: land,
    amount: net,
    timing: 'After file',
    businessDate: addDays(txn.businessDate, 8),
    description: txn.meta.region === 'domestic' ? `UC5 refund lands in ${domesticSettlementBank.short} Settlement (domestic)` : `UC5 refund lands in Visa Settlement at ${partnerBank.short} (international)`,
    clientQuote: CLIENT_QUOTES.uc5r_after,
    lines: [dr(land, net), cr('1210', net)],
  });
  if (cmd.scenario === 'fab_missing' && land === '1160') {
    markStep(ctx, txn, 'uc5r.land', 'warning', `Waiting for ${domesticSettlementBank.short} credit — customer not yet credited`);
    setSettlement(txn, 'waiting', `Waiting for ${domesticSettlementBank.short} credit`);
    raiseException(ctx, 'fab_settlement_missing', {
      txn,
      amount: net,
      reference: String(txn.meta.refundRef),
      account: '1160',
      evidence: ['Refund file processed', `No ${domesticSettlementBank.short} credit record yet`, 'Customer is credited only after Safeguard is credited'],
      data: { movementId: mv.id },
      titleSuffix: 'domestic refund',
    });
    return { ok: true, txnId: txn.id };
  }
  confirmMovement(ctx, mv.id);
  continueRefund(ctx, txn);
  return { ok: true, txnId: txn.id };
}

/** After refund funds land: Operational return → Safeguard credit → customer credit (in that order). */
export function continueRefund(ctx: Ctx, txn: Transaction): void {
  const land = txn.meta.region === 'domestic' ? '1160' : '1150';
  if (land === '1160') {
    ctx.S.external.push({
      id: ctx.id('EXT'),
      type: 'fab_record',
      source: FAB_FEED,
      txnId: txn.id,
      reference: String(txn.meta.refundRef),
      amount: txn.amount - Number(txn.meta.interchangeReturn ?? 0),
      currency: txn.currency,
      receivedAt: ctx.at,
      businessDate: addDays(txn.businessDate, 8),
      status: 'processed',
      details: { type: 'Domestic refund credit' },
    });
  }
  markStep(ctx, txn, 'uc5r.land', 'done');
  const d8 = addDays(txn.businessDate, 8);
  const I = Number(txn.meta.interchangeReturn ?? 0);
  const mismatch = txn.meta.settleScenario === 'interchange_mismatch';
  const Iactual = mismatch ? Math.max(0, I - 75) : I;
  const net = txn.amount - I;
  if (Iactual > 0) {
    post(ctx, {
      txn,
      stepKey: 'uc5r.operational',
      description: 'UC5 interchange/fee revenue reversed to return to the customer',
      lines: [dr('4200', Iactual), cr('2130', Iactual, txn.walletId)],
      ref: String(txn.meta.refundRef),
      awaiting: true,
      businessDate: d8,
    });
    moveNow(ctx, {
      txn,
      stepKey: 'uc5r.operational',
      from: '1140',
      to: '1100',
      amount: Iactual,
      timing: 'After file',
      businessDate: d8,
      description: 'UC5 Operational returns interchange/fee revenue into Safeguard (amount and purpose to be confirmed)',
      clientQuote: CLIENT_QUOTES.uc5r_after,
      lines: [dr('1100', Iactual), cr('1140', Iactual)],
      awaiting: true,
    });
  }
  markStep(ctx, txn, 'uc5r.operational', mismatch ? 'warning' : 'done', `${fmtMoney(Iactual)} returned (expected ${fmtMoney(I)}; illustrative)`);
  moveNow(ctx, {
    txn,
    stepKey: 'uc5r.safeguard',
    from: land,
    to: '1100',
    amount: net,
    timing: 'Then',
    businessDate: d8,
    description: 'UC5 refund moved to Safeguard',
    clientQuote: CLIENT_QUOTES.uc5r_then,
    lines: [dr('1100', net), cr(land, net)],
  });
  markStep(ctx, txn, 'uc5r.safeguard', 'done', 'Safeguard credited before the customer');
  const excess = Number(txn.meta.excess ?? 0);
  const credit = txn.amount - excess - (I - Iactual);
  post(ctx, {
    txn,
    stepKey: 'uc5r.credit',
    description: 'UC5 customer credited with the refund (after Safeguard)',
    lines: [dr('2130', credit, txn.walletId), cr('2100', credit, txn.walletId)],
    ref: String(txn.meta.refundRef),
    businessDate: d8,
  });
  markStep(ctx, txn, 'uc5r.credit', 'done', `${fmtMoney(credit)} credited`);
  txn.meta.credited = credit;
  setStatus(ctx, txn, 'completed', 'Refund processed', `Customer credited ${fmtMoney(credit)} after Safeguard was credited`);
  setSettlement(txn, 'settled', 'Refund completed');
  if (mismatch) {
    raiseException(ctx, 'interchange_return_mismatch', {
      txn,
      amount: I - Iactual,
      reference: String(txn.meta.refundRef),
      account: '1140',
      evidence: [`Expected interchange/fee return ${fmtMoney(I)}`, `Operational returned ${fmtMoney(Iactual)}`, `Customer credited ${fmtMoney(credit)}; ${fmtMoney(I - Iactual)} under review`],
      data: { expected: I, actual: Iactual, walletId: txn.walletId },
    });
  } else if (!txn.exceptionIds.some((id) => ctx.S.exceptions[id]?.status !== 'resolved')) {
    txn.reconStatus = 'matched';
  }
  notify(ctx, txn.customerId, 'Refund processed', `${fmtMoney(credit)} refunded to your wallet.`, txn.id);
  audit(ctx, 'Refund completed', 'Transaction', txn.id, `Customer credited ${fmtMoney(credit)} after Safeguard credit`);
  // Linked cashback on the original purchase: cancel or claw back (awaiting client confirmation).
  const purchase = txn.meta.purchaseTxnId ? ctx.S.transactions[String(txn.meta.purchaseTxnId)] : undefined;
  const cbId = purchase?.meta.cashbackTxnId as string | undefined;
  if (cbId && ['pending', 'available'].includes(String(ctx.S.transactions[cbId]?.meta.cashbackState))) {
    purchaseRefunded(ctx, { type: 'UC4_PURCHASE_REFUNDED', txnId: cbId, refundAmount: credit });
    addNote(ctx, txn, `Linked cashback ${cbId} adjusted for the refund (Business rule awaiting client confirmation)`);
  }
}
