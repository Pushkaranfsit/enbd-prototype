import type { Command } from '../commands';
import {
  addRef,
  audit,
  cr,
  createTxn,
  Ctx,
  dr,
  EngineError,
  getTxn,
  markStep,
  moveNow,
  notify,
  post,
  raiseException,
  resolveException,
  setStatus,
  step,
  walletAvailable,
} from '../core';
import { addDays, fmtMoney } from '../money';
import type { AtmLocation, Card, CardBlockReason, CommandResult, Dispute, DisputeReason, Minor, TokenWallet, Transaction } from '../types';
import { refundMerchant, refundRequest } from './uc5';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

export const TOKEN_WALLET_LABEL: Record<TokenWallet, string> = {
  apple_pay: 'Apple Pay',
  google_pay: 'Google Pay',
  samsung_pay: 'Samsung Pay',
};

export const BLOCK_REASON_LABEL: Record<CardBlockReason, string> = {
  lost: 'Lost',
  stolen: 'Stolen',
  damaged: 'Damaged',
  suspected_fraud: 'Suspected fraud',
  other: 'Other',
};

export const DISPUTE_REASON_LABEL: Record<DisputeReason, string> = {
  not_recognised: 'I don’t recognise this payment',
  not_received: 'Goods or service not received',
  charged_twice: 'Charged twice',
  wrong_amount: 'Wrong amount charged',
  refund_not_received: 'Refund not received',
  other: 'Other',
};

export const DISPUTE_STATUS_LABEL: Record<Dispute['status'], string> = {
  submitted: 'Under review',
  pending_checker: 'Under review',
  chargeback_raised: 'Raised with Visa',
  declined: 'Declined',
  won: 'Resolved — refunded',
  lost: 'Closed — not refunded',
};

export const ATM_LOCATION_LABEL: Record<AtmLocation, string> = {
  own: 'Own-bank ATM (UAE)',
  uae: 'Other UAE ATM',
  gcc: 'GCC ATM',
  intl: 'International ATM',
};

/** ATM withdrawal fee from the business configuration. */
export function atmFee(cfg: Ctx['S']['config'], loc: AtmLocation): Minor {
  return { own: cfg.atmFeeOwn, uae: cfg.atmFeeUae, gcc: cfg.atmFeeGcc, intl: cfg.atmFeeIntl }[loc];
}
export function atmBalanceFee(cfg: Ctx['S']['config'], loc: AtmLocation): Minor {
  return { own: cfg.atmBalanceFeeOwn, uae: cfg.atmBalanceFeeUae, gcc: cfg.atmBalanceFeeAbroad, intl: cfg.atmBalanceFeeAbroad }[loc];
}

function card(ctx: Ctx, id: string): Card {
  const c = ctx.S.cards[id];
  if (!c) throw new EngineError(`Card ${id} not found`);
  return c;
}

function customerOf(ctx: Ctx, c: Card): string | undefined {
  return ctx.S.wallets[c.walletId]?.customerId;
}

function newLast4(seed: string): string {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 10000;
  return String(h).padStart(4, '0');
}

/** Issues a new virtual card for a wallet (on wallet creation or as a replacement). Issuer processor — vendor (simulated). */
export function issueCard(ctx: Ctx, walletId: string, holder: string, id: string, opts: { replaces?: Card } = {}): Card {
  const yy = Number(ctx.today.slice(2, 4)) + 3;
  const c: Card = {
    id,
    walletId,
    last4: newLast4(id),
    holder,
    expiry: `${ctx.today.slice(5, 7)}/${String(yy).padStart(2, '0')}`,
    status: 'active',
    pinSet: false,
    tokens: [],
    controls: opts.replaces ? { ...opts.replaces.controls } : { online: true, international: true, contactless: true, atm: true },
    createdAt: ctx.at,
    replacesId: opts.replaces?.id,
  };
  ctx.S.cards[id] = c;
  return c;
}

