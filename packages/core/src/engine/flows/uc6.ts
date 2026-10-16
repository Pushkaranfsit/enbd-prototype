import type { Command } from '../commands';
import {
  addNote,
  addRef,
  audit,
  closeHolds,
  createTxn,
  cr,
  Ctx,
  dr,
  getTxn,
  markStep,
  notify,
  placeHold,
  post,
  raiseException,
  resolveTxnExceptions,
  reverse,
  setSettlement,
  setStatus,
  step,
  txnIdFor,
  walletAvailable,
} from '../core';
import { fmtMoney } from '../money';
import type { CommandResult, DemoState, TimelineStep, Transaction } from '../types';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

export function uc6Steps(): TimelineStep[] {
  return [
    step('uc6.recipient', 'Recipient chosen and validated', 'Immediate', 0),
    step('uc6.amount', 'Amount validated (available balance and limits)', 'Immediate', 0),
    step('uc6.review', 'Reviewed and confirmed', 'Immediate', 0),
    step('uc6.post', 'Atomic book transfer — sender debited, recipient credited', 'Immediate', 0),
    step('uc6.receipt', 'Receipt and reference', 'Immediate', 0),
  ];
}

export interface Uc6Issue {
  message: string;
  toolKey: string;
}

function sentToday(S: DemoState, walletId: string, day: string): number {
  return Object.values(S.transactions)
    .filter((t) => t.kind === 'p2p' && t.walletId === walletId && t.businessDate === day && ['completed', 'on_hold', 'unknown'].includes(t.status))
    .reduce((s, t) => s + t.amount, 0);
}

export function validateP2P(S: DemoState, fromWalletId: string, toWalletId: string, amount: number, nowIso: string): Uc6Issue[] {
  const issues: Uc6Issue[] = [];
  const from = S.wallets[fromWalletId];
  const to = S.wallets[toWalletId.trim().toUpperCase()] ?? S.wallets[toWalletId.trim()];
  if (!from) return [{ message: 'Sender wallet not found', toolKey: 'uc6.recipient' }];
  if (!to) {
    issues.push({ message: 'Recipient wallet ID not found.', toolKey: 'uc6.edge.invalid_recipient' });
    return issues;
  }
  if (to.id === from.id) issues.push({ message: 'You cannot send money to your own wallet.', toolKey: 'uc6.edge.invalid_recipient' });
  if (to.status === 'inactive' || to.status === 'closed') issues.push({ message: 'Recipient wallet is inactive.', toolKey: 'uc6.edge.invalid_recipient' });
  else if (!to.canReceive || to.status === 'restricted') issues.push({ message: 'Recipient cannot receive transfers right now.', toolKey: 'uc6.edge.cannot_receive' });
  const c = S.customers[from.customerId];
  if (from.status !== 'active' || (c && c.restrictions.some((r) => r.startsWith('Screening') || r.startsWith('Ops') || r.startsWith('Chargeback')))) {
    issues.push({ message: 'Outbound payments are restricted on your wallet.', toolKey: 'uc6.edge.invalid_recipient' });
  }
  if (amount <= 0) issues.push({ message: 'Enter an amount.', toolKey: 'uc6.amount' });
  if (amount > S.config.p2pPerTxnLimit) issues.push({ message: `Above the per-transfer limit of ${fmtMoney(S.config.p2pPerTxnLimit)} (awaiting client confirmation).`, toolKey: 'uc6.edge.limit' });
  if (sentToday(S, from.id, nowIso.slice(0, 10)) + amount > S.config.p2pDailyLimit) {
    issues.push({ message: `Daily P2P limit of ${fmtMoney(S.config.p2pDailyLimit)} would be exceeded (awaiting client confirmation).`, toolKey: 'uc6.edge.limit' });
  }
  if (amount > 0 && walletAvailable(S, from.id) < amount + S.config.p2pFee) {
    issues.push({ message: 'Insufficient available balance.', toolKey: 'uc6.edge.insufficient' });
  }
  return issues;
}

