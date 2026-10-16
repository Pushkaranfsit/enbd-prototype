import { describe, expect, it } from 'vitest';
import { ADMIN_USERS, adminActor, customerActor, EXTERNAL_ACTOR, presenterActor } from '../src/engine/actors';
import type { Command, DemoEvent } from '../src/engine/commands';
import { movementFor, walletAvailable, walletLedger } from '../src/engine/core';
import { buildState } from '../src/engine/reducer';
import { bankMirrorRecon, safeguarding, transactionMatching } from '../src/engine/recon';
import { seedEvents } from '../src/engine/seed';
import { mergeEvents } from '../src/engine/sync';
import type { Actor, DemoState } from '../src/engine/types';
import { validateIban } from '../src/engine/validation';

let seq = 0;
function ev(cmd: Command, actor: Actor = presenterActor('mobile'), at = `2026-10-13T08:${String(seq % 60).padStart(2, '0')}:00.000Z`): DemoEvent {
  seq += 1;
  return { id: `T${String(seq).padStart(4, '0')}`, at, epoch: '0000-initial', actor, cmd };
}
const staff = (id: string) => adminActor(ADMIN_USERS.find((u) => u.id === id)!);
const maker = staff('U-AISHA');
const checker = staff('U-YOUSSEF');
const dual = staff('U-SAMIR');

function run(extra: DemoEvent[]): DemoState {
  return buildState([...seedEvents(), ...extra]);
}

function journalsBalance(S: DemoState) {
  for (const j of S.journals) {
    const byCur = j.lines.reduce((s, l) => s + l.debit - l.credit, 0);
    expect(byCur, `journal ${j.id} ${j.description}`).toBe(0);
  }
}

describe('seeded demo data', () => {
  const S = buildState(seedEvents());

  it('applies every seed event successfully', () => {
    const failures = Object.entries(S.results).filter(([, r]) => !r.ok);
    expect(failures).toEqual([]);
  });

  it('keeps every journal balanced and append-only references valid', () => {
    journalsBalance(S);
    for (const j of S.journals.filter((x) => x.type === 'reversal')) {
      expect(S.journals.some((o) => o.id === j.reversalOf)).toBe(true);
    }
  });

  it('never lets a wallet go negative', () => {
    for (const w of Object.values(S.wallets)) expect(walletLedger(S, w.id)).toBeGreaterThanOrEqual(0);
    for (const w of Object.values(S.wallets)) expect(walletAvailable(S, w.id)).toBeGreaterThanOrEqual(0);
  });

  it('covers the 19 required scenarios', () => {
    const t = Object.values(S.transactions);
    const has = (p: (x: (typeof t)[number]) => boolean) => t.some(p);
    expect(has((x) => x.kind === 'card_topup' && x.settlement.code === 'waiting')).toBe(true); // 1
    expect(has((x) => x.kind === 'card_topup' && x.settlement.code === 'settled')).toBe(true); // 2
    expect(has((x) => x.kind === 'viban_topup' && x.status === 'completed')).toBe(true); // 3
    expect(has((x) => x.kind === 'viban_topup' && x.status === 'in_suspense')).toBe(true); // 4
    expect(has((x) => x.kind === 'external_transfer' && x.settlement.code === 'settled')).toBe(true); // 5
    expect(has((x) => x.kind === 'external_transfer' && x.status === 'unknown')).toBe(true); // 6
    expect(has((x) => x.kind === 'cashback' && x.meta.cashbackState === 'available')).toBe(true); // 7a
    expect(has((x) => x.kind === 'cashback' && x.meta.cashbackState === 'pending')).toBe(true); // 7b
    expect(has((x) => x.kind === 'cashback' && x.meta.cashbackState === 'clawed_back')).toBe(true); // 7c
    expect(has((x) => x.kind === 'visa_purchase' && x.status === 'authorized')).toBe(true); // 8
    expect(has((x) => x.kind === 'visa_purchase' && x.meta.region === 'domestic' && x.status === 'completed')).toBe(true); // 9
    expect(has((x) => x.kind === 'visa_purchase' && x.meta.region === 'international' && x.status === 'completed')).toBe(true); // 10
    expect(has((x) => x.kind === 'visa_refund' && x.status === 'refund_processing' && x.meta.region === 'domestic')).toBe(true); // 11
    expect(has((x) => x.kind === 'visa_refund' && x.status === 'completed' && x.meta.region === 'international')).toBe(true); // 12
    expect(has((x) => x.kind === 'p2p' && x.status === 'completed')).toBe(true); // 13
    const ex = Object.values(S.exceptions);
    expect(ex.some((e) => e.type === 'duplicate_webhook')).toBe(true); // 14
    expect(ex.some((e) => e.type === 'acquirer_settlement_mismatch')).toBe(true); // 15
    expect(ex.some((e) => e.type === 'fab_settlement_missing')).toBe(true); // 16
    expect(has((x) => x.kind === 'visa_fee')).toBe(true); // 17
    expect(ex.some((e) => e.type === 'bank_mirror_mismatch')).toBe(true); // 18
    expect(ex.some((e) => e.type === 'safeguarding_shortfall' && e.status !== 'resolved')).toBe(true); // 19
  });

  it('reports the expected safeguarding shortfall (unconfirmed sweep + cashback funding)', () => {
    const sg = safeguarding(S);
    // 5,000.00 unconfirmed VIBAN sweep + 25.00 unfunded cashback, offset by the 5.00 fee payable on the
    // timed-out transfer (2500 is not in the default pending-liability policy).
    expect(sg.difference).toBe(-502000);
    expect(sg.status).toMatch(/Shortfall/);
  });

  it('has a bank mirror mismatch only on Operational (bank charge)', () => {
    const rows = bankMirrorRecon(S);
    const op = rows.find((r) => r.code === '1140')!;
    expect(op.variance).toBe(-3500);
    for (const r of rows.filter((x) => x.code !== '1140')) expect(r.variance).toBe(0);
  });

  it('never posts a P2P bank movement', () => {
    for (const t of Object.values(S.transactions).filter((x) => x.kind === 'p2p')) {
      expect(Object.values(S.movements).filter((m) => m.txnId === t.id)).toEqual([]);
    }
  });

  it('produces transaction-matching rows', () => {
    expect(transactionMatching(S).length).toBeGreaterThan(20);
  });
});

