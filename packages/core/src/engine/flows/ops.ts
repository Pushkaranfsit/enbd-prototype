import { NO_BANK_MOVEMENT } from '../../config/business';
import type { Command } from '../commands';
import {
  addNote,
  audit,
  confirmedMovementForJournal,
  confirmMovement,
  Ctx,
  failMovement,
  injectBankRecord,
  markStep,
  moveNow,
  cr,
  dr,
  post,
  raiseException,
  resolveException,
  resolveTxnExceptions,
  setSettlement,
  setStatus,
} from '../core';
import { ROLE_LABEL } from '../actors';
import { EXCEPTION_DEFS } from '../exceptionCatalog';
import { approvalCapFor, decideChangeRequest, isChangeKind } from './admin';
import { CAP_META, can } from '../rbac';
import { fmtMoney } from '../money';
import { bankMirrorRecon, safeguarding, transactionMatching } from '../recon';
import type { BankMovement, CommandResult, ExceptionItem, Proposal, Severity } from '../types';
import { acquirerSettlement, postWalletCreditAndFund, statusQuery as uc1StatusQuery } from './uc1';
import { creditWallet, sweepToSafeguard } from './uc2';
import { onPrefundConfirmed, statusQuery as uc3StatusQuery } from './uc3';
import { releaseCashback } from './uc4';
import { authResolve, completeDomesticRoute, continueRefund, settlementFile } from './uc5';
import { statusQuery as uc6StatusQuery } from './uc6';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

/* --------------------------------------------------------- bank movements */

/** Business follow-up once a previously pending bank movement is confirmed. */
export function afterMovementConfirmed(ctx: Ctx, mv: BankMovement, late: boolean): void {
  const txn = mv.txnId ? ctx.S.transactions[mv.txnId] : undefined;
  if (!txn) return;
  switch (mv.stepKey) {
    case 'uc1.mdrgap':
      markStep(ctx, txn, 'uc1.mdrgap', 'done', 'Operational → Pre-fund confirmed (Business rule awaiting client confirmation)');
      markStep(ctx, txn, 'uc1.recon', 'done', 'Pre-fund gap closed');
      resolveTxnExceptions(ctx, txn, 'mdr_topup_missing', 'Operational → Pre-fund movement confirmed by bank record');
      if (txn.settlement.code === 'settled') txn.reconStatus = 'matched';
      break;
    case 'uc2.sweep':
      markStep(ctx, txn, 'uc2.sweep', 'done', late ? 'Confirmed late' : undefined);
      markStep(ctx, txn, 'uc2.recon', 'done');
      resolveTxnExceptions(ctx, txn, 'bank_movement_unconfirmed', 'VIBAN Pool → Safeguard confirmed by bank record');
      txn.reconStatus = late ? 'timing' : 'matched';
      break;
    case 'uc3.prefund':
      if (txn.status === 'unknown') {
        resolveTxnExceptions(ctx, txn, 'transfer_timeout', 'Bank record located — Pre-fund debit confirmed once');
      }
      onPrefundConfirmed(ctx, txn);
      break;
    case 'uc4.funding':
      markStep(ctx, txn, 'uc4.funding', 'done', 'Operational → Safeguard confirmed on retry');
      setSettlement(txn, 'settled', 'Funded from Operational');
      resolveTxnExceptions(ctx, txn, 'cashback_funding_missing', 'Operational → Safeguard confirmed by bank record');
      txn.reconStatus = 'matched';
      break;
    case 'uc5.route_fab':
      completeDomesticRoute(ctx, txn, late);
      resolveTxnExceptions(ctx, txn, 'fab_settlement_missing', 'FAB record received — movement confirmed');
      break;
    case 'uc5r.land':
      continueRefund(ctx, txn);
      resolveTxnExceptions(ctx, txn, 'fab_settlement_missing', 'Refund credit confirmed in FAB Settlement');
      break;
    default:
      break;
  }
}