/**
 * Card fee (physical card, replacement, ATM): wallet debited and fee income recognised;
 * the fee is then swept from Safeguard to Operational (bank-confirmed, simulated).
 */
export function chargeCardFee(ctx: Ctx, c: Card, amount: Minor, label: string, stepKey: string, meta: Record<string, string | number | boolean | undefined> = {}): Transaction | undefined {
  if (amount <= 0) return undefined;
  const w = ctx.S.wallets[c.walletId];
  const txn = createTxn(ctx, {
    id: `TXN-${ctx.ev.id}-FEE`,
    useCase: 'UC5',
    kind: 'card_fee',
    title: label,
    walletId: w.id,
    customerId: w.customerId,
    amount,
    currency: w.currency,
    status: 'completed',
    customerStatus: 'Completed',
    settlement: { code: 'settled', label: 'Fee swept to Operational' },
    businessDate: ctx.today,
    direction: 'out',
    steps: [step(stepKey, label, 'T+0', 0), step('card.fee_sweep', 'Fee swept Safeguard → Operational', 'T+0', 0, { bank: true, awaiting: true })],
    meta: { cardId: c.id, cardLast4: c.last4, ...meta },
  });
  addRef(txn, 'Card', `Visa •••• ${c.last4}`);
  post(ctx, { txn, stepKey, description: `Card fee — ${label}`, lines: [dr('2100', amount, w.id), cr('4100', amount, undefined, 'Card fee (schedule to be confirmed)')] });
  markStep(ctx, txn, stepKey, 'done', fmtMoney(amount));
  moveNow(ctx, {
    txn,
    stepKey: 'card.fee_sweep',
    from: '1100',
    to: '1140',
    amount,
    timing: 'T+0 (sweep timing to be confirmed)',
    description: `Card fee swept to Operational — ${label}`,
    lines: [dr('1140', amount), cr('1100', amount)],
    awaiting: true,
  });
  markStep(ctx, txn, 'card.fee_sweep', 'done', 'Bank-confirmed (simulated)');
  txn.reconStatus = 'matched';
  return txn;
}

/* ------------------------------------------------------------------ PIN, tokens */

export function pinSet(ctx: Ctx, cmd: C<'CARD_PIN_SET'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (c.status === 'blocked') return { ok: false, message: 'This card is blocked.' };
  const first = !c.pinSet;
  c.pinSet = true;
  c.pinChangedAt = ctx.at;
  audit(ctx, first ? 'Card PIN set' : 'Card PIN changed', 'Card', c.id, 'PIN captured by the issuer processor secure component — never stored by the platform (simulated)');
  notify(ctx, customerOf(ctx, c), first ? 'Card PIN set' : 'Card PIN changed', `Visa •••• ${c.last4}`);
  return { ok: true, entityId: c.id };
}

export function tokenize(ctx: Ctx, cmd: C<'CARD_TOKENIZE'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (c.status !== 'active') return { ok: false, message: c.status === 'frozen' ? 'Unfreeze the card first.' : 'This card is blocked.' };
  if (c.tokens.some((t) => t.wallet === cmd.wallet)) return { ok: true, entityId: c.id, duplicate: true, message: `Already added to ${TOKEN_WALLET_LABEL[cmd.wallet]}.` };
  c.tokens.push({ wallet: cmd.wallet, tokenRef: `TKN-${ctx.ev.id}`, addedAt: ctx.at });
  audit(ctx, 'Card added to phone wallet', 'Card', c.id, `${TOKEN_WALLET_LABEL[cmd.wallet]} token provisioned via the Visa token service through the issuer processor (simulated)`);
  notify(ctx, customerOf(ctx, c), `Added to ${TOKEN_WALLET_LABEL[cmd.wallet]}`, `Visa •••• ${c.last4} is ready to pay with your phone.`);
  return { ok: true, entityId: c.id };
}

/* ------------------------------------------------------------------ block / replace */

