import { accountName, BANK_ACCOUNTS } from './accounts';
import { movementFor, normalBal, rawBal } from './core';
import type { BankMovement, BankRecord, DemoState, ExternalRecord, Journal, Minor, Transaction } from './types';

/* --------------------------------------------------- B. Bank mirror recon */

export interface BankMirrorRow {
  code: string;
  name: string;
  heldAt: string;
  opening: Minor;
  bankBalance: Minor;
  mirrorBalance: Minor;
  variance: Minor;
  records: BankRecord[];
  matched: BankRecord[];
  unmatchedBank: BankRecord[];
  ledgerWithoutBank: Journal[];
  pending: BankMovement[];
  duplicates: ExternalRecord[];
  foreign: Array<{ currency: string; bank: Minor; mirror: Minor }>;
  status: 'Reconciled' | 'Timing differences' | 'Unreconciled';
}

const DUP_ACCOUNT: Partial<Record<ExternalRecord['type'], string>> = {
  fab_record: '1160',
  acquirer_settlement: '1120',
  credit_notification: '1130',
};

export function bankMirrorRecon(S: DemoState): BankMirrorRow[] {
  return BANK_ACCOUNTS.map((a) => {
    const records = S.bankRecords.filter((r) => r.account === a.code && r.currency === S.config.currency);
    const matched: BankRecord[] = [];
    const unmatchedBank: BankRecord[] = [];
    let opening = 0;
    for (const r of records) {
      const mv = r.movementId ? S.movements[r.movementId] : undefined;
      if (mv && mv.journalId) {
        matched.push(r);
        const j = S.journals.find((x) => x.id === mv.journalId);
        if (j?.type === 'opening') opening += r.amount;
      } else unmatchedBank.push(r);
    }
    const ledgerWithoutBank = S.journals.filter(
      (j) => j.currency === S.config.currency && !j.bankMovementId && j.lines.some((l) => l.account === a.code),
    );
    const pending = Object.values(S.movements).filter((m) => m.status === 'requested' && (m.from === a.code || m.to === a.code));
    const duplicates = S.external.filter((e) => e.status === 'ignored_duplicate' && DUP_ACCOUNT[e.type] === a.code);
    const bankBalance = S.bankBal[a.code] ?? 0;
    const mirrorBalance = rawBal(S, a.code);
    const variance = bankBalance - mirrorBalance;
    const foreignCurrencies = new Set(
      S.bankRecords.filter((r) => r.account === a.code && r.currency !== S.config.currency).map((r) => r.currency),
    );
    const foreign = [...foreignCurrencies].map((cur) => ({
      currency: cur,
      bank: S.bankBal[`${a.code}@${cur}`] ?? 0,
      mirror: rawBal(S, `${a.code}@${cur}`),
    }));
    const status: BankMirrorRow['status'] =
      variance !== 0 || unmatchedBank.length || ledgerWithoutBank.length
        ? 'Unreconciled'
        : pending.length
          ? 'Timing differences'
          : 'Reconciled';
    return {
      code: a.code,
      name: a.name,
      heldAt: a.heldAt,
      opening,
      bankBalance,
      mirrorBalance,
      variance,
      records,
      matched,
      unmatchedBank,
      ledgerWithoutBank,
      pending,
      duplicates,
      foreign,
      status,
    };
  });
}

/* ------------------------------------------------ A. Transaction matching */

export type MatchStatus = 'matched' | 'missing' | 'not_due' | 'variance' | 'timing' | 'n/a';

export interface MatchSource {
  label: string;
  amount: Minor | null;
  ref: string;
  status: MatchStatus;
  note?: string;
}

export interface TxnMatchRow {
  txn: Transaction;
  ledgerAmount: Minor;
  sources: MatchSource[];
  result: 'Matched' | 'Timing difference' | 'Unmatched' | 'Variance' | 'Not yet due' | 'No external records';
}

function ext(S: DemoState, txnId: string, type: ExternalRecord['type']): ExternalRecord | undefined {
  return S.external.find((e) => e.txnId === txnId && e.type === type && e.status !== 'ignored_duplicate');
}