export function movementConfirm(ctx: Ctx, cmd: C<'BANK_MOVEMENT_CONFIRM'>): CommandResult {
  const mv = ctx.S.movements[cmd.movementId];
  if (!mv) return { ok: false, message: 'Movement not found' };
  if (mv.status === 'confirmed') return { ok: false, message: 'Movement already confirmed' };
  confirmMovement(ctx, mv.id, { late: cmd.late ?? true });
  afterMovementConfirmed(ctx, mv, cmd.late ?? true);
  audit(ctx, 'Bank movement confirmed', 'BankMovement', mv.id, `${mv.description} — ${fmtMoney(mv.amount, mv.currency)} (bank record received)`);
  return { ok: true, txnId: mv.txnId, entityId: mv.id };
}

export function movementFail(ctx: Ctx, cmd: C<'BANK_MOVEMENT_FAIL'>): CommandResult {
  const mv = ctx.S.movements[cmd.movementId];
  if (!mv) return { ok: false, message: 'Movement not found' };
  failMovement(ctx, mv.id, cmd.reason);
  audit(ctx, 'Bank movement failed', 'BankMovement', mv.id, cmd.reason);
  return { ok: true, txnId: mv.txnId, entityId: mv.id };
}

export function bankRecordInject(ctx: Ctx, cmd: C<'BANK_RECORD_INJECT'>): CommandResult {
  const id = injectBankRecord(ctx, cmd.account, cmd.amount, cmd.reference, cmd.description);
  audit(ctx, 'Bank-only record received (simulated)', 'BankRecord', id, `${cmd.account}: ${fmtMoney(cmd.amount, ctx.S.config.currency, { sign: true })} — ${cmd.description}`);
  return { ok: true, entityId: id };
}

/* ------------------------------------------------------------- exceptions */

const BUMP: Record<Severity, Severity> = { low: 'medium', medium: 'high', high: 'critical', critical: 'critical' };

function excHistory(ctx: Ctx, exc: ExceptionItem, action: string, note: string): void {
  exc.history.push({ at: ctx.at, actor: ctx.actor, action, note });
}