export function block(ctx: Ctx, cmd: C<'CARD_BLOCK'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (c.status === 'blocked') return { ok: false, message: 'Card already blocked.' };
  c.status = 'blocked';
  c.blockReason = cmd.reason;
  c.blockedAt = ctx.at;
  c.tokens = [];
  const by = cmd.byStaff ? 'by support on the customer’s request' : 'by the customer in the app';
  audit(ctx, 'Card blocked', 'Card', c.id, `${BLOCK_REASON_LABEL[cmd.reason]} — blocked ${by}. Permanent; phone-wallet tokens removed.`);
  notify(ctx, customerOf(ctx, c), 'Card blocked', `Visa •••• ${c.last4} is permanently blocked.`);
  if (cmd.reason === 'stolen' || cmd.reason === 'suspected_fraud') {
    raiseException(ctx, 'card_dispute', {
      amount: 0,
      reference: `Card •••• ${c.last4}`,
      evidence: [`Card blocked ${by}: ${BLOCK_REASON_LABEL[cmd.reason]}`, 'Review recent authorizations for fraud'],
      titleSuffix: `card blocked (${BLOCK_REASON_LABEL[cmd.reason].toLowerCase()})`,
      data: { walletId: c.walletId, cardId: c.id },
    });
  }
  if (cmd.replace) return replace(ctx, { type: 'CARD_REPLACE', cardId: c.id });
  return { ok: true, entityId: c.id };
}

export function replace(ctx: Ctx, cmd: C<'CARD_REPLACE'>): CommandResult {
  const old = card(ctx, cmd.cardId);
  if (old.status !== 'blocked') return { ok: false, message: 'Only a blocked card can be replaced.' };
  if (old.replacedById) return { ok: false, message: 'A replacement was already issued.' };
  const nc = issueCard(ctx, old.walletId, old.holder, `CRD-${ctx.ev.id}`, { replaces: old });
  old.replacedById = nc.id;
  audit(ctx, 'Replacement card issued', 'Card', nc.id, `New virtual card •••• ${nc.last4} replaces •••• ${old.last4} (issuer processor, simulated)`);
  notify(ctx, customerOf(ctx, nc), 'New card ready', `Your new virtual Visa •••• ${nc.last4} is ready. Set a PIN to use it at ATMs.`);
  // A lost/stolen/damaged physical card is replaced as a physical card (replacement fee applies).
  if (old.physical && ['delivered', 'activated'].includes(old.physical.status)) {
    orderPhysical(ctx, nc, old.physical.deliverTo, true);
  }
  return { ok: true, entityId: nc.id };
}

/* ------------------------------------------------------------------ physical card */

function orderPhysical(ctx: Ctx, c: Card, deliverTo: string, replacement: boolean): CommandResult {
  const fee = replacement ? ctx.S.config.cardReplacementFee : ctx.S.config.physicalCardFee;
  if (walletAvailable(ctx.S, c.walletId) < fee) return { ok: false, message: `Not enough balance for the ${fmtMoney(fee)} card fee.` };
  const feeTxn = chargeCardFee(ctx, c, fee, replacement ? 'Replacement card fee' : 'Physical card fee', 'card.physical');
  c.physical = { ref: `PHY-${ctx.ev.id}`, status: 'ordered', orderedAt: ctx.at, updatedAt: ctx.at, fee, feeTxnId: feeTxn?.id, replacement, deliverTo };
  audit(ctx, 'Physical card ordered', 'Card', c.id, `${c.physical.ref} — production and delivery by the issuer processor card bureau (vendor, simulated); 3–5 working days`);
  notify(ctx, customerOf(ctx, c), 'Physical card ordered', `Delivery in 3–5 working days.${fee ? ` Fee ${fmtMoney(fee)}.` : ''}`, feeTxn?.id);
  return { ok: true, entityId: c.id, txnId: feeTxn?.id };
}

