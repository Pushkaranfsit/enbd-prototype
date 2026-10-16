import { partnerBank } from '../../config/business';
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
  failMovement,
  getTxn,
  markStep,
  movementFor,
  moveNow,
  notify,
  post,
  raiseException,
  requestMovement,
  resolveTxnExceptions,
  reverse,
  setSettlement,
  setStatus,
  step,
  walletAvailable,
} from '../core';
import { addDays, fmtMoney } from '../money';
import type { CommandResult, DemoState, TimelineStep, Transaction } from '../types';
import { validateIban } from '../validation';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

const TRANSFER_SOURCE = `${partnerBank.short} transfer-status notification — simulated`;

export function uc3Steps(): TimelineStep[] {
  return [
    step('uc3.beneficiary', 'Beneficiary selected; IBAN validated', 'T+0', 0),
    step('uc3.screening', 'Beneficiary screening and cooling-off checks', 'T+0', 0),
    step('uc3.amount', 'Amount, transfer fee and total debit reviewed', 'T+0', 0),
    step('uc3.submit', 'Transfer submitted — wallet debited (funds in transit)', 'T+0', 0),
    step('uc3.initiate', `Initiated via ${partnerBank.short} Transfers API (simulated)`, 'T+0', 0),
    step('uc3.prefund', 'Pre-fund pays value + fee → destination', 'T+0', 0, { bank: true }),
    step('uc3.status', 'Transfer-status notification received', 'T+0', 0),
    step('uc3.refill', 'Safeguard → Pre-fund (value + fee)', 'T+1', 1, { bank: true }),
    step('uc3.recon', 'Reconciliation: transfer status ↔ Pre-fund account transaction ↔ ledger', 'T+1', 1),
  ];
}

export interface Uc3Issue {
  message: string;
  toolKey: string;
}

/** Pre-submission checks shared by the mobile UI and the engine. */
export function validateTransfer(S: DemoState, walletId: string, beneficiaryId: string, amount: number, nowIso: string): Uc3Issue[] {
  const issues: Uc3Issue[] = [];
  const w = S.wallets[walletId];
  const b = S.beneficiaries[beneficiaryId];
  if (!w) return [{ message: 'Wallet not found', toolKey: 'uc3.amount' }];
  const c = S.customers[w.customerId];
  if (c && c.restrictions.some((r) => r.startsWith('Screening') || r.startsWith('Ops') || r.startsWith('Chargeback')) || w.status !== 'active') {
    issues.push({ message: 'Outbound transfers are restricted on this wallet.', toolKey: 'uc3.edge.restricted' });
  }
  if (!b) {
    issues.push({ message: 'Select a beneficiary.', toolKey: 'uc3.beneficiary' });
    return issues;
  }
  const iban = validateIban(b.iban);
  if (!iban.valid) issues.push({ message: `Invalid IBAN: ${iban.reason}`, toolKey: 'uc3.edge.invalid_iban' });
  if (S.config.beneficiaryScreeningRequired) {
    if (b.screening === 'pending') issues.push({ message: 'Beneficiary screening is pending.', toolKey: 'uc3.edge.screening' });
    if (b.screening === 'rejected') issues.push({ message: 'Beneficiary screening rejected — transfers blocked.', toolKey: 'uc3.edge.screening' });
  }
  if (!b.coolingOffComplete && nowIso < b.coolingOffUntil) {
    const until = b.coolingOffUntil.startsWith('2099') ? '' : ` (until ${b.coolingOffUntil.slice(0, 16).replace('T', ' ')} UTC)`;
    issues.push({ message: `Cooling-off period for this new beneficiary is not complete${until}.`, toolKey: 'uc3.edge.cooling_off' });
  }
  if (amount <= 0) issues.push({ message: 'Enter an amount.', toolKey: 'uc3.amount' });
  const total = amount + S.config.transferFee;
  if (amount > 0 && walletAvailable(S, walletId) < total) {
    issues.push({ message: `Insufficient available balance for ${fmtMoney(total)} (amount + fee).`, toolKey: 'uc3.edge.insufficient' });
  }
  return issues;
}