export function exceptionAction(ctx: Ctx, cmd: C<'EXCEPTION_ACTION'>): CommandResult {
  const S = ctx.S;
  const exc = S.exceptions[cmd.exceptionId];
  if (!exc) return { ok: false, message: 'Exception not found' };
  if (exc.status === 'resolved') return { ok: false, message: 'Exception already resolved' };
  const txn = exc.txnId ? S.transactions[exc.txnId] : undefined;
  switch (cmd.action) {
    case 'investigate':
      exc.status = 'investigating';
      exc.owner = ctx.actor;
      excHistory(ctx, exc, 'Investigate', cmd.note || `Assigned to ${ctx.actor}`);
      break;
    case 'escalate':
      exc.status = 'escalated';
      exc.severity = BUMP[exc.severity];
      excHistory(ctx, exc, 'Escalate', cmd.note || `Escalated to finance control (severity ${exc.severity})`);
      break;
    case 'retry_status_query': {
      const r = cmd.result ?? '';
      excHistory(ctx, exc, 'Retry status query', `Simulated result: ${r || 'n/a'}`);
      if (exc.status === 'open') exc.status = 'investigating';
      if (r === 'still_missing') {
        exc.evidence.push(`${ctx.at.slice(0, 16).replace('T', ' ')} status query: still not received`);
        break;
      }
      if (!txn && !exc.data.movementId) break;
      switch (exc.type) {
        case 'gateway_timeout':
          return wrap(uc1StatusQuery(ctx, { type: 'UC1_STATUS_QUERY', txnId: txn!.id, result: r === 'captured' ? 'captured' : 'not_captured' }), exc);
        case 'transfer_timeout':
          return wrap(uc3StatusQuery(ctx, { type: 'UC3_STATUS_QUERY', txnId: txn!.id, result: r === 'completed' ? 'completed' : 'rejected' }), exc);
        case 'p2p_timeout':
          return wrap(uc6StatusQuery(ctx, { type: 'UC6_STATUS_QUERY', txnId: txn!.id, result: r === 'posted' ? 'posted' : 'not_posted' }), exc);
        case 'auth_timeout':
          return wrap(authResolve(ctx, { type: 'UC5_AUTH_RESOLVE', txnId: txn!.id, result: r === 'approved' ? 'approved' : 'declined' }), exc);
        case 'acquirer_settlement_missing':
          return wrap(acquirerSettlement(ctx, { type: 'UC1_ACQUIRER_SETTLEMENT', txnId: txn!.id, scenario: 'normal' }), exc);
        case 'visa_file_missing':
          return wrap(settlementFile(ctx, { type: 'UC5_SETTLEMENT_FILE', txnId: txn!.id, scenario: 'normal' }), exc);
        case 'cashback_credit_failed':
          releaseCashback(ctx, txn!, 'normal');
          resolveException(ctx, exc, 'Retry succeeded — wallet credited and Operational → Safeguard confirmed');
          return { ok: true, txnId: txn!.id };
        case 'mdr_topup_missing':
        case 'bank_movement_unconfirmed':
        case 'cashback_funding_missing':
        case 'fab_settlement_missing': {
          const mid = String(exc.data.movementId ?? '');
          const mv = S.movements[mid];
          if (!mv) return { ok: false, message: 'Linked movement not found' };
          confirmMovement(ctx, mid, { late: true });
          afterMovementConfirmed(ctx, mv, true);
          if (S.exceptions[exc.id].status !== 'resolved') resolveException(ctx, exc, 'Bank record found by status query — movement confirmed');
          return { ok: true, txnId: mv.txnId };
        }
        default:
          excHistory(ctx, exc, 'Retry status query', 'No status query applicable for this exception type');
      }
      break;
    }
    case 'match':
      if (exc.moneyImpact) {
        return { ok: false, message: 'Matching this exception moves money in the ledger — submit a maker-checker proposal instead.' };
      }
      excHistory(ctx, exc, 'Match', cmd.note || 'Matched to the original record');
      resolveException(ctx, exc, cmd.note || 'Matched to the original record — no posting required');
      break;
    case 'resolve': {
      const approved = exc.proposalIds.some((id) => S.proposals[id]?.status === 'approved');
      if (exc.moneyImpact && !approved) {
        return { ok: false, message: 'Money is involved: resolution requires an approved maker-checker proposal (or a successful status query).' };
      }
      resolveException(ctx, exc, cmd.note || 'Resolved by operations');
      break;
    }
    default:
      return { ok: false, message: 'Unknown action' };
  }
  audit(ctx, `Exception ${cmd.action}`, 'Exception', exc.id, cmd.note ?? exc.title);
  return { ok: true, entityId: exc.id };
}

function wrap(res: CommandResult, exc: ExceptionItem): CommandResult {
  return { ...res, entityId: exc.id };
}

/* --------------------------------------------------------- maker-checker */

const STATUS_LABEL: Record<Proposal['status'], string> = {
  draft: 'Draft',
  pending_checker: 'Pending Checker Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  resubmitted: 'Resubmitted',
};