export function physicalOrder(ctx: Ctx, cmd: C<'CARD_PHYSICAL_ORDER'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (c.status !== 'active') return { ok: false, message: c.status === 'frozen' ? 'Unfreeze the card first.' : 'This card is blocked.' };
  if (c.physical && c.physical.status !== 'activated' && c.physical.status !== 'delivered') return { ok: false, message: 'A physical card is already on its way.' };
  if (c.physical) return { ok: false, message: 'You already have a physical card.' };
  return orderPhysical(ctx, c, cmd.deliverTo, false);
}

export function physicalStatus(ctx: Ctx, cmd: C<'CARD_PHYSICAL_STATUS'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (!c.physical) return { ok: false, message: 'No physical card order.' };
  const order = ['ordered', 'dispatched', 'delivered', 'activated'];
  if (order.indexOf(cmd.status) <= order.indexOf(c.physical.status)) return { ok: false, message: `Order is already ${c.physical.status}.` };
  c.physical.status = cmd.status;
  c.physical.updatedAt = ctx.at;
  audit(ctx, `Physical card ${cmd.status}`, 'Card', c.id, `${c.physical.ref} — status from the issuer processor card bureau (simulated)`);
  notify(ctx, customerOf(ctx, c), cmd.status === 'dispatched' ? 'Card on its way' : 'Card delivered', cmd.status === 'delivered' ? 'Activate it in the app to use it at ATMs and in shops.' : 'Your physical card has been dispatched.');
  return { ok: true, entityId: c.id };
}

export function physicalActivate(ctx: Ctx, cmd: C<'CARD_PHYSICAL_ACTIVATE'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (!c.physical || c.physical.status !== 'delivered') return { ok: false, message: 'The card has not been delivered yet.' };
  if (!c.pinSet) return { ok: false, message: 'Set a card PIN first.' };
  c.physical.status = 'activated';
  c.physical.updatedAt = ctx.at;
  audit(ctx, 'Physical card activated', 'Card', c.id, `${c.physical.ref} activated by the customer`);
  notify(ctx, customerOf(ctx, c), 'Physical card activated', `Visa •••• ${c.last4} works at ATMs and in shops.`);
  return { ok: true, entityId: c.id };
}

/* ------------------------------------------------------------------ ATM balance enquiry */

export function atmBalance(ctx: Ctx, cmd: C<'CARD_ATM_BALANCE'>): CommandResult {
  const c = card(ctx, cmd.cardId);
  if (c.status !== 'active' || c.physical?.status !== 'activated') return { ok: false, message: 'Needs an active physical card.' };
  const fee = atmBalanceFee(ctx.S.config, cmd.location);
  audit(ctx, 'ATM balance enquiry', 'Card', c.id, `${ATM_LOCATION_LABEL[cmd.location]} — fee ${fmtMoney(fee)} (simulated)`);
  const t = chargeCardFee(ctx, c, fee, `ATM balance enquiry fee — ${ATM_LOCATION_LABEL[cmd.location]}`, 'card.atm_balance', { atmLocation: cmd.location });
  return { ok: true, entityId: c.id, txnId: t?.id };
}

/* ------------------------------------------------------------------ disputes */

function disputeFor(ctx: Ctx, id: string): Dispute {
  const d = ctx.S.disputes[id];
  if (!d) throw new EngineError(`Dispute ${id} not found`);
  return d;
}