export function addBeneficiary(ctx: Ctx, cmd: C<'UC3_ADD_BENEFICIARY'>): CommandResult {
  const chk = validateIban(cmd.iban);
  if (!chk.valid) return { ok: false, message: `Invalid IBAN: ${chk.reason}` };
  const id = `BEN-${ctx.ev.id}`;
  const hours = ctx.S.config.coolingOffHours;
  const until = new Date(new Date(ctx.at).getTime() + hours * 3600_000).toISOString();
  ctx.S.beneficiaries[id] = {
    id,
    customerId: cmd.customerId,
    name: cmd.name,
    iban: cmd.iban.replace(/\s+/g, '').toUpperCase(),
    bankName: cmd.bankName,
    screening: ctx.S.config.beneficiaryScreeningRequired ? cmd.screening : 'cleared',
    addedAt: ctx.at,
    coolingOffUntil: until,
    coolingOffComplete: hours <= 0,
  };
  audit(ctx, 'Beneficiary added', 'Beneficiary', id, `${cmd.name} — screening ${cmd.screening}; cooling-off ${hours}h`);
  return { ok: true, entityId: id };
}

export function updateBeneficiary(ctx: Ctx, cmd: C<'UC3_BENEFICIARY_UPDATE'>): CommandResult {
  const b = ctx.S.beneficiaries[cmd.beneficiaryId];
  if (!b) return { ok: false, message: 'Beneficiary not found' };
  if (cmd.screening) b.screening = cmd.screening;
  if (cmd.coolingOffComplete !== undefined) b.coolingOffComplete = cmd.coolingOffComplete;
  audit(ctx, 'Beneficiary updated', 'Beneficiary', b.id, `screening=${b.screening}, coolingOffComplete=${b.coolingOffComplete}`);
  return { ok: true, entityId: b.id };
}

function prefundMovement(ctx: Ctx, txn: Transaction, extra = 0) {
  const total = txn.amount + txn.fee + extra;
  return requestMovement(ctx, {
    txn,
    stepKey: 'uc3.prefund',
    from: '1110',
    to: 'EXT:BENEFICIARY',
    amount: total,
    timing: 'T+0',
    description: 'UC3 T+0 Pre-fund pays value + fee',
    clientQuote: CLIENT_QUOTES.uc3_t0,
    lines: [dr('2110', txn.amount), dr('2500', txn.fee, undefined, 'Fee destination to be confirmed'), dr('2300', extra, undefined, 'Unexpected bank fee difference'), cr('1110', total)],
  });
}

/** Called when the Pre-fund debit is confirmed by the bank. */
export function onPrefundConfirmed(ctx: Ctx, txn: Transaction): void {
  markStep(ctx, txn, 'uc3.prefund', 'done');
  markStep(ctx, txn, 'uc3.status', 'done', 'Transfer completed');
  ctx.S.external.push({
    id: ctx.id('EXT'),
    type: 'transfer_status',
    source: TRANSFER_SOURCE,
    txnId: txn.id,
    reference: String(txn.meta.transferRef),
    amount: txn.amount + txn.fee,
    currency: txn.currency,
    receivedAt: ctx.at,
    businessDate: txn.businessDate,
    status: 'processed',
    details: { status: 'COMPLETED (name of status value requires confirmation)' },
  });
  setStatus(ctx, txn, 'completed', 'Transfer sent', 'Bank confirmed the Pre-fund debit; funds sent to destination');
  setSettlement(txn, 'waiting', 'Safeguard → Pre-fund refill due T+1');
  markStep(ctx, txn, 'uc3.refill', 'current');
  notify(ctx, txn.customerId, 'Payment confirmed', `${fmtMoney(txn.amount)} sent to ${txn.meta.beneficiary}.`, txn.id);
}