export function proposalSave(ctx: Ctx, cmd: C<'PROPOSAL_SAVE'>): CommandResult {
  const S = ctx.S;
  const actor = ctx.ev.actor;
  if (isChangeKind(cmd.kind)) return { ok: false, message: 'Access, branding and business-rule changes use a change request.' };
  const dr0 = cmd.lines.reduce((s, l) => s + l.debit, 0);
  const cr0 = cmd.lines.reduce((s, l) => s + l.credit, 0);
  if (!cmd.lines.length || dr0 !== cr0 || dr0 <= 0) return { ok: false, message: 'Proposed journal must balance and be greater than zero.' };
  if (!cmd.reason.trim()) return { ok: false, message: 'A reason is required.' };
  const exc = cmd.exceptionId ? S.exceptions[cmd.exceptionId] : undefined;
  if (cmd.proposalId) {
    const p = S.proposals[cmd.proposalId];
    if (!p) return { ok: false, message: 'Proposal not found' };
    if (p.maker.id !== actor.id) return { ok: false, message: 'Only the original maker can edit or resubmit this proposal.' };
    if (!['draft', 'rejected'].includes(p.status)) return { ok: false, message: `Proposal is ${STATUS_LABEL[p.status]} and cannot be edited.` };
    const wasRejected = p.status === 'rejected';
    Object.assign(p, {
      kind: cmd.kind,
      title: cmd.title,
      amount: cmd.amount,
      reason: cmd.reason,
      evidence: cmd.evidence,
      refs: cmd.refs,
      lines: cmd.lines,
      followUp: cmd.followUp,
      target: cmd.target ?? {},
      version: p.version + 1,
    });
    p.status = cmd.submit ? (wasRejected ? 'resubmitted' : 'pending_checker') : 'draft';
    if (cmd.submit) p.submittedAt = ctx.at;
    p.history.push({ at: ctx.at, by: actor.name, status: p.status, note: cmd.submit ? (wasRejected ? 'Revised and resubmitted' : 'Submitted for approval') : 'Draft updated' });
    if (exc && cmd.submit) {
      exc.status = 'pending_approval';
      excHistory(ctx, exc, wasRejected ? 'Resubmitted' : 'Submitted for approval', `${p.id} v${p.version}`);
    }
    audit(ctx, `Proposal ${STATUS_LABEL[p.status]}`, 'Proposal', p.id, `${p.title} ${fmtMoney(p.amount, p.currency)} (v${p.version})`);
    return { ok: true, entityId: p.id };
  }
  const id = `MC-${ctx.ev.id}`;
  const txn = exc?.txnId ? S.transactions[exc.txnId] : undefined;
  const p: Proposal = {
    id,
    exceptionId: exc?.id,
    kind: cmd.kind,
    title: cmd.title,
    amount: cmd.amount,
    currency: exc?.currency ?? txn?.currency ?? S.config.currency,
    reason: cmd.reason,
    evidence: cmd.evidence,
    refs: cmd.refs,
    lines: cmd.lines,
    followUp: cmd.followUp,
    target: cmd.target ?? {},
    status: cmd.submit ? 'pending_checker' : 'draft',
    maker: { id: actor.id, name: actor.name },
    createdAt: ctx.at,
    submittedAt: cmd.submit ? ctx.at : undefined,
    comments: [],
    history: [{ at: ctx.at, by: actor.name, status: cmd.submit ? 'pending_checker' : 'draft', note: cmd.submit ? 'Proposed and submitted for checker approval' : 'Draft created' }],
    version: 1,
    journalIds: [],
  };
  S.proposals[id] = p;
  if (exc) {
    exc.proposalIds.push(id);
    if (cmd.submit) exc.status = 'pending_approval';
    excHistory(ctx, exc, 'Propose action', `${p.title} — ${fmtMoney(p.amount, p.currency)} (${STATUS_LABEL[p.status]})`);
  }
  audit(ctx, `Proposal ${STATUS_LABEL[p.status]}`, 'Proposal', id, `${p.kind}: ${p.title} ${fmtMoney(p.amount, p.currency)}`);
  return { ok: true, entityId: id };
}