function mvSource(S: DemoState, txn: Transaction, stepKey: string, label: string, expected: Minor, due: boolean): MatchSource {
  const mv = movementFor(S, txn.id, stepKey);
  if (!mv) return { label, amount: null, ref: '—', status: due ? 'missing' : 'not_due' };
  if (mv.status !== 'confirmed') return { label, amount: mv.amount, ref: mv.id, status: due ? 'missing' : 'timing', note: 'Requested — no bank record yet' };
  return { label, amount: mv.amount, ref: mv.bankRecordIds[0] ?? mv.id, status: mv.amount === expected ? (mv.late ? 'timing' : 'matched') : 'variance', note: mv.late ? 'Received late' : undefined };
}

function ledgerFor(S: DemoState, txnId: string, stepPrefix: string): Minor {
  return S.journals
    .filter((j) => j.txnId === txnId && j.stepKey?.startsWith(stepPrefix))
    .reduce((s, j) => s + j.lines.reduce((x, l) => x + l.debit, 0), 0);
}

export function transactionMatching(S: DemoState): TxnMatchRow[] {
  const rows: TxnMatchRow[] = [];
  for (const id of S.txnOrder) {
    const t = S.transactions[id];
    if (['declined', 'cancelled'].includes(t.status) || (t.status === 'failed' && t.kind !== 'external_transfer')) continue;
    const sources: MatchSource[] = [];
    let ledgerAmount = t.amount;
    switch (t.kind) {
      case 'card_topup': {
        const cap = ext(S, t.id, 'gateway_capture');
        sources.push({ label: 'Card gateway capture', amount: cap?.amount ?? null, ref: cap?.reference ?? '—', status: cap ? (cap.amount === t.amount ? 'matched' : 'variance') : t.status === 'unknown' ? 'timing' : 'missing' });
        sources.push(mvSource(S, t, 'uc1.prefund', 'Pre-fund → Safeguard (T+0)', t.amount, t.status === 'completed'));
        const acq = ext(S, t.id, 'acquirer_settlement');
        const expectedNet = Number(t.meta.expectedNet ?? 0);
        sources.push({
          label: 'Acquirer settlement report (T+1)',
          amount: acq?.amount ?? null,
          ref: acq?.reference ?? '—',
          status: acq ? (acq.amount === expectedNet ? (acq.status === 'late' ? 'timing' : 'matched') : 'variance') : t.settlement.code === 'overdue' ? 'missing' : 'not_due',
          note: acq ? `Expected net ${expectedNet / 100}` : undefined,
        });
        sources.push(mvSource(S, t, 'uc1.settle', 'Collection account credit (T+1)', acq?.amount ?? expectedNet, !!acq));
        sources.push(mvSource(S, t, 'uc1.mdrgap', 'Operational → Pre-fund MDR gap (awaiting confirmation)', Number(t.meta.expectedMdr ?? 0), !!acq && S.config.operationalCoversMdrGap));
        break;
      }
      case 'viban_topup': {
        const n = ext(S, t.id, 'credit_notification');
        sources.push({ label: 'Credit notification', amount: n?.amount ?? null, ref: n?.reference ?? '—', status: n ? (n.amount === t.amount ? (n.status === 'late' ? 'timing' : 'matched') : 'variance') : 'missing' });
        sources.push(mvSource(S, t, 'uc2.incoming', 'VIBAN Pool account transaction', t.amount, true));
        sources.push(mvSource(S, t, 'uc2.sweep', 'VIBAN Pool → Safeguard', t.amount, t.status === 'completed'));
        ledgerAmount = ledgerFor(S, t.id, 'uc2.credit');
        break;
      }
      case 'external_transfer': {
        const st = ext(S, t.id, 'transfer_status');
        sources.push({ label: 'Transfer status record', amount: st?.amount ?? null, ref: st?.reference ?? '—', status: st ? 'matched' : t.status === 'failed' ? 'n/a' : t.status === 'unknown' ? 'missing' : 'timing' });
        sources.push(mvSource(S, t, 'uc3.prefund', 'Pre-fund debit (T+0)', t.amount + t.fee, t.status === 'completed'));
        sources.push(mvSource(S, t, 'uc3.refill', 'Safeguard → Pre-fund refill (T+1)', t.amount + t.fee, false));
        ledgerAmount = t.amount + t.fee;
        break;
      }
      case 'cashback':
        sources.push(mvSource(S, t, 'uc4.funding', 'Operational → Safeguard (T+0 of grant)', t.amount - Number(t.meta.cancelled ?? 0), t.meta.cashbackState === 'available' || t.meta.cashbackState === 'clawed_back'));
        break;
      case 'visa_purchase': {
        const five = fivePoint(S, t);
        sources.push(...five.points);
        ledgerAmount = five.ledger;
        break;
      }
      case 'visa_refund': {
        const f = ext(S, t.id, 'visa_refund_file');
        const net = t.amount - Number(t.meta.interchangeReturn ?? 0);
        sources.push({ label: 'Visa refund file (net)', amount: f?.amount ?? null, ref: f?.reference ?? '—', status: f ? (f.amount === net ? 'matched' : 'variance') : 'not_due' });
        sources.push(mvSource(S, t, 'uc5r.land', t.meta.region === 'domestic' ? 'FAB Settlement credit' : 'Visa Settlement credit', net, !!f && t.status !== 'in_suspense'));
        sources.push(mvSource(S, t, 'uc5r.safeguard', 'Refund → Safeguard', net, false));
        sources.push(mvSource(S, t, 'uc5r.operational', 'Operational interchange return', Number(t.meta.interchangeReturn ?? 0), false));
        ledgerAmount = ledgerFor(S, t.id, 'uc5r.credit');
        break;
      }
      case 'visa_fee':
        sources.push(mvSource(S, t, 'uc5.visa_fees', 'Operational account debit', t.amount, true));
        break;
      default:
        break;
    }
    if (!sources.length) {
      rows.push({ txn: t, ledgerAmount, sources: [{ label: 'No external bank movement — internal ledger transaction only.', amount: null, ref: '—', status: 'n/a' }], result: 'No external records' });
      continue;
    }
    const st = sources.map((s) => s.status);
    const result: TxnMatchRow['result'] = st.includes('variance')
      ? 'Variance'
      : st.includes('missing')
        ? 'Unmatched'
        : st.includes('timing')
          ? 'Timing difference'
          : st.every((s) => s === 'not_due' || s === 'n/a')
            ? 'Not yet due'
            : 'Matched';
    rows.push({ txn: t, ledgerAmount, sources, result });
  }
  return rows;
}