function rejectTransfer(ctx: Ctx, txn: Transaction, note: string): void {
  const submit = ctx.S.journals.find((j) => j.txnId === txn.id && j.stepKey === 'uc3.submit' && j.type === 'standard');
  if (submit) reverse(ctx, submit, 'UC3 transfer rejected — wallet debit reversed', 'uc3.status');
  markStep(ctx, txn, 'uc3.status', 'failed', note);
  markStep(ctx, txn, 'uc3.prefund', 'skipped', 'No Pre-fund debit');
  markStep(ctx, txn, 'uc3.refill', 'skipped', 'No refill needed');
  markStep(ctx, txn, 'uc3.recon', 'done', 'Reversal matched to rejection');
  setStatus(ctx, txn, 'failed', 'Transfer failed', `${note}; wallet debit reversed`);
  setSettlement(txn, 'na', 'Not applicable');
  txn.reconStatus = 'matched';
  notify(ctx, txn.customerId, 'Transfer failed', `Your transfer of ${fmtMoney(txn.amount)} was not completed. The full amount is back in your wallet.`, txn.id);
}

export function transfer(ctx: Ctx, cmd: C<'UC3_TRANSFER'>): CommandResult {
  const S = ctx.S;
  const idemKey = `UC3:${cmd.idempotencyKey}`;
  if (S.idempotency[idemKey]) {
    const existing = S.idempotency[idemKey];
    const t = S.transactions[existing];
    if (t) addNote(ctx, t, `Duplicate submission ignored (idempotency key ${cmd.idempotencyKey}) — no second transfer sent`);
    audit(ctx, 'Duplicate submission ignored', 'Transaction', existing, `Idempotency key ${cmd.idempotencyKey}`);
    return { ok: true, txnId: existing, duplicate: true, message: 'Duplicate submission ignored — the original transfer is shown.' };
  }
  const issues = validateTransfer(S, cmd.walletId, cmd.beneficiaryId, cmd.amount, ctx.at);
  if (issues.length) return { ok: false, message: issues.map((i) => i.message).join(' ') };
  const w = S.wallets[cmd.walletId];
  const b = S.beneficiaries[cmd.beneficiaryId];
  const fee = S.config.transferFee;
  const txn = createTxn(ctx, {
    useCase: 'UC3',
    kind: 'external_transfer',
    title: `Transfer to ${b.name}`,
    walletId: w.id,
    customerId: w.customerId,
    amount: cmd.amount,
    fee,
    currency: w.currency,
    status: 'initiated',
    customerStatus: 'Processing',
    settlement: { code: 'na', label: 'Not applicable' },
    businessDate: ctx.today,
    idempotencyKey: cmd.idempotencyKey,
    direction: 'out',
    steps: uc3Steps(),
    awaiting: true,
    meta: {
      beneficiary: b.name,
      beneficiaryId: b.id,
      iban: b.iban,
      bankName: b.bankName,
      transferRef: `TRF-${ctx.ev.id}`,
      feeName: S.config.transferFeeName,
      purpose: cmd.purpose ?? 'Family support',
      scenario: cmd.scenario,
    },
  });
  S.idempotency[idemKey] = txn.id;
  addRef(txn, 'Transfer reference', `TRF-${ctx.ev.id}`);
  addRef(txn, 'Idempotency key', cmd.idempotencyKey);
  markStep(ctx, txn, 'uc3.beneficiary', 'done');
  markStep(ctx, txn, 'uc3.screening', 'done', 'Screening cleared; cooling-off complete');
  markStep(ctx, txn, 'uc3.amount', 'done', `Amount ${fmtMoney(cmd.amount)} + ${S.config.transferFeeName} ${fmtMoney(fee)}`);
  post(ctx, {
    txn,
    stepKey: 'uc3.submit',
    description: 'UC3 transfer submitted — value and fee moved to in-transit/payable',
    lines: [dr('2100', cmd.amount + fee, w.id), cr('2110', cmd.amount), cr('2500', fee, undefined, 'Transfer fee (name to be confirmed)')],
    ref: String(txn.meta.transferRef),
  });
  markStep(ctx, txn, 'uc3.submit', 'done');
  setStatus(ctx, txn, 'pending', 'Waiting for bank confirmation', 'Submitted to the bank transfer interface (simulated)');
  audit(ctx, 'External transfer submitted', 'Transaction', txn.id, `${fmtMoney(cmd.amount)} + fee ${fmtMoney(fee)} to ${b.name}`);

  switch (cmd.scenario) {
    case 'rejected':
      markStep(ctx, txn, 'uc3.initiate', 'done');
      rejectTransfer(ctx, txn, 'Bank rejected the transfer');
      break;
    case 'timeout': {
      const mv = prefundMovement(ctx, txn);
      markStep(ctx, txn, 'uc3.initiate', 'warning', 'API timeout — status unknown. Query the original reference; never resend.');
      markStep(ctx, txn, 'uc3.prefund', 'warning', 'Unknown — no bank record yet');
      setStatus(ctx, txn, 'unknown', 'Waiting for bank confirmation', 'Transfers API timeout with unknown status (simulated)');
      setSettlement(txn, 'waiting', 'Status enquiry required');
      raiseException(ctx, 'transfer_timeout', {
        txn,
        amount: txn.amount + fee,
        reference: String(txn.meta.transferRef),
        account: '1110',
        evidence: ['Request sent; no response within timeout', 'No Pre-fund account-transaction record'],
        data: { movementId: mv.id },
      });
      break;
    }
    case 'accepted_unconfirmed':
      prefundMovement(ctx, txn);
      markStep(ctx, txn, 'uc3.initiate', 'done', 'Request accepted by the bank');
      markStep(ctx, txn, 'uc3.prefund', 'current', 'Accepted — bank debit not yet confirmed');
      setSettlement(txn, 'waiting', 'Waiting for bank debit confirmation');
      break;
    case 'fee_mismatch': {
      const extra = 200;
      const mv = prefundMovement(ctx, txn, extra);
      markStep(ctx, txn, 'uc3.initiate', 'done');
      confirmMovement(ctx, mv.id);
      onPrefundConfirmed(ctx, txn);
      raiseException(ctx, 'transfer_fee_mismatch', {
        txn,
        amount: extra,
        reference: String(txn.meta.transferRef),
        account: '2300',
        evidence: [`Expected Pre-fund debit ${fmtMoney(txn.amount + fee)}`, `Actual ${fmtMoney(txn.amount + fee + extra)}`, `Difference ${fmtMoney(extra)} held in 2300 Suspense`],
        data: { extra },
      });
      markStep(ctx, txn, 'uc3.recon', 'warning', 'Fee/amount mismatch');
      break;
    }
    default: {
      const mv = prefundMovement(ctx, txn);
      markStep(ctx, txn, 'uc3.initiate', 'done');
      confirmMovement(ctx, mv.id);
      onPrefundConfirmed(ctx, txn);
    }
  }
  return { ok: true, txnId: txn.id };
}