export function proposalDecide(ctx: Ctx, cmd: C<'PROPOSAL_DECIDE'>): CommandResult {
  const S = ctx.S;
  const actor = ctx.ev.actor;
  const p = S.proposals[cmd.proposalId];
  if (!p) return { ok: false, message: 'Proposal not found' };
  const needed = approvalCapFor(p.kind);
  if (!can(S, actor, needed)) {
    audit(ctx, 'Approval blocked — not permitted for role', 'Proposal', p.id, `${actor.name} (${ROLE_LABEL[actor.role] ?? actor.role}) may not ${CAP_META[needed].verb}`);
    return { ok: false, message: `Your role is not permitted to ${CAP_META[needed].verb}.` };
  }
  if (p.maker.id === actor.id) {
    audit(ctx, 'Segregation of duties violation blocked', 'Proposal', p.id, `${actor.name} attempted to ${cmd.decision} their own proposal`);
    return { ok: false, message: 'Segregation of duties: the maker cannot approve or reject their own request.' };
  }
  if (!['pending_checker', 'resubmitted'].includes(p.status)) return { ok: false, message: `Proposal is ${STATUS_LABEL[p.status]}.` };
  if (cmd.decision === 'reject' && !cmd.comment.trim()) return { ok: false, message: 'A rejection reason is required.' };
  if (isChangeKind(p.kind)) return decideChangeRequest(ctx, p, cmd.decision, cmd.comment);
  const exc = p.exceptionId ? S.exceptions[p.exceptionId] : undefined;
  p.checker = { id: actor.id, name: actor.name };
  p.decidedAt = ctx.at;
  p.comments.push({ at: ctx.at, by: actor.name, role: 'Checker', text: cmd.comment || (cmd.decision === 'approve' ? 'Approved' : '') });
  if (cmd.decision === 'reject') {
    p.status = 'rejected';
    p.history.push({ at: ctx.at, by: actor.name, status: 'rejected', note: `Rejected: ${cmd.comment} — returned to maker` });
    if (exc) {
      exc.status = 'investigating';
      excHistory(ctx, exc, 'Proposal rejected', `${p.id}: ${cmd.comment}`);
    }
    audit(ctx, 'Proposal rejected', 'Proposal', p.id, cmd.comment);
    return { ok: true, entityId: p.id };
  }
  // Approved: post to the simulated wallet platform ledger only.
  const txn = exc?.txnId ? S.transactions[exc.txnId] : undefined;
  const j = post(ctx, {
    txn,
    stepKey: 'adj',
    description: `Approved ${p.kind.replace('_', ' ')}: ${p.title} (${p.id})`,
    lines: p.lines,
    currency: p.currency,
    ref: p.id,
    type: 'adjustment',
    adjustmentRef: p.id,
  });
  p.journalIds.push(j.id);
  runFollowUp(ctx, p, j.id);
  p.status = 'approved';
  p.history.push({ at: ctx.at, by: actor.name, status: 'approved', note: `Approved — posted ${j.id} to the simulated wallet platform ledger (no real money moved)` });
  if (exc) {
    excHistory(ctx, exc, 'Proposal approved', `${p.id} approved by ${actor.name}; journal ${j.id}`);
    resolveException(ctx, exc, `Resolved by approved proposal ${p.id} (maker ${p.maker.name}, checker ${actor.name})`);
  }
  audit(ctx, 'Proposal approved', 'Proposal', p.id, `${p.title} ${fmtMoney(p.amount, p.currency)}; journal ${j.id}`);
  return { ok: true, entityId: p.id, txnId: txn?.id };
}