function postP2P(ctx: Ctx, txn: Transaction): void {
  const fee = txn.fee;
  post(ctx, {
    txn,
    stepKey: 'uc6.post',
    description: 'UC6 P2P internal book transfer (no bank movement)',
    lines: [dr('2100', txn.amount + fee, txn.walletId), cr('2100', txn.amount, txn.counterpartyWalletId), cr('4100', fee, undefined, 'P2P fee (awaiting client confirmation)')],
    ref: String(txn.meta.transferRef),
  });
  markStep(ctx, txn, 'uc6.post', 'done', 'Both balances updated in one atomic posting');
  markStep(ctx, txn, 'uc6.receipt', 'done');
  setStatus(ctx, txn, 'completed', 'Sent', 'Atomic posting: sender debited and recipient credited');
  setSettlement(txn, 'na', 'Not applicable — no external bank movement');
  txn.reconStatus = 'matched';
  const recipient = ctx.S.wallets[txn.counterpartyWalletId!];
  notify(ctx, txn.customerId, 'Money sent', `${fmtMoney(txn.amount)} sent to ${txn.meta.recipientName}.`, txn.id);
  notify(ctx, recipient?.customerId, 'Money received', `${fmtMoney(txn.amount)} received from ${txn.meta.senderName}.`, txn.id);
}

function createP2P(ctx: Ctx, fromWalletId: string, toWalletId: string, amount: number, idSuffix: string, note?: string, idempotencyKey?: string): Transaction {
  const S = ctx.S;
  const from = S.wallets[fromWalletId];
  const to = S.wallets[toWalletId];
  const sender = S.customers[from.customerId];
  const recipient = to ? S.customers[to.customerId] : undefined;
  const txn = createTxn(ctx, {
    id: txnIdFor(ctx, idSuffix),
    useCase: 'UC6',
    kind: 'p2p',
    title: `Sent to ${recipient?.name ?? toWalletId}`,
    walletId: from.id,
    customerId: from.customerId,
    counterpartyWalletId: to?.id ?? toWalletId,
    amount,
    fee: S.config.p2pFee,
    currency: from.currency,
    status: 'initiated',
    customerStatus: 'Processing',
    settlement: { code: 'na', label: 'Not applicable — no external bank movement' },
    businessDate: ctx.today,
    idempotencyKey,
    direction: 'out',
    steps: uc6Steps(),
    awaiting: true,
    meta: {
      recipientName: recipient?.name ?? 'Unknown',
      senderName: sender?.name ?? 'Unknown',
      transferRef: `P2P-${ctx.ev.id}${idSuffix}`,
      note: note ?? '',
      recipientCustomerId: recipient?.id,
      via: ctx.ev.cmd.type === 'UC6_P2P' ? (ctx.ev.cmd.via ?? 'mobile') : 'mobile',
    },
  });
  addRef(txn, 'P2P reference', String(txn.meta.transferRef));
  if (idempotencyKey) addRef(txn, 'Idempotency key', idempotencyKey);
  return txn;
}

