import { defaultTheme } from '../config/brand';
import { DEFAULT_CONFIG, domesticSettlementBank, partnerBank } from '../config/business';
import { defaultRbac } from './rbac';
import { accountName, BANK_ACCOUNT_BY_CODE } from './accounts';
import type { DemoEvent } from './commands';
import { EXCEPTION_DEFS } from './exceptionCatalog';
import { addDays } from './money';
import type {
  BankMovement,
  DemoState,
  ExceptionItem,
  Hold,
  Journal,
  JournalLine,
  Minor,
  PendingPosting,
  SettlementInfo,
  StepStatus,
  TimelineStep,
  Transaction,
  TxStatus,
} from './types';

export class EngineError extends Error {}

export function createEmptyState(): DemoState {
  return {
    config: { ...DEFAULT_CONFIG, safeguardingAccounts: [...DEFAULT_CONFIG.safeguardingAccounts], safeguardingPendingLiabilities: [...DEFAULT_CONFIG.safeguardingPendingLiabilities] },
    customers: {},
    wallets: {},
    cards: {},
    disputes: {},
    fundingCards: {},
    beneficiaries: {},
    transactions: {},
    txnOrder: [],
    journals: [],
    holds: [],
    pending: [],
    bankRecords: [],
    movements: {},
    external: [],
    exceptions: {},
    proposals: {},
    audit: [],
    notifications: [],
    reconRuns: [],
    safeguardingReviews: [],
    rbac: defaultRbac(),
    branding: {
      versions: [{ id: 'BRV-1', version: 1, theme: defaultTheme(), approvedAt: '2026-09-01T06:00:00.000Z', maker: 'Initial configuration', checker: 'Initial configuration', note: 'Initial white-label configuration from the branding file' }],
      adminVersionId: 'BRV-1',
      mobileVersionId: 'BRV-1',
      deployments: [
        {
          id: 'DEP-INITIAL',
          versionId: 'BRV-1',
          version: 1,
          at: '2026-09-01T06:00:00.000Z',
          by: 'Initial configuration',
          kind: 'initial',
          status: 'live',
          steps: [{ label: 'Initial release', detail: 'Mobile app launched with theme v1 (simulated)' }],
          note: '',
        },
      ],
    },
    supportRequests: [],
    idempotency: {},
    processedMessages: {},
    results: {},
    acct: {},
    bankBal: {},
    lastEventAt: '',
    eventCount: 0,
  };
}

/** Per-event context: deterministic child IDs and the actor/time of the event. */
export class Ctx {
  private n = 0;
  constructor(public S: DemoState, public ev: DemoEvent) {}
  get at(): string {
    return this.ev.at;
  }
  get today(): string {
    return this.ev.at.slice(0, 10);
  }
  get actor(): string {
    return this.ev.actor.name;
  }
  id(prefix: string): string {
    this.n += 1;
    return `${prefix}-${this.ev.id}-${this.n}`;
  }
}

/* ------------------------------------------------------------------ audit */

export function audit(ctx: Ctx, action: string, entity: string, entityId: string, detail: string): void {
  ctx.S.audit.push({
    id: ctx.id('AUD'),
    at: ctx.at,
    actor: ctx.ev.actor.name,
    actorRole: ctx.ev.actor.role,
    surface: ctx.ev.actor.surface,
    action,
    entity,
    entityId,
    detail,
    eventId: ctx.ev.id,
  });
}

export function notify(ctx: Ctx, customerId: string | undefined, title: string, body: string, txnId?: string): void {
  if (!customerId) return;
  ctx.S.notifications.push({ id: ctx.id('NTF'), customerId, at: ctx.at, title, body, txnId });
}

/* ------------------------------------------------------------ transactions */

export function txnIdFor(ctx: Ctx, suffix = ''): string {
  return `TXN-${ctx.ev.id}${suffix}`;
}

export function getTxn(S: DemoState, id: string): Transaction {
  const t = S.transactions[id];
  if (!t) throw new EngineError(`Transaction ${id} not found`);
  return t;
}

export function createTxn(
  ctx: Ctx,
  t: Omit<Transaction, 'createdAt' | 'updatedAt' | 'history' | 'exceptionIds' | 'notes' | 'reconStatus' | 'externalRefs' | 'meta' | 'fee' | 'awaiting' | 'id'> &
    Partial<Pick<Transaction, 'id' | 'externalRefs' | 'meta' | 'fee' | 'awaiting' | 'reconStatus'>>,
): Transaction {
  const id = t.id ?? txnIdFor(ctx);
  const txn: Transaction = {
    fee: 0,
    externalRefs: [],
    meta: {},
    awaiting: false,
    reconStatus: 'not_due',
    ...t,
    id,
    createdAt: ctx.at,
    updatedAt: ctx.at,
    history: [],
    exceptionIds: [],
    notes: [],
  };
  txn.history.push({ at: ctx.at, status: txn.status, customerStatus: txn.customerStatus, note: 'Transaction created', actor: ctx.actor });
  ctx.S.transactions[id] = txn;
  ctx.S.txnOrder.push(id);
  return txn;
}