function runFollowUp(ctx: Ctx, p: Proposal, journalId: string): void {
  const S = ctx.S;
  const exc = p.exceptionId ? S.exceptions[p.exceptionId] : undefined;
  const txn = exc?.txnId ? S.transactions[exc.txnId] : undefined;
  const j = S.journals.find((x) => x.id === journalId)!;
  const walletId = p.target.walletId;
  switch (p.followUp) {
    case 'viban_release':
      if (txn && walletId) {
        const w = S.wallets[walletId];
        txn.walletId = walletId;
        txn.customerId = w?.customerId;
        markStep(ctx, txn, 'uc2.match', 'done', `Matched manually to ${walletId} by approved proposal ${p.id}`);
        markStep(ctx, txn, 'uc2.credit', 'done', 'Credited from suspense (approved proposal)');
        setStatus(ctx, txn, 'completed', 'Wallet balance updated', `Suspense released to ${walletId} by ${p.id}`);
        setSettlement(txn, 'settled', 'Funds received in VIBAN Pool');
        sweepToSafeguard(ctx, txn, p.amount, true);
        markStep(ctx, txn, 'uc2.recon', 'done', 'Matched after investigation');
        txn.reconStatus = 'matched';
      }
      break;
    case 'viban_return':
      confirmedMovementForJournal(ctx, j, '1130', 'EXT:SENDER', p.amount, 'Unmatched credit returned to sender (simulated)', txn);
      if (txn) {
        markStep(ctx, txn, 'uc2.recon', 'done', 'Returned to sender');
        setStatus(ctx, txn, 'returned', 'Returned to sender', `Returned to sender by approved proposal ${p.id}`);
        txn.reconStatus = 'matched';
      }
      break;
    case 'uc1_post_credit':
      if (txn) {
        postWalletCreditAndFund(ctx, txn, true);
        setStatus(ctx, txn, 'completed', 'Wallet balance updated', `Missing wallet credit posted by approved proposal ${p.id}`);
      }
      break;
    case 'uc2_post_credit':
      if (txn) {
        creditWallet(ctx, txn, true);
        sweepToSafeguard(ctx, txn, txn.amount, true);
        txn.reconStatus = 'matched';
      }
      break;
    case 'returned_release':
      moveNow(ctx, {
        txn,
        stepKey: 'uc3.returned',
        from: '1110',
        to: '1100',
        amount: p.amount,
        timing: 'On approval',
        description: 'Returned transfer funds moved Pre-fund → Safeguard (Business rule awaiting client confirmation)',
        lines: [dr('1100', p.amount), cr('1110', p.amount)],
        awaiting: true,
      });
      if (txn) setStatus(ctx, txn, 'returned', 'Returned to wallet', `Returned funds credited to wallet by ${p.id}`);
      break;
    case 'cashback_align':
      if (txn) {
        txn.amount += p.amount;
        addNote(ctx, txn, `Pending cashback aligned to campaign amount (+${fmtMoney(p.amount)}) by ${p.id}`);
      }
      break;
    case 'bank_transfer':
      confirmedMovementForJournal(ctx, j, p.target.from ?? '', p.target.to ?? '', p.amount, `Simulated movement for approved proposal ${p.id}`, txn);
      break;
    case 'link_bank_record': {
      const rec = S.bankRecords.find((r) => r.id === p.target.bankRecordId);
      if (rec) {
        const id = ctx.id('MOV');
        S.movements[id] = {
          id,
          stepKey: 'adj',
          from: rec.amount < 0 ? rec.account : 'EXT:BANK',
          to: rec.amount < 0 ? 'EXT:BANK' : rec.account,
          amount: Math.abs(rec.amount),
          currency: rec.currency,
          timing: 'Bank-initiated',
          businessDate: rec.businessDate,
          description: rec.description,
          status: 'confirmed',
          requestedAt: rec.at,
          confirmedAt: ctx.at,
          bankRecordIds: [rec.id],
          journalId: j.id,
          lines: [],
          history: [{ at: ctx.at, note: `Bank-only record linked to adjustment ${j.id} (${p.id})` }],
        };
        rec.movementId = id;
        rec.flags = rec.flags.filter((f) => f !== 'no_ledger_entry');
        j.bankMovementId = id;
      }
      break;
    }
    case 'refund_release':
      if (txn) {
        if (walletId && !txn.walletId) {
          txn.walletId = walletId;
          txn.customerId = S.wallets[walletId]?.customerId;
        }
        // Reclassify 1210 vs suspense: the refund continues through land → Safeguard → customer.
        markStep(ctx, txn, 'uc5r.file', 'done', `Matched to customer by approved proposal ${p.id}`);
        setStatus(ctx, txn, 'refund_processing', 'Refund processing', `Matched after investigation (${p.id})`);
        setSettlement(txn, 'in_progress', 'Awaiting refund funds');
      }
      break;
    default:
      break;
  }
}