export function p2p(ctx: Ctx, cmd: C<'UC6_P2P'>): CommandResult {
  const S = ctx.S;
  const idemKey = `UC6:${cmd.idempotencyKey}`;
  if (S.idempotency[idemKey]) {
    const existing = S.idempotency[idemKey];
    const t = S.transactions[existing];
    if (t) addNote(ctx, t, `Duplicate request ignored (idempotency key ${cmd.idempotencyKey}) — no second posting`);
    audit(ctx, 'Duplicate P2P request ignored', 'Transaction', existing, `Idempotency key ${cmd.idempotencyKey}`);
    return { ok: true, txnId: existing, duplicate: true, message: 'Duplicate request ignored — the original transfer is shown.' };
  }
  const toId = S.wallets[cmd.toWalletId.trim().toUpperCase()] ? cmd.toWalletId.trim().toUpperCase() : cmd.toWalletId.trim();
  const issues = validateP2P(S, cmd.fromWalletId, toId, cmd.amount, ctx.at);
  if (issues.length) return { ok: false, message: issues.map((i) => i.message).join(' ') };
  const txn = createP2P(ctx, cmd.fromWalletId, toId, cmd.amount, '', cmd.note, cmd.idempotencyKey);
  S.idempotency[idemKey] = txn.id;
  markStep(ctx, txn, 'uc6.recipient', 'done');
  markStep(ctx, txn, 'uc6.amount', 'done');
  markStep(ctx, txn, 'uc6.review', 'done');
  audit(ctx, 'P2P transfer requested', 'Transaction', txn.id, `${fmtMoney(cmd.amount)} to ${txn.meta.recipientName}`);

  if (cmd.scenario === 'suspicious' || cmd.amount > S.config.p2pReviewThreshold) {
    placeHold(ctx, txn.walletId!, txn, cmd.amount + txn.fee, 'p2p_review', 'Held for review — not posted');
    markStep(ctx, txn, 'uc6.post', 'warning', 'Held for review before posting (amount reserved on sender)');
    setStatus(ctx, txn, 'on_hold', 'On hold for review', 'Suspicious transfer held for review (screening rule awaiting client confirmation)');
    raiseException(ctx, 'p2p_review', {
      txn,
      amount: cmd.amount,
      reference: String(txn.meta.transferRef),
      evidence: [cmd.scenario === 'suspicious' ? 'Flagged by simulated screening rule' : `Amount above review threshold ${fmtMoney(S.config.p2pReviewThreshold)}`],
    });
    notify(ctx, txn.customerId, 'Transfer on hold', 'Your transfer is being reviewed. The amount is reserved in your wallet.', txn.id);
    return { ok: true, txnId: txn.id };
  }
  if (cmd.scenario === 'post_failure') {
    markStep(ctx, txn, 'uc6.post', 'failed', 'Recipient credit failed — the atomic posting was rolled back; nothing posted');
    markStep(ctx, txn, 'uc6.receipt', 'skipped');
    setStatus(ctx, txn, 'failed', 'Transfer failed', 'Sender debit / recipient credit failure — atomic transaction rolled back');
    notify(ctx, txn.customerId, 'Transfer failed', 'Your transfer did not go through. No money left your wallet.', txn.id);
    return { ok: true, txnId: txn.id };
  }
  if (cmd.scenario === 'timeout') {
    markStep(ctx, txn, 'uc6.post', 'warning', 'Response timed out — query by reference; never repost');
    setStatus(ctx, txn, 'unknown', 'Checking transfer status', 'Timeout with unknown status (simulated)');
    raiseException(ctx, 'p2p_timeout', { txn, amount: cmd.amount, reference: String(txn.meta.transferRef) });
    return { ok: true, txnId: txn.id };
  }
  postP2P(ctx, txn);
  return { ok: true, txnId: txn.id };
}

export function concurrent(ctx: Ctx, cmd: C<'UC6_CONCURRENT'>): CommandResult {
  const S = ctx.S;
  const ids: string[] = [];
  cmd.legs.forEach((leg, i) => {
    const suffix = `-${String.fromCharCode(65 + i)}`;
    const txn = createP2P(ctx, cmd.fromWalletId, leg.toWalletId, leg.amount, suffix, 'Concurrent request simulation', `CONC-${ctx.ev.id}${suffix}`);
    ids.push(txn.id);
    markStep(ctx, txn, 'uc6.recipient', 'done');
    const issues = validateP2P(S, cmd.fromWalletId, leg.toWalletId, leg.amount, ctx.at);
    if (issues.length) {
      markStep(ctx, txn, 'uc6.amount', 'failed', `Rejected by balance lock: ${issues[0].message}`);
      for (const k of ['uc6.review', 'uc6.post', 'uc6.receipt']) markStep(ctx, txn, k, 'skipped');
      setStatus(ctx, txn, 'failed', 'Transfer failed', 'Concurrent request rejected — the first request consumed the available balance');
      addNote(ctx, txn, 'Two requests used the same balance; the wallet balance lock serialised them so the balance never went negative');
      return;
    }
    markStep(ctx, txn, 'uc6.amount', 'done', 'Balance lock acquired');
    markStep(ctx, txn, 'uc6.review', 'done');
    postP2P(ctx, txn);
  });
  audit(ctx, 'Concurrent P2P simulation', 'Wallet', cmd.fromWalletId, `${cmd.legs.length} simultaneous requests: ${ids.join(', ')}`);
  return { ok: true, txnId: ids[0], message: `Processed ${ids.length} concurrent requests: ${ids.map((id) => `${id} ${S.transactions[id].status}`).join(', ')}` };
}

