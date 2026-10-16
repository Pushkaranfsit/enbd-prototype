import { ACCOUNT_BY_CODE, BANK_MIRROR_CODES, CHART } from './accounts';
import { movementFor, normalBal, rawBal, walletAvailable, walletHolds, walletLedger } from './core';
import { bankMirrorRecon, safeguarding, transactionMatching } from './recon';
import type { DemoState, Journal, Minor, Transaction, UseCase } from './types';

export interface WalletSummary {
  walletId: string;
  ledger: Minor;
  available: Minor;
  holds: Minor;
  pendingIn: Minor;
  cashbackPending: Minor;
  refundPending: Minor;
}

export function walletSummary(S: DemoState, walletId: string): WalletSummary {
  const cashbackPending = normalBal(S, '2400', walletId);
  // Customer-facing: full refund amount of refunds whose file has been processed.
  const refundPending = Object.values(S.transactions)
    .filter((t) => t.kind === 'visa_refund' && t.walletId === walletId && t.status === 'refund_processing')
    .reduce((s, t) => s + t.amount, 0);
  return {
    walletId,
    ledger: walletLedger(S, walletId),
    available: walletAvailable(S, walletId),
    holds: walletHolds(S, walletId),
    pendingIn: cashbackPending + refundPending,
    cashbackPending,
    refundPending,
  };
}

/** Transactions visible to a wallet (sent and received), newest first. */
export function walletTransactions(S: DemoState, walletId: string): Transaction[] {
  return S.txnOrder
    .map((id) => S.transactions[id])
    .filter((t) => t.walletId === walletId || t.counterpartyWalletId === walletId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function allTransactions(S: DemoState): Transaction[] {
  return S.txnOrder.map((id) => S.transactions[id]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function txnJournals(S: DemoState, txnId: string): Journal[] {
  return S.journals.filter((j) => j.txnId === txnId);
}

export function trialBalance(S: DemoState): Array<{ code: string; name: string; debit: Minor; credit: Minor; balance: Minor }> {
  return CHART.map((a) => {
    let debit = 0;
    let credit = 0;
    for (const j of S.journals) {
      if (j.currency !== S.config.currency) continue;
      for (const l of j.lines) {
        if (l.account === a.code) {
          debit += l.debit;
          credit += l.credit;
        }
      }
    }
    return { code: a.code, name: a.name, debit, credit, balance: normalBal(S, a.code) };
  });
}

export const USE_CASE_LABEL: Record<UseCase, string> = {
  ONB: 'Onboarding',
  UC1: 'UC1 Card top-up',
  UC2: 'UC2 VIBAN top-up',
  UC3: 'UC3 External transfer',
  UC4: 'UC4 Cashback',
  UC5: 'UC5 Visa purchase & refund',
  UC6: 'UC6 P2P transfer',
  OPS: 'Operations',
  ADJ: 'Adjustment',
};

export interface DashboardStats {
  liabilities: Minor;
  safeguardBank: Minor;
  safeguardingDifference: Minor;
  safeguardingStatus: string;
  balances: Array<{ code: string; name: string; bank: Minor; mirror: Minor }>;
  volumes: Array<{ useCase: UseCase; count: number; amount: Minor }>;
  pendingAcquirer: Transaction[];
  pendingVisa: Transaction[];
  pendingRefunds: Transaction[];
  pendingRefills: Transaction[];
  unreconciled: number;
  openExceptions: number;
  failedOrUnknown: Transaction[];
  pendingApprovals: number;
}

export function dashboard(S: DemoState): DashboardStats {
  const sg = safeguarding(S);
  const txns = allTransactions(S);
  const volumes = (['UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6'] as UseCase[]).map((uc) => {
    const list = txns.filter((t) => t.useCase === uc && t.kind !== 'visa_fee');
    return { useCase: uc, count: list.length, amount: list.reduce((s, t) => s + t.amount, 0) };
  });
  const recon = transactionMatching(S);
  const mirror = bankMirrorRecon(S);
  return {
    liabilities: sg.liabilities,
    safeguardBank: S.bankBal['1100'] ?? 0,
    safeguardingDifference: sg.difference,
    safeguardingStatus: sg.status,
    balances: BANK_MIRROR_CODES.map((code) => ({ code, name: ACCOUNT_BY_CODE[code].name, bank: S.bankBal[code] ?? 0, mirror: rawBal(S, code) })),
    volumes,
    pendingAcquirer: txns.filter((t) => t.kind === 'card_topup' && ['waiting', 'overdue'].includes(t.settlement.code)),
    pendingVisa: txns.filter((t) => t.kind === 'visa_purchase' && ['authorized', 'unknown', 'settled'].includes(t.status)),
    pendingRefunds: txns.filter((t) => t.kind === 'visa_refund' && !['completed', 'failed'].includes(t.status)),
    pendingRefills: txns.filter((t) => t.kind === 'external_transfer' && movementFor(S, t.id, 'uc3.prefund')?.status === 'confirmed' && !movementFor(S, t.id, 'uc3.refill')),
    unreconciled: recon.filter((r) => ['Unmatched', 'Variance'].includes(r.result)).length + mirror.filter((m) => m.status === 'Unreconciled').length,
    openExceptions: Object.values(S.exceptions).filter((e) => e.status !== 'resolved').length,
    failedOrUnknown: txns.filter((t) => ['failed', 'declined', 'unknown', 'needs_investigation', 'in_suspense'].includes(t.status)),
    pendingApprovals: Object.values(S.proposals).filter((p) => p.status === 'pending_checker' || p.status === 'resubmitted').length,
  };
}

export function customerWallet(S: DemoState, customerId: string) {
  const c = S.customers[customerId];
  return c?.walletId ? S.wallets[c.walletId] : undefined;
}

/** The wallet's current card: the newest card that has not been replaced. */
export function cardForWallet(S: DemoState, walletId: string) {
  const list = Object.values(S.cards).filter((c) => c.walletId === walletId);
  return list.find((c) => !c.replacedById && c.status !== 'blocked') ?? list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function cardsForWallet(S: DemoState, walletId: string) {
  return Object.values(S.cards)
    .filter((c) => c.walletId === walletId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function disputesForWallet(S: DemoState, walletId: string) {
  return Object.values(S.disputes)
    .filter((d) => d.walletId === walletId)
    .sort((a, b) => b.raisedAt.localeCompare(a.raisedAt));
}

export function accountBalance(S: DemoState, code: string, sub?: string): Minor {
  return normalBal(S, code, sub);
}

export { bankMirrorRecon, safeguarding, transactionMatching };