/* ------------------------------------------------------ UC5 five-point */

export interface FivePoint {
  ledger: Minor;
  points: MatchSource[];
}

export function fivePoint(S: DemoState, t: Transaction): FivePoint {
  const file = ext(S, t.id, 'visa_settlement_file');
  const auth = S.external.find((e) => e.txnId === t.id && e.type === 'issuer_authorization' && e.status !== 'ignored_duplicate');
  const settled = Number(t.meta.settledAmount ?? t.amount);
  const fileProcessed = !!file;
  const ledger = fileProcessed ? ledgerFor(S, t.id, 'uc5.file') : 0;
  const points: MatchSource[] = [
    {
      label: '① Wallet platform ledger',
      amount: fileProcessed ? ledger : t.amount,
      ref: fileProcessed ? 'Final debit 2100 → 2200' : 'Hold only (not posted)',
      status: fileProcessed ? 'matched' : 'not_due',
      note: fileProcessed ? undefined : 'Hold — no posting before T+2',
    },
    {
      label: '② Visa settlement file (T+2)',
      amount: file?.amount ?? null,
      ref: file?.fileName ?? '—',
      status: file ? (file.amount === ledger ? (file.status === 'late' ? 'timing' : 'matched') : 'variance') : t.settlement.code === 'overdue' ? 'missing' : 'not_due',
    },
    {
      label: '③ Issuer processor',
      amount: auth?.amount ?? null,
      ref: auth?.reference ?? '—',
      status: auth ? (auth.amount === settled ? 'matched' : 'variance') : 'missing',
      note: auth && auth.amount !== settled ? 'Authorized ≠ settled' : undefined,
    },
    mvSource(S, t, 'uc5.safeguard', '④ Visa Settlement account (Safeguard → Visa Settlement)', settled, fileProcessed),
  ];
  if (t.meta.region === 'domestic') {
    const toFab = movementFor(S, t.id, 'uc5.route_fab');
    if (S.config.fabClientOwned) {
      points.push(mvSource(S, t, 'uc5.route_fab', '⑤ FAB Settlement account (domestic)', settled, false));
    } else {
      points.push(mvSource(S, t, 'uc5.route', '⑤ FAB settlement (not client-owned — single entry)', settled, false));
    }
    if (!toFab && movementFor(S, t.id, 'uc5.route')?.from === '1170') {
      points[4] = { label: '⑤ FAB Settlement account (domestic)', amount: null, ref: '—', status: 'missing', note: 'Misrouted: auto-debited from the international account' };
    }
  } else {
    points.push(mvSource(S, t, 'uc5.route', '⑤ Dedicated international account (auto-debit)', settled, false));
  }
  return { ledger: fileProcessed ? ledger : t.amount, points };
}