export function setStatus(ctx: Ctx, txn: Transaction, status: TxStatus, customerStatus: string, note: string): void {
  txn.status = status;
  txn.customerStatus = customerStatus;
  txn.updatedAt = ctx.at;
  txn.history.push({ at: ctx.at, status, customerStatus, note, actor: ctx.actor });
}

export function addNote(ctx: Ctx, txn: Transaction, note: string): void {
  txn.notes.push(note);
  txn.updatedAt = ctx.at;
  txn.history.push({ at: ctx.at, status: txn.status, customerStatus: txn.customerStatus, note, actor: ctx.actor });
}

export function setSettlement(txn: Transaction, code: SettlementInfo['code'], label: string): void {
  txn.settlement = { code, label };
}

export function step(
  key: string,
  label: string,
  tday: string,
  offset: number | null,
  opts: { awaiting?: boolean; bank?: boolean } = {},
): TimelineStep {
  return { key, label, tday, offset, status: 'upcoming', ...opts };
}

export function markStep(ctx: Ctx, txn: Transaction, key: string, status: StepStatus, note?: string): void {
  const s = txn.steps.find((x) => x.key === key);
  if (!s) return;
  s.status = status;
  s.at = ctx.at;
  if (note !== undefined) s.note = note;
  txn.updatedAt = ctx.at;
}

export function stepDate(txn: Transaction, offset: number | null): string | undefined {
  if (offset === null) return undefined;
  return addDays(txn.businessDate, offset);
}

export function addRef(txn: Transaction, label: string, value: string): void {
  if (!txn.externalRefs.some((r) => r.label === label && r.value === value)) txn.externalRefs.push({ label, value });
}

/* ------------------------------------------------------------------ ledger */

function balKey(code: string, sub?: string): string {
  return sub ? `${code}:${sub}` : code;
}

/** Signed running balance, debit − credit. */
export function rawBal(S: DemoState, code: string, sub?: string): Minor {
  return S.acct[balKey(code, sub)] ?? 0;
}

/** Balance in the account's normal direction (credit-normal for liabilities/income). */
export function normalBal(S: DemoState, code: string, sub?: string): Minor {
  const raw = rawBal(S, code, sub);
  return code.startsWith('1') || code.startsWith('5') ? raw : -raw;
}

export interface PostInput {
  txn?: Transaction;
  stepKey?: string;
  description: string;
  lines: JournalLine[];
  currency?: string;
  ref?: string;
  type?: Journal['type'];
  reversalOf?: string;
  adjustmentRef?: string;
  bankMovementId?: string;
  awaiting?: boolean;
  businessDate?: string;
}

/** Atomic double-entry posting. Journals are append-only and must balance by currency. */
export function post(ctx: Ctx, p: PostInput): Journal {
  const lines = p.lines.filter((l) => l.debit !== 0 || l.credit !== 0);
  const dr = lines.reduce((s, l) => s + l.debit, 0);
  const cr = lines.reduce((s, l) => s + l.credit, 0);
  if (lines.length < 2 || dr !== cr) {
    throw new EngineError(`Unbalanced journal "${p.description}": debit ${dr} ≠ credit ${cr}`);
  }
  for (const l of lines) {
    if (l.debit < 0 || l.credit < 0) throw new EngineError('Negative journal line');
  }
  const j: Journal = {
    id: ctx.id('JRN'),
    eventId: ctx.ev.id,
    txnId: p.txn?.id,
    type: p.type ?? 'standard',
    stepKey: p.stepKey,
    description: p.description,
    postedAt: ctx.at,
    businessDate: p.businessDate ?? p.txn?.businessDate ?? ctx.today,
    currency: p.currency ?? p.txn?.currency ?? ctx.S.config.currency,
    lines: lines.map((l) => ({ ...l })),
    ref: p.ref ?? p.txn?.id ?? ctx.ev.id,
    reversalOf: p.reversalOf,
    adjustmentRef: p.adjustmentRef,
    bankMovementId: p.bankMovementId,
    awaiting: p.awaiting,
  };
  ctx.S.journals.push(j);
  // Balances are kept per currency: the base currency uses the plain code,
  // other currencies use "code@CUR" so they never mix with base balances.
  const foreign = j.currency !== ctx.S.config.currency;
  for (const l of j.lines) {
    const delta = l.debit - l.credit;
    const code = foreign ? `${l.account}@${j.currency}` : l.account;
    ctx.S.acct[code] = (ctx.S.acct[code] ?? 0) + delta;
    if (l.sub) ctx.S.acct[balKey(code, l.sub)] = (ctx.S.acct[balKey(code, l.sub)] ?? 0) + delta;
  }
  return j;
}