/* ---------------------------------------------------------- reconciliation */

export function reconRun(ctx: Ctx, cmd: C<'RECON_RUN'>): CommandResult {
  const S = ctx.S;
  let summary = '';
  let issues = 0;
  if (cmd.kind === 'bank_mirror') {
    const rows = bankMirrorRecon(S);
    for (const r of rows) {
      for (const rec of r.unmatchedBank) {
        const exists = Object.values(S.exceptions).some((e) => e.type === 'bank_mirror_mismatch' && e.data.bankRecordId === rec.id);
        if (!exists) {
          raiseException(ctx, 'bank_mirror_mismatch', {
            amount: Math.abs(rec.amount),
            reference: rec.reference,
            account: r.code,
            evidence: [`${r.name}: bank-reported ${fmtMoney(r.bankBalance)} vs mirror ${fmtMoney(r.mirrorBalance)}`, `Bank record ${rec.id}: ${rec.description} (${fmtMoney(rec.amount, rec.currency, { sign: true })})`, 'No matching wallet platform ledger entry'],
            data: { bankRecordId: rec.id, signedAmount: rec.amount },
            titleSuffix: r.name,
          });
        }
      }
    }
    issues = rows.filter((r) => r.status === 'Unreconciled').length;
    const timing = rows.filter((r) => r.status === 'Timing differences').length;
    summary = `${rows.length} accounts: ${rows.length - issues - timing} reconciled, ${timing} with timing differences, ${issues} unreconciled`;
  } else if (cmd.kind === 'safeguarding') {
    const sg = safeguarding(S);
    const open = Object.values(S.exceptions).find((e) => e.type === 'safeguarding_shortfall' && e.status !== 'resolved');
    if (sg.difference < 0 && !open) {
      raiseException(ctx, 'safeguarding_shortfall', {
        amount: -sg.difference,
        reference: `SG-${ctx.today}`,
        account: '1100',
        evidence: [
          `Requirement ${fmtMoney(sg.requirement)} (wallets ${fmtMoney(sg.liabilities)} + pending per policy)`,
          `Eligible safeguarded funds ${fmtMoney(sg.eligible)} (accounts: ${S.config.safeguardingAccounts.join(', ')})`,
          `Outstanding items net ${fmtMoney(sg.outstandingNet)}`,
        ],
      });
    } else if (sg.difference >= 0 && open) {
      resolveException(ctx, open, `Safeguarding position restored (surplus ${fmtMoney(sg.difference)}) at reconciliation run`);
    }
    issues = sg.difference < 0 ? 1 : 0;
    summary = `${sg.status}: eligible ${fmtMoney(sg.eligible)} vs requirement ${fmtMoney(sg.requirement)} (difference ${fmtMoney(sg.difference)})`;
  } else {
    const rows = transactionMatching(S).filter((r) => (cmd.kind === 'uc5' ? r.txn.kind === 'visa_purchase' : true));
    issues = rows.filter((r) => ['Unmatched', 'Variance'].includes(r.result)).length;
    summary = `${rows.length} transactions: ${rows.filter((r) => r.result === 'Matched').length} matched, ${rows.filter((r) => r.result === 'Timing difference').length} timing, ${issues} unmatched/variance`;
  }
  const id = ctx.id('RCN');
  S.reconRuns.push({ id, kind: cmd.kind, at: ctx.at, actor: ctx.actor, summary, issues });
  audit(ctx, 'Reconciliation run', 'Reconciliation', id, `${cmd.kind}: ${summary}`);
  return { ok: true, entityId: id, message: summary };
}