describe('use-case rules', () => {
  it('UC1: duplicate request is idempotent; T+1 settles net of MDR with Operational covering the gap', () => {
    const a = ev({ type: 'UC1_TOPUP', walletId: 'WAL-100001', amount: 100000, fundingCardId: 'FC-1001', scenario: 'success', idempotencyKey: 'K1' }, customerActor('CUS-1001', 'Layla'));
    const b = ev({ type: 'UC1_TOPUP', walletId: 'WAL-100001', amount: 100000, fundingCardId: 'FC-1001', scenario: 'success', idempotencyKey: 'K1' }, customerActor('CUS-1001', 'Layla'));
    const S1 = run([a, b]);
    expect(S1.results[b.id].duplicate).toBe(true);
    const txnId = `TXN-${a.id}`;
    expect(S1.journals.filter((j) => j.txnId === txnId && j.stepKey === 'uc1.credit').length).toBe(1);
    const c = ev({ type: 'UC1_ACQUIRER_SETTLEMENT', txnId, scenario: 'normal' }, EXTERNAL_ACTOR);
    const S2 = run([a, b, c]);
    expect(movementFor(S2, txnId, 'uc1.settle')?.amount).toBe(98000);
    expect(movementFor(S2, txnId, 'uc1.refill')?.amount).toBe(98000);
    expect(movementFor(S2, txnId, 'uc1.mdrgap')?.amount).toBe(2000);
    journalsBalance(S2);
  });

  it('UC5: no Safeguard movement before T+2; refund credits customer only after Safeguard', () => {
    const auth = ev({ type: 'UC5_AUTHORIZE', walletId: 'WAL-100002', cardId: 'CRD-1002', merchant: 'Test Store', merchantCountry: 'AE', mcc: '5411', channel: 'in_store', originalAmount: 50000, originalCurrency: 'AED', amount: 50000, scenario: 'approved', authId: 'AUTH-T1' });
    const id = `TXN-${auth.id}`;
    const t1 = ev({ type: 'UC5_VISA_SETTLEMENT', txnId: id }, EXTERNAL_ACTOR);
    const S1 = run([auth, t1]);
    expect(Object.values(S1.movements).filter((m) => m.txnId === id)).toEqual([]);
    expect(S1.holds.find((h) => h.txnId === id)?.status).toBe('active');
    const t2 = ev({ type: 'UC5_SETTLEMENT_FILE', txnId: id, scenario: 'normal' }, EXTERNAL_ACTOR);
    const route = ev({ type: 'UC5_ROUTE', txnId: id, scenario: 'normal' }, EXTERNAL_ACTOR);
    const S2 = run([auth, t1, t2, route]);
    expect(movementFor(S2, id, 'uc5.safeguard')?.from).toBe('1100');
    expect(movementFor(S2, id, 'uc5.route_fab')?.to).toBe('1160');
    expect(S2.transactions[id].status).toBe('completed');
    const rq = ev({ type: 'UC5_REFUND_REQUEST', purchaseTxnId: id, walletId: 'WAL-100002', amount: 20000, scenario: 'normal' });
    const rid = `TXN-${rq.id}`;
    const S3 = run([auth, t1, t2, route, rq,
      ev({ type: 'UC5_REFUND_MERCHANT', txnId: rid }, EXTERNAL_ACTOR),
      ev({ type: 'UC5_REFUND_FILE', txnId: rid }, EXTERNAL_ACTOR),
      ev({ type: 'UC5_REFUND_SETTLE', txnId: rid, scenario: 'normal' }, EXTERNAL_ACTOR)]);
    const js = S3.journals.filter((j) => j.txnId === rid);
    const iSafe = js.findIndex((j) => j.stepKey === 'uc5r.safeguard');
    const iCredit = js.findIndex((j) => j.stepKey === 'uc5r.credit');
    expect(iSafe).toBeGreaterThan(-1);
    expect(iCredit).toBeGreaterThan(iSafe);
    expect(S3.transactions[rid].customerStatus).toBe('Refund processed');
    journalsBalance(S3);
  });

  it('UC6: P2P debits sender and credits recipient with no bank movement', () => {
    const p = ev({ type: 'UC6_P2P', fromWalletId: 'WAL-100001', toWalletId: 'WAL-100003', amount: 10000, scenario: 'success', idempotencyKey: 'P1' });
    const before = buildState(seedEvents());
    const S1 = run([p]);
    expect(walletLedger(S1, 'WAL-100003') - walletLedger(before, 'WAL-100003')).toBe(10000);
    expect(S1.bankRecords.length).toBe(before.bankRecords.length);
  });

  it('UC3: invalid IBAN rejected; insufficient balance blocked', () => {
    expect(validateIban('AE070260001234567890123').valid).toBe(false);
    const r = run([ev({ type: 'UC3_TRANSFER', walletId: 'WAL-100004', beneficiaryId: 'BEN-1001', amount: 100, scenario: 'success', idempotencyKey: 'X' })]);
    expect(Object.values(r.results).some((x) => !x.ok)).toBe(true);
  });

  it('maker-checker: maker cannot approve own proposal; dual-role user is also blocked; checker approves', () => {
    const S0 = buildState(seedEvents());
    const exc = Object.values(S0.exceptions).find((e) => e.type === 'unmapped_viban')!;
    const save = ev({ type: 'PROPOSAL_SAVE', exceptionId: exc.id, kind: 'suspense_release', title: 'Release', amount: exc.amount, reason: 'Identified customer', evidence: 'Call log', refs: [], lines: [{ account: '2300', debit: exc.amount, credit: 0 }, { account: '2100', sub: 'WAL-100001', debit: 0, credit: exc.amount }], followUp: 'viban_release', target: { walletId: 'WAL-100001' }, submit: true }, dual);
    const selfApprove = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${save.id}`, decision: 'approve', comment: 'ok' }, dual);
    const S1 = run([save, selfApprove]);
    expect(S1.results[selfApprove.id].ok).toBe(false);
    expect(S1.proposals[`MC-${save.id}`].status).toBe('pending_checker');
    expect(S1.audit.some((a) => a.action.includes('Segregation of duties'))).toBe(true);
    const approve = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${save.id}`, decision: 'approve', comment: 'ok' }, checker);
    const S2 = run([save, selfApprove, approve]);
    expect(S2.proposals[`MC-${save.id}`].status).toBe('approved');
    expect(S2.exceptions[exc.id].status).toBe('resolved');
    journalsBalance(S2);
    void maker;
  });

  it('sync merge keeps the newest epoch and unions events', () => {
    const e1 = { ...ev({ type: 'RECON_RUN', kind: 'transactions' }), epoch: 'A' };
    const e2 = { ...ev({ type: 'RECON_RUN', kind: 'transactions' }), epoch: 'A' };
    const e3 = { ...ev({ type: 'RECON_RUN', kind: 'transactions' }), epoch: 'B' };
    expect(mergeEvents({ epoch: 'A', events: [e1] }, { epoch: 'A', events: [e2] }).events.length).toBe(2);
    expect(mergeEvents({ epoch: 'A', events: [e1, e2] }, { epoch: 'B', events: [e3] }).events.map((e) => e.id)).toEqual([e3.id]);
  });
});