export function dr(account: string, amount: Minor, sub?: string, memo?: string): JournalLine {
  return { account, sub, debit: amount, credit: 0, memo };
}
export function cr(account: string, amount: Minor, sub?: string, memo?: string): JournalLine {
  return { account, sub, debit: 0, credit: amount, memo };
}

/** Correction by reversal only — swaps debits and credits of the original journal. */
export function reverse(ctx: Ctx, j: Journal, description: string, stepKey?: string): Journal {
  return post(ctx, {
    txn: j.txnId ? ctx.S.transactions[j.txnId] : undefined,
    stepKey: stepKey ?? j.stepKey,
    description,
    lines: j.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    currency: j.currency,
    ref: j.ref,
    type: 'reversal',
    reversalOf: j.id,
  });
}

/* ----------------------------------------------------------------- wallets */

export function walletLedger(S: DemoState, walletId: string): Minor {
  return normalBal(S, '2100', walletId);
}

export function walletHolds(S: DemoState, walletId: string): Minor {
  return S.holds.filter((h) => h.walletId === walletId && h.status === 'active').reduce((s, h) => s + h.amount, 0);
}

export function walletAvailable(S: DemoState, walletId: string): Minor {
  return walletLedger(S, walletId) - walletHolds(S, walletId);
}

export function placeHold(ctx: Ctx, walletId: string, txn: Transaction, amount: Minor, kind: Hold['kind'], note?: string): Hold {
  const h: Hold = {
    id: ctx.id('HLD'),
    walletId,
    txnId: txn.id,
    amount,
    currency: txn.currency,
    kind,
    status: 'active',
    createdAt: ctx.at,
    note,
  };
  ctx.S.holds.push(h);
  return h;
}

export function closeHolds(ctx: Ctx, txnId: string, status: Hold['status'], note?: string): Minor {
  let total = 0;
  for (const h of ctx.S.holds) {
    if (h.txnId === txnId && h.status === 'active') {
      h.status = status;
      h.closedAt = ctx.at;
      if (note) h.note = note;
      total += h.amount;
    }
  }
  return total;
}

/* -------------------------------------------------------- bank movements */

export function bankSource(code: string): string {
  const def = BANK_ACCOUNT_BY_CODE[code];
  if (!def) return 'External';
  if (code === '1160') return `${domesticSettlementBank.short} data feed (to be confirmed) — simulated`;
  if (code === '1170') return 'International account statement (to be confirmed) — simulated';
  return `${partnerBank.short} account transactions — simulated`;
}

export interface MovementInput {
  txn?: Transaction;
  stepKey?: string;
  from: string;
  to: string;
  amount: Minor;
  timing: string;
  description: string;
  clientQuote?: string;
  /** Mirror journal posted only when the bank movement is confirmed. */
  lines: JournalLine[];
  awaiting?: boolean;
  businessDate?: string;
}

/** A transfer request is never proof that money moved: create a pending record only. */
export function requestMovement(ctx: Ctx, m: MovementInput): BankMovement {
  const id = ctx.id('MOV');
  const pend: PendingPosting = {
    id: ctx.id('PND'),
    txnId: m.txn?.id,
    stepKey: m.stepKey,
    description: `${m.description} (awaiting bank confirmation)`,
    currency: m.txn?.currency ?? ctx.S.config.currency,
    lines: m.lines.map((l) => ({ ...l })),
    createdAt: ctx.at,
    status: 'awaiting_confirmation',
    bankMovementId: id,
    awaiting: m.awaiting,
  };
  ctx.S.pending.push(pend);
  const mv: BankMovement = {
    id,
    txnId: m.txn?.id,
    stepKey: m.stepKey,
    from: m.from,
    to: m.to,
    amount: m.amount,
    currency: m.txn?.currency ?? ctx.S.config.currency,
    timing: m.timing,
    businessDate: m.businessDate ?? m.txn?.businessDate ?? ctx.today,
    description: m.description,
    clientQuote: m.clientQuote,
    status: 'requested',
    requestedAt: ctx.at,
    bankRecordIds: [],
    pendingId: pend.id,
    lines: m.lines.map((l) => ({ ...l })),
    awaiting: m.awaiting,
    history: [{ at: ctx.at, note: 'Movement requested — awaiting bank account-transaction record' }],
  };
  ctx.S.movements[id] = mv;
  return mv;
}