export function statusQuery(ctx: Ctx, cmd: C<'UC3_STATUS_QUERY'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'unknown') return { ok: false, message: 'Status query applies only to unknown-status transfers.' };
  addNote(ctx, txn, `Status enquiry using original reference ${txn.meta.transferRef} — transfer was NOT resent`);
  const mv = movementFor(ctx.S, txn.id, 'uc3.prefund');
  if (cmd.result === 'completed') {
    markStep(ctx, txn, 'uc3.initiate', 'done', 'Status enquiry: executed');
    if (mv) confirmMovement(ctx, mv.id, { late: true, note: 'Bank record located by status enquiry — confirmed' });
    onPrefundConfirmed(ctx, txn);
    resolveTxnExceptions(ctx, txn, 'transfer_timeout', 'Status enquiry: executed once — Pre-fund debit confirmed');
  } else {
    if (mv) failMovement(ctx, mv.id, 'Bank reports transfer not executed');
    markStep(ctx, txn, 'uc3.initiate', 'failed', 'Status enquiry: not executed');
    rejectTransfer(ctx, txn, 'Status enquiry: not executed by the bank');
    resolveTxnExceptions(ctx, txn, 'transfer_timeout', 'Status enquiry: not executed — wallet debit reversed');
  }
  return { ok: true, txnId: txn.id };
}