export function disputeRaise(ctx: Ctx, cmd: C<'DISPUTE_RAISE'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.kind !== 'visa_purchase') return { ok: false, message: 'Only card payments can be disputed.' };
  if (['declined', 'failed', 'cancelled', 'reversed'].includes(txn.status)) return { ok: false, message: 'This payment did not go through — nothing to dispute.' };
  if (txn.meta.disputeId) return { ok: false, message: 'A dispute is already open for this payment.' };
  const deadline = addDays(txn.businessDate, S.config.disputeWindowDays);
  if (ctx.today > deadline) return { ok: false, message: `Disputes must be raised within ${S.config.disputeWindowDays} days of the payment.` };
  const id = `DSP-${ctx.ev.id}`;
  const exc = raiseException(ctx, 'card_dispute', {
    txn,
    amount: txn.amount,
    reference: String(txn.meta.authId ?? txn.id),
    evidence: [DISPUTE_REASON_LABEL[cmd.reason], `Dispute ${id}`, ...(cmd.details ? ['Customer added a note (kept in the dispute record)'] : [])],
    titleSuffix: 'customer dispute',
    data: { disputeId: id },
  });
  const d: Dispute = {
    id,
    txnId: txn.id,
    walletId: txn.walletId!,
    customerId: txn.customerId!,
    cardId: String(txn.meta.cardId ?? ''),
    amount: txn.amount,
    currency: txn.currency,
    reason: cmd.reason,
    details: cmd.details,
    raisedAt: ctx.at,
    status: 'submitted',
    exceptionId: exc.id,
    history: [{ at: ctx.at, by: ctx.actor, action: 'Raised in the app', note: DISPUTE_REASON_LABEL[cmd.reason] }],
  };
  S.disputes[id] = d;
  txn.meta.disputeId = id;
  audit(ctx, 'Dispute raised', 'Dispute', id, `${txn.id} — ${DISPUTE_REASON_LABEL[cmd.reason]}`);
  notify(ctx, txn.customerId, 'Dispute received', `We’re reviewing your dispute for ${txn.title}. This can take up to 180 days.`, txn.id);
  return { ok: true, entityId: id, txnId: txn.id };
}

export function disputePropose(ctx: Ctx, cmd: C<'DISPUTE_PROPOSE'>): CommandResult {
  const d = disputeFor(ctx, cmd.disputeId);
  if (d.status !== 'submitted') return { ok: false, message: 'This dispute is not awaiting review.' };
  if (!cmd.note.trim()) return { ok: false, message: 'Add a note for the checker.' };
  d.proposal = { decision: cmd.decision, note: cmd.note, by: ctx.actor, byId: ctx.ev.actor.id, at: ctx.at };
  d.status = 'pending_checker';
  d.history.push({ at: ctx.at, by: ctx.actor, action: cmd.decision === 'chargeback' ? 'Proposed: raise chargeback' : 'Proposed: decline', note: cmd.note });
  const exc = d.exceptionId ? ctx.S.exceptions[d.exceptionId] : undefined;
  if (exc && exc.status !== 'resolved') {
    exc.status = 'pending_approval';
    exc.history.push({ at: ctx.at, actor: ctx.actor, action: 'Dispute decision proposed', note: cmd.decision });
  }
  audit(ctx, 'Dispute decision proposed (maker)', 'Dispute', d.id, `${cmd.decision}: ${cmd.note}`);
  return { ok: true, entityId: d.id };
}