function addBankRecord(ctx: Ctx, account: string, amount: Minor, mv: BankMovement | undefined, reference: string, description: string, flags: string[] = []): string {
  const id = ctx.id('BNK');
  ctx.S.bankRecords.push({
    id,
    account,
    at: ctx.at,
    businessDate: mv?.businessDate ?? ctx.today,
    amount,
    currency: mv?.currency ?? ctx.S.config.currency,
    reference,
    description,
    source: bankSource(account),
    movementId: mv?.id,
    flags,
  });
  const cur = mv?.currency ?? ctx.S.config.currency;
  const key = cur === ctx.S.config.currency ? account : `${account}@${cur}`;
  ctx.S.bankBal[key] = (ctx.S.bankBal[key] ?? 0) + amount;
  return id;
}

/** Bank confirmation received: create bank-reported records and post the mirror journal. */
export function confirmMovement(ctx: Ctx, movementId: string, opts: { late?: boolean; note?: string } = {}): BankMovement {
  const mv = ctx.S.movements[movementId];
  if (!mv) throw new EngineError(`Movement ${movementId} not found`);
  if (mv.status === 'confirmed') return mv;
  const ref = mv.txnId ?? mv.id;
  const fromIsBank = !!BANK_ACCOUNT_BY_CODE[mv.from];
  const toIsBank = !!BANK_ACCOUNT_BY_CODE[mv.to];
  if (fromIsBank) mv.bankRecordIds.push(addBankRecord(ctx, mv.from, -mv.amount, mv, ref, mv.description));
  if (toIsBank) mv.bankRecordIds.push(addBankRecord(ctx, mv.to, mv.amount, mv, ref, mv.description));
  const txn = mv.txnId ? ctx.S.transactions[mv.txnId] : undefined;
  if (mv.lines.length) {
    const j = post(ctx, {
      txn,
      stepKey: mv.stepKey,
      description: mv.description,
      lines: mv.lines,
      currency: mv.currency,
      ref,
      bankMovementId: mv.id,
      awaiting: mv.awaiting,
      businessDate: mv.businessDate,
    });
    mv.journalId = j.id;
  }
  mv.status = 'confirmed';
  mv.confirmedAt = ctx.at;
  mv.late = !!opts.late;
  mv.history.push({ at: ctx.at, note: opts.note ?? (opts.late ? 'Bank record received late — movement confirmed (timing difference)' : 'Bank account-transaction record received — movement confirmed') });
  const p = ctx.S.pending.find((x) => x.id === mv.pendingId);
  if (p) {
    p.status = 'posted';
    p.journalId = mv.journalId;
  }
  return mv;
}

export function failMovement(ctx: Ctx, movementId: string, reason: string): BankMovement {
  const mv = ctx.S.movements[movementId];
  if (!mv) throw new EngineError(`Movement ${movementId} not found`);
  mv.status = 'failed';
  mv.failedReason = reason;
  mv.history.push({ at: ctx.at, note: `Movement not confirmed: ${reason}` });
  return mv;
}

/** Simulated happy path: request + bank confirmation in one step. */
export function moveNow(ctx: Ctx, m: MovementInput, opts: { late?: boolean } = {}): BankMovement {
  const mv = requestMovement(ctx, m);
  return confirmMovement(ctx, mv.id, opts);
}

/** Bank-side record with no platform movement (e.g. bank charges) — creates a mirror mismatch. */
export function injectBankRecord(ctx: Ctx, account: string, amount: Minor, reference: string, description: string): string {
  return addBankRecord(ctx, account, amount, undefined, reference, description, ['no_ledger_entry']);
}

/** Records the bank side of an adjustment journal that already contains the mirror lines. */
export function confirmedMovementForJournal(
  ctx: Ctx,
  j: Journal,
  from: string,
  to: string,
  amount: Minor,
  description: string,
  txn?: Transaction,
): BankMovement {
  const id = ctx.id('MOV');
  const mv: BankMovement = {
    id,
    txnId: txn?.id,
    stepKey: j.stepKey,
    from,
    to,
    amount,
    currency: j.currency,
    timing: 'On approval',
    businessDate: ctx.today,
    description,
    status: 'requested',
    requestedAt: ctx.at,
    bankRecordIds: [],
    lines: [],
    history: [{ at: ctx.at, note: 'Simulated movement following an approved maker-checker proposal' }],
  };
  ctx.S.movements[id] = mv;
  if (BANK_ACCOUNT_BY_CODE[from]) mv.bankRecordIds.push(addBankRecord(ctx, from, -amount, mv, j.ref, description));
  if (BANK_ACCOUNT_BY_CODE[to]) mv.bankRecordIds.push(addBankRecord(ctx, to, amount, mv, j.ref, description));
  mv.status = 'confirmed';
  mv.confirmedAt = ctx.at;
  mv.journalId = j.id;
  j.bankMovementId = id;
  return mv;
}