export function statusQuery(ctx: Ctx, cmd: C<'UC6_STATUS_QUERY'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'unknown') return { ok: false, message: 'Status query applies to unknown-status transfers.' };
  addNote(ctx, txn, `Status query by reference ${txn.meta.transferRef} — not reposted`);
  if (cmd.result === 'posted') {
    postP2P(ctx, txn);
    resolveTxnExceptions(ctx, txn, 'p2p_timeout', 'Ledger shows the atomic posting — completed once');
  } else {
    markStep(ctx, txn, 'uc6.post', 'failed', 'Not posted');
    markStep(ctx, txn, 'uc6.receipt', 'skipped');
    setStatus(ctx, txn, 'failed', 'Transfer failed', 'Status query: not posted — nothing to reverse');
    resolveTxnExceptions(ctx, txn, 'p2p_timeout', 'Not posted — no money moved');
  }
  return { ok: true, txnId: txn.id };
}

export function review(ctx: Ctx, cmd: C<'UC6_REVIEW'>): CommandResult {
  const txn = getTxn(ctx.S, cmd.txnId);
  if (txn.status !== 'on_hold') return { ok: false, message: 'Transfer is not on hold.' };
  closeHolds(ctx, txn.id, cmd.decision === 'release' ? 'converted' : 'released', `Review decision: ${cmd.decision}`);
  if (cmd.decision === 'release') {
    postP2P(ctx, txn);
    resolveTxnExceptions(ctx, txn, 'p2p_review', `Released by ${ctx.actor} after review`);
  } else {
    markStep(ctx, txn, 'uc6.post', 'failed', 'Rejected after review — hold released');
    markStep(ctx, txn, 'uc6.receipt', 'skipped');
    setStatus(ctx, txn, 'failed', 'Transfer declined after review', `Rejected by ${ctx.actor}; reserved amount released`);
    resolveTxnExceptions(ctx, txn, 'p2p_review', `Rejected by ${ctx.actor}; hold released`);
    notify(ctx, txn.customerId, 'Transfer declined', 'Your transfer was declined after review. The amount is available again.', txn.id);
  }
  audit(ctx, `P2P review: ${cmd.decision}`, 'Transaction', txn.id, 'No external bank movement — internal ledger only');
  return { ok: true, txnId: txn.id };
}

export function reverseP2P(ctx: Ctx, cmd: C<'UC6_REVERSE'>): CommandResult {
  const S = ctx.S;
  const txn = getTxn(S, cmd.txnId);
  if (txn.status !== 'completed') return { ok: false, message: 'Only completed transfers can be reversed.' };
  const ageH = (new Date(ctx.at).getTime() - new Date(txn.createdAt).getTime()) / 3600_000;
  if (ageH > S.config.p2pReversalWindowHours) return { ok: false, message: `Reversal window (${S.config.p2pReversalWindowHours}h) has passed — awaiting client confirmation of rules.` };
  if (walletAvailable(S, txn.counterpartyWalletId!) < txn.amount) return { ok: false, message: 'Recipient no longer has the funds available — reversal not permitted.' };
  const j = S.journals.find((x) => x.txnId === txn.id && x.stepKey === 'uc6.post' && x.type === 'standard');
  if (!j) return { ok: false, message: 'Original posting not found.' };
  txn.steps.push(step('uc6.reversal', 'Reversal posted (sender re-credited)', 'Within reversal window', null, { awaiting: true }));
  reverse(ctx, j, `UC6 P2P reversal — ${cmd.reason}`, 'uc6.reversal');
  markStep(ctx, txn, 'uc6.reversal', 'done', cmd.reason);
  setStatus(ctx, txn, 'reversed', 'Transfer reversed', `Reversed: ${cmd.reason} (reversal rule awaiting client confirmation)`);
  notify(ctx, txn.customerId, 'Transfer reversed', `${fmtMoney(txn.amount)} returned to your wallet.`, txn.id);
  return { ok: true, txnId: txn.id };
}