export function safeguardRefill(ctx: Ctx, cmd: C<'UC3_SAFEGUARD_REFILL'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  const pre = movementFor(ctx.S, txn.id, 'uc3.prefund');
  if (!pre || pre.status !== 'confirmed') return { ok: false, message: 'Refill is due only after the Pre-fund debit is confirmed.' };
  if (movementFor(ctx.S, txn.id, 'uc3.refill')) return { ok: false, message: 'Pre-fund already refilled for this transfer.' };
  const total = txn.amount + txn.fee;
  moveNow(ctx, {
    txn,
    stepKey: 'uc3.refill',
    from: '1100',
    to: '1110',
    amount: total,
    timing: 'T+1',
    businessDate: addDays(txn.businessDate, 1),
    description: 'UC3 T+1 Safeguard refills Pre-fund (value + fee)',
    clientQuote: CLIENT_QUOTES.uc3_t1,
    lines: [dr('1110', total), cr('1100', total)],
  });
  markStep(ctx, txn, 'uc3.refill', 'done', `${fmtMoney(total)} (value + fee)`);
  if (!txn.exceptionIds.some((id) => ctx.S.exceptions[id]?.status !== 'resolved')) {
    markStep(ctx, txn, 'uc3.recon', 'done', 'Transfer status, Pre-fund debit and refill matched');
    txn.reconStatus = 'matched';
  }
  setSettlement(txn, 'settled', 'Pre-fund refilled from Safeguard (T+1)');
  audit(ctx, 'Pre-fund refilled', 'Transaction', txn.id, `Safeguard → Pre-fund ${fmtMoney(total)} (T+1)`);
  return { ok: true, txnId: txn.id };
}

export function transferReturn(ctx: Ctx, cmd: C<'UC3_RETURN'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'completed') return { ok: false, message: 'Only a completed transfer can be returned.' };
  txn.steps.push(step('uc3.returned', 'Funds returned by beneficiary bank', 'Later', null, { bank: true }));
  moveNow(ctx, {
    txn,
    stepKey: 'uc3.returned',
    from: 'EXT:BENEFICIARY',
    to: '1110',
    amount: txn.amount,
    timing: 'Later (bank return)',
    description: 'UC3 funds returned by beneficiary bank into Pre-fund',
    lines: [dr('1110', txn.amount), cr('2120', txn.amount)],
  });
  markStep(ctx, txn, 'uc3.returned', 'warning', `${fmtMoney(txn.amount)} returned — held in 2120 Returned transfers`);
  setStatus(ctx, txn, 'returned', 'Transfer returned — being credited back', 'Beneficiary bank returned the funds (simulated)');
  raiseException(ctx, 'returned_transfer', {
    txn,
    amount: txn.amount,
    reference: String(txn.meta.transferRef),
    account: '2120',
    evidence: ['Return credit on Pre-fund account transactions', 'Funds held in 2120 Returned transfers'],
    data: { walletId: txn.walletId },
  });
  notify(ctx, txn.customerId, 'Transfer returned', `The receiving bank returned ${fmtMoney(txn.amount)}. We are crediting it back to your wallet.`, txn.id);
  return { ok: true, txnId: txn.id };
}