export function movementsFor(S: DemoState, txnId: string): BankMovement[] {
  return Object.values(S.movements).filter((m) => m.txnId === txnId);
}

export function movementFor(S: DemoState, txnId: string, stepKey: string): BankMovement | undefined {
  const list = Object.values(S.movements).filter((m) => m.txnId === txnId && m.stepKey === stepKey);
  return list[list.length - 1];
}

/* -------------------------------------------------------------- exceptions */

export function raiseException(
  ctx: Ctx,
  type: string,
  p: {
    txn?: Transaction;
    amount: Minor;
    currency?: string;
    reference: string;
    account?: string;
    evidence?: string[];
    data?: Record<string, string | number | undefined>;
    status?: ExceptionItem['status'];
    resolution?: string;
    titleSuffix?: string;
  },
): ExceptionItem {
  const def = EXCEPTION_DEFS[type];
  if (!def) throw new EngineError(`Unknown exception type ${type}`);
  const exc: ExceptionItem = {
    id: ctx.id('EXC'),
    type,
    title: p.titleSuffix ? `${def.title} — ${p.titleSuffix}` : def.title,
    useCase: def.useCase,
    severity: def.severity,
    amount: p.amount,
    currency: p.currency ?? p.txn?.currency ?? ctx.S.config.currency,
    reference: p.reference,
    createdAt: ctx.at,
    businessDate: p.txn?.businessDate ?? ctx.today,
    txnId: p.txn?.id,
    account: p.account,
    likelyCause: def.likelyCause,
    recommendedAction: def.recommendedAction,
    owner: undefined,
    status: p.status ?? 'open',
    evidence: p.evidence ?? [],
    history: [{ at: ctx.at, actor: ctx.actor, action: 'Raised', note: 'Exception raised by the platform (simulated)' }],
    moneyImpact: def.moneyImpact,
    toolKey: def.toolKey,
    awaiting: !!def.awaiting,
    proposalIds: [],
    resolution: p.resolution,
    data: p.data ?? {},
  };
  if (exc.status === 'resolved') {
    exc.history.push({ at: ctx.at, actor: 'System', action: 'Resolved', note: p.resolution ?? 'Auto-resolved' });
  }
  ctx.S.exceptions[exc.id] = exc;
  if (p.txn) {
    p.txn.exceptionIds.push(exc.id);
    if (exc.status !== 'resolved') p.txn.reconStatus = 'exception';
  }
  audit(ctx, 'Exception raised', 'Exception', exc.id, `${exc.title} (${exc.severity})`);
  return exc;
}

export function openExceptions(S: DemoState, txnId: string, type?: string): ExceptionItem[] {
  return Object.values(S.exceptions).filter(
    (e) => e.txnId === txnId && e.status !== 'resolved' && (type ? e.type === type : true),
  );
}

export function resolveException(ctx: Ctx, exc: ExceptionItem, resolution: string): void {
  if (exc.status === 'resolved') return;
  exc.status = 'resolved';
  exc.resolution = resolution;
  exc.history.push({ at: ctx.at, actor: ctx.actor, action: 'Resolved', note: resolution });
  audit(ctx, 'Exception resolved', 'Exception', exc.id, resolution);
  if (exc.txnId) {
    const txn = ctx.S.transactions[exc.txnId];
    if (txn && !openExceptions(ctx.S, txn.id).length && txn.reconStatus === 'exception') txn.reconStatus = 'matched';
  }
}

export function resolveTxnExceptions(ctx: Ctx, txn: Transaction, type: string, resolution: string): void {
  for (const e of openExceptions(ctx.S, txn.id, type)) resolveException(ctx, e, resolution);
}

export function processedOnce(ctx: Ctx, messageKey: string, value: string): boolean {
  if (ctx.S.processedMessages[messageKey]) return false;
  ctx.S.processedMessages[messageKey] = value;
  return true;
}

export function walletOf(S: DemoState, walletId: string) {
  const w = S.wallets[walletId];
  if (!w) throw new EngineError(`Wallet ${walletId} not found`);
  return w;
}

export function nameOfAccount(code: string): string {
  return accountName(code);
}