export function safeguardingReview(ctx: Ctx, cmd: C<'SAFEGUARDING_REVIEW'>): CommandResult {
  const S = ctx.S;
  const actor = ctx.ev.actor;
  if (cmd.action === 'prepare') {
    const sg = safeguarding(S);
    const id = `SGR-${ctx.ev.id}`;
    S.safeguardingReviews.push({
      id,
      businessDate: ctx.today,
      status: 'pending_checker',
      preparedBy: actor.name,
      preparedById: actor.id,
      snapshot: { requirement: sg.requirement, eligible: sg.eligible, difference: sg.difference },
      history: [{ at: ctx.at, by: actor.name, action: 'Prepared and submitted', comment: cmd.comment ?? sg.status }],
    });
    audit(ctx, 'Safeguarding reconciliation submitted', 'SafeguardingReview', id, sg.status);
    return { ok: true, entityId: id };
  }
  const r = S.safeguardingReviews.find((x) => x.id === cmd.reviewId);
  if (!r) return { ok: false, message: 'Review not found' };
  if (cmd.action === 'approve' || cmd.action === 'reject') {
    if (r.preparedById === actor.id) {
      audit(ctx, 'Segregation of duties violation blocked', 'SafeguardingReview', r.id, `${actor.name} attempted to approve their own reconciliation`);
      return { ok: false, message: 'Segregation of duties: the preparer cannot approve their own reconciliation.' };
    }
    if (r.status !== 'pending_checker') return { ok: false, message: 'Review is not pending approval.' };
    if (cmd.action === 'reject' && !cmd.comment?.trim()) return { ok: false, message: 'A rejection comment is required.' };
    r.status = cmd.action === 'approve' ? 'approved' : 'rejected';
    r.approvedBy = actor.name;
    r.history.push({ at: ctx.at, by: actor.name, action: cmd.action === 'approve' ? 'Approved' : 'Rejected', comment: cmd.comment ?? '' });
    audit(ctx, `Safeguarding reconciliation ${r.status}`, 'SafeguardingReview', r.id, cmd.comment ?? '');
    return { ok: true, entityId: r.id };
  }
  return { ok: false, message: 'Unsupported action' };
}

/* ------------------------------------------------------------ config/cards */

export function configUpdate(ctx: Ctx, cmd: C<'CONFIG_UPDATE'>): CommandResult {
  const keys = Object.keys(cmd.patch);
  Object.assign(ctx.S.config, cmd.patch);
  audit(ctx, 'Configuration updated', 'Configuration', keys.join(','), keys.map((k) => `${k}=${JSON.stringify((cmd.patch as Record<string, unknown>)[k])}`).join('; '));
  return { ok: true };
}

export function cardUpdate(ctx: Ctx, cmd: C<'CARD_UPDATE'>): CommandResult {
  const card = ctx.S.cards[cmd.cardId];
  if (!card) return { ok: false, message: 'Card not found' };
  if (card.status === 'blocked') return { ok: false, message: 'This card is blocked.' };
  const before = card.status;
  if (cmd.status) card.status = cmd.status;
  if (cmd.controls) card.controls = { ...card.controls, ...cmd.controls };
  const action = cmd.status && cmd.status !== before ? (cmd.status === 'frozen' ? 'Card frozen' : 'Card unfrozen') : 'Card controls updated';
  audit(ctx, action, 'Card', card.id, `status=${card.status}; online=${card.controls.online}; international=${card.controls.international}; contactless=${card.controls.contactless}; atm=${card.controls.atm}`);
  return { ok: true, entityId: card.id };
}

export const NO_BANK = NO_BANK_MOVEMENT;
export { EXCEPTION_DEFS, raiseException, injectBankRecord, post };