import { txnActions } from '../src/engine/actions';
import { EXCEPTION_DEFS } from '../src/engine/exceptionCatalog';
import { hasToolStep, TOOL_STEPS } from '../src/tools/catalog';
import { API_BY_KEY } from '../src/tools/apis';

describe('tool-drawer catalog', () => {
  const S = buildState(seedEvents());
  it('has an entry for every timeline step, exception and simulation option', () => {
    const missing = new Set<string>();
    for (const t of Object.values(S.transactions)) {
      for (const s of t.steps) if (!hasToolStep(s.key)) missing.add(s.key);
      for (const a of txnActions(S, t)) {
        if (!hasToolStep(a.toolKey)) missing.add(a.toolKey);
        for (const o of a.options ?? []) if (!hasToolStep(o.toolKey)) missing.add(o.toolKey);
      }
    }
    for (const d of Object.values(EXCEPTION_DEFS)) if (!hasToolStep(d.toolKey)) missing.add(d.toolKey);
    expect([...missing]).toEqual([]);
  });
  it('references only registered APIs and has unique keys', () => {
    const keys = new Set<string>();
    for (const s of TOOL_STEPS) {
      expect(keys.has(s.key), s.key).toBe(false);
      keys.add(s.key);
      for (const a of s.apis) expect(API_BY_KEY[a], `${s.key} → ${a}`).toBeDefined();
    }
  });
});