/* ------------------------------------------------ C. Safeguarding recon */

export interface SafeguardingResult {
  liabilities: Minor;
  walletCount: number;
  pendingItems: Array<{ code: string; name: string; amount: Minor }>;
  requirement: Minor;
  eligibleAccounts: Array<{ code: string; name: string; bank: Minor; mirror: Minor }>;
  eligible: Minor;
  difference: Minor;
  outstanding: Array<{ label: string; amount: Minor; txnId?: string; movementId?: string }>;
  outstandingNet: Minor;
  projected: Minor;
  approvedAdjustments: Journal[];
  status: 'Surplus' | 'Balanced' | 'Shortfall — requires review';
}

export function safeguarding(S: DemoState): SafeguardingResult {
  const liabilities = normalBal(S, '2100');
  const walletCount = Object.keys(S.wallets).length;
  const pendingItems = S.config.safeguardingPendingLiabilities.map((code) => ({ code, name: accountName(code), amount: normalBal(S, code) }));
  const requirement = liabilities + pendingItems.reduce((s, p) => s + p.amount, 0);
  const eligibleAccounts = S.config.safeguardingAccounts.map((code) => ({
    code,
    name: accountName(code),
    bank: S.bankBal[code] ?? 0,
    mirror: rawBal(S, code),
  }));
  const eligible = eligibleAccounts.reduce((s, a) => s + a.bank, 0);
  const outstanding: SafeguardingResult['outstanding'] = [];
  const scope = new Set(S.config.safeguardingAccounts);
  for (const mv of Object.values(S.movements)) {
    if (mv.status !== 'requested' || mv.currency !== S.config.currency) continue;
    if (scope.has(mv.to) && !scope.has(mv.from)) outstanding.push({ label: `Unconfirmed inflow: ${mv.description}`, amount: mv.amount, txnId: mv.txnId, movementId: mv.id });
    if (scope.has(mv.from) && !scope.has(mv.to)) outstanding.push({ label: `Unconfirmed outflow: ${mv.description}`, amount: -mv.amount, txnId: mv.txnId, movementId: mv.id });
  }
  if (scope.has('1100')) {
    for (const id of S.txnOrder) {
      const t = S.transactions[id];
      if (t.kind !== 'external_transfer') continue;
      const pre = movementFor(S, t.id, 'uc3.prefund');
      if (pre?.status === 'confirmed' && !movementFor(S, t.id, 'uc3.refill')) {
        outstanding.push({ label: `Safeguard → Pre-fund refill due T+1 (${t.id})`, amount: -(t.amount + t.fee), txnId: t.id });
      }
    }
  }
  const outstandingNet = outstanding.reduce((s, o) => s + o.amount, 0);
  const difference = eligible - requirement;
  const approvedAdjustments = S.journals.filter((j) => j.type === 'adjustment' && j.lines.some((l) => scope.has(l.account)));
  const status: SafeguardingResult['status'] = difference < 0 ? 'Shortfall — requires review' : difference === 0 ? 'Balanced' : 'Surplus';
  return {
    liabilities,
    walletCount,
    pendingItems,
    requirement,
    eligibleAccounts,
    eligible,
    difference,
    outstanding,
    outstandingNet,
    projected: difference + outstandingNet,
    approvedAdjustments,
    status,
  };
}