export function disputeDecide(ctx: Ctx, cmd: C<'DISPUTE_DECIDE'>): CommandResult {
  const S = ctx.S;
  const d = disputeFor(ctx, cmd.disputeId);
  if (d.status !== 'pending_checker' || !d.proposal) return { ok: false, message: 'Nothing awaiting approval.' };
  if (d.proposal.byId === ctx.ev.actor.id) return { ok: false, message: 'Four-eyes rule: the maker cannot approve their own proposal.' };
  const exc = d.exceptionId ? S.exceptions[d.exceptionId] : undefined;
  if (!cmd.approve) {
    d.history.push({ at: ctx.at, by: ctx.actor, action: 'Checker sent back', note: cmd.comment });
    d.status = 'submitted';
    d.proposal = undefined;
    if (exc && exc.status !== 'resolved') exc.status = 'investigating';
    audit(ctx, 'Dispute decision rejected (checker)', 'Dispute', d.id, cmd.comment);
    return { ok: true, entityId: d.id };
  }
  d.decidedBy = ctx.actor;
  d.decidedAt = ctx.at;
  const txn = S.transactions[d.txnId];
  if (d.proposal.decision === 'chargeback') {
    d.status = 'chargeback_raised';
    d.history.push({ at: ctx.at, by: ctx.actor, action: 'Approved — chargeback raised with Visa via the issuer processor', note: cmd.comment });
    notify(ctx, d.customerId, 'Dispute update', `We’ve raised your dispute for ${txn?.title ?? 'the payment'} with Visa.`, d.txnId);
    if (exc && exc.status !== 'resolved') {
      exc.status = 'escalated';
      exc.history.push({ at: ctx.at, actor: ctx.actor, action: 'Chargeback raised', note: 'Awaiting the Visa outcome via the issuer processor' });
    }
  } else {
    d.status = 'declined';
    d.history.push({ at: ctx.at, by: ctx.actor, action: 'Approved — dispute declined', note: cmd.comment });
    notify(ctx, d.customerId, 'Dispute closed', `We couldn’t uphold your dispute for ${txn?.title ?? 'the payment'}. ${d.proposal.note}`, d.txnId);
    if (exc) resolveException(ctx, exc, `Dispute declined (maker ${d.proposal.by}, checker ${ctx.actor})`);
  }
  audit(ctx, 'Dispute decision approved (checker)', 'Dispute', d.id, `${d.proposal.decision} — ${cmd.comment}`);
  return { ok: true, entityId: d.id };
}

export function disputeOutcome(ctx: Ctx, cmd: C<'DISPUTE_OUTCOME'>): CommandResult {
  const S = ctx.S;
  const d = disputeFor(ctx, cmd.disputeId);
  if (d.status !== 'chargeback_raised') return { ok: false, message: 'No chargeback is open for this dispute.' };
  const purchase = S.transactions[d.txnId];
  const exc = d.exceptionId ? S.exceptions[d.exceptionId] : undefined;
  if (cmd.outcome === 'won') {
    if (!purchase || !['settled', 'completed'].includes(purchase.status)) return { ok: false, message: 'The purchase must settle (T+2 file) before a chargeback credit.' };
    const r = refundRequest(ctx, { type: 'UC5_REFUND_REQUEST', purchaseTxnId: purchase.id, walletId: d.walletId, amount: d.amount, scenario: 'normal' });
    if (!r.ok || !r.txnId) return r;
    const rt = S.transactions[r.txnId];
    rt.title = `Chargeback credit — ${purchase.title}`;
    rt.meta.chargeback = true;
    rt.meta.disputeId = d.id;
    refundMerchant(ctx, { type: 'UC5_REFUND_MERCHANT', txnId: rt.id });
    d.refundTxnId = rt.id;
    d.status = 'won';
    d.history.push({ at: ctx.at, by: ctx.actor, action: 'Chargeback won', note: 'Credit follows the Visa refund file (T+1)' });
    notify(ctx, d.customerId, 'Dispute resolved', `${fmtMoney(d.amount)} will be credited to your wallet.`, rt.id);
    if (exc) resolveException(ctx, exc, 'Chargeback won — credit follows the refund file');
  } else {
    d.status = 'lost';
    d.history.push({ at: ctx.at, by: ctx.actor, action: 'Chargeback lost', note: 'Merchant evidence accepted by Visa' });
    notify(ctx, d.customerId, 'Dispute closed', `The merchant provided evidence for ${purchase?.title ?? 'the payment'}.`, d.txnId);
    if (exc) resolveException(ctx, exc, 'Chargeback lost — dispute closed');
  }
  audit(ctx, `Chargeback ${cmd.outcome}`, 'Dispute', d.id, 'Outcome received from Visa via the issuer processor (simulated)');
  return { ok: true, entityId: d.id, txnId: d.refundTxnId };
}

/** True when an ATM / card-present channel can be used. */
export function canUseAtm(c: Card): boolean {
  return c.status === 'active' && c.physical?.status === 'activated' && c.controls.atm && c.pinSet;
}

export { markStep, setStatus };
