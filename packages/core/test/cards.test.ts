import { describe, expect, it } from 'vitest';
import { ADMIN_USERS, adminActor, customerActor, EXTERNAL_ACTOR } from '../src/engine/actors';
import type { Command, DemoEvent } from '../src/engine/commands';
import { walletAvailable, walletLedger } from '../src/engine/core';
import { buildState } from '../src/engine/reducer';
import { bankMirrorRecon, safeguarding } from '../src/engine/recon';
import { seedEvents } from '../src/engine/seed';
import { cardForWallet } from '../src/engine/selectors';
import type { Actor, DemoState } from '../src/engine/types';
import { API_BY_KEY, VENDOR_SERVICES } from '../src/tools/apis';
import { TOOL_STEPS } from '../src/tools/catalog';

let seq = 0;
function ev(cmd: Command, actor: Actor, at = `2026-10-13T09:${String(seq % 60).padStart(2, '0')}:00.000Z`): DemoEvent {
  seq += 1;
  return { id: `C${String(seq).padStart(4, '0')}`, at, epoch: '0000-initial', actor, cmd };
}
const layla = customerActor('CUS-1001', 'Layla Al Mansouri');
const sara = customerActor('CUS-1003', 'Sara Thomas');
const staff = (id: string) => adminActor(ADMIN_USERS.find((u) => u.id === id)!);
const run = (extra: DemoEvent[]): DemoState => buildState([...seedEvents(), ...extra]);
const auth = (over: Partial<Extract<Command, { type: 'UC5_AUTHORIZE' }>> = {}): Command => ({
  type: 'UC5_AUTHORIZE',
  walletId: 'WAL-100003',
  cardId: 'CRD-1003',
  merchant: 'Test Merchant',
  merchantCountry: 'AE',
  mcc: '5411',
  channel: 'in_store',
  originalAmount: 10000,
  originalCurrency: 'AED',
  amount: 10000,
  scenario: 'approved',
  authId: `AUTH-T${seq}`,
  ...over,
});
const sgDiff = (S: DemoState) => safeguarding(S).difference;

describe('card servicing (UAE bank wallet card reference)', () => {
  const base = buildState(seedEvents());

  it('seeds an ATM withdrawal with its fee, a physical card, a phone-wallet token and two disputes', () => {
    const t = Object.values(base.transactions);
    expect(t.some((x) => x.kind === 'visa_purchase' && x.meta.atmLocation === 'uae')).toBe(true);
    expect(t.some((x) => x.kind === 'card_fee' && x.amount === 200)).toBe(true);
    expect(base.cards['CRD-1001'].tokens.map((k) => k.wallet)).toEqual(['apple_pay']);
    expect(base.cards['CRD-1002'].physical?.status).toBe('dispatched');
    expect(Object.values(base.disputes).map((d) => d.status).sort()).toEqual(['pending_checker', 'submitted']);
  });

  it('a frozen card declines; unfreezing restores approvals', () => {
    const S = run([ev({ type: 'CARD_UPDATE', cardId: 'CRD-1003', status: 'frozen' }, sara), ev(auth({ authId: 'AUTH-FRZ1' }), EXTERNAL_ACTOR), ev({ type: 'CARD_UPDATE', cardId: 'CRD-1003', status: 'active' }, sara), ev(auth({ authId: 'AUTH-FRZ2' }), EXTERNAL_ACTOR)]);
    const tx = Object.values(S.transactions).filter((x) => ['AUTH-FRZ1', 'AUTH-FRZ2'].includes(String(x.meta.authId)));
    expect(tx.map((x) => x.status)).toEqual(['declined', 'authorized']);
  });

  it('enforces the per-transaction card limit', () => {
    const S = run([ev({ type: 'UC2_INCOMING_CREDIT', viban: base.wallets['WAL-100003'].viban, amount: 2000000, currency: 'AED', senderName: 'Top up', senderIban: 'AE070331234567890123456', notificationId: 'NTF-LIM', scenario: 'normal' }, EXTERNAL_ACTOR), ev(auth({ amount: 1100000, originalAmount: 1100000, authId: 'AUTH-LIM' }), EXTERNAL_ACTOR)]);
    const t = Object.values(S.transactions).find((x) => x.meta.authId === 'AUTH-LIM')!;
    expect(t.status).toBe('declined');
    expect(t.history.at(-1)?.note).toMatch(/per-transaction limit/);
  });

  it('ATM needs an activated physical card; the fee leaves Safeguard without breaking safeguarding', () => {
    const noPhysical = run([ev(auth({ channel: 'atm', mcc: '6011', atmLocation: 'intl', authId: 'AUTH-ATM-X' }), EXTERNAL_ACTOR)]);
    expect(Object.values(noPhysical.transactions).find((x) => x.meta.authId === 'AUTH-ATM-X')!.status).toBe('declined');

    const before = sgDiff(base);
    const S = run([ev(auth({ walletId: 'WAL-100001', cardId: 'CRD-1001', channel: 'atm', mcc: '6011', merchantCountry: 'GB', originalCurrency: 'GBP', atmLocation: 'intl', authId: 'AUTH-ATM-I' }), EXTERNAL_ACTOR)]);
    const fee = Object.values(S.transactions).find((x) => x.kind === 'card_fee' && x.meta.purchaseTxnId);
    expect(fee).toBeTruthy();
    expect(sgDiff(S)).toBe(before);
    for (const r of bankMirrorRecon(S).filter((x) => x.code !== '1140')) expect(r.variance).toBe(0);
  });

  it('physical card: fee charged once, then dispatched → delivered → activated', () => {
    const w0 = walletLedger(base, 'WAL-100003');
    const S = run([
      ev({ type: 'CARD_PHYSICAL_ORDER', cardId: 'CRD-1003', deliverTo: 'Home' }, sara),
      ev({ type: 'CARD_PHYSICAL_ORDER', cardId: 'CRD-1003', deliverTo: 'Home' }, sara),
      ev({ type: 'CARD_PHYSICAL_STATUS', cardId: 'CRD-1003', status: 'dispatched' }, EXTERNAL_ACTOR),
      ev({ type: 'CARD_PHYSICAL_STATUS', cardId: 'CRD-1003', status: 'delivered' }, EXTERNAL_ACTOR),
      ev({ type: 'CARD_PHYSICAL_ACTIVATE', cardId: 'CRD-1003' }, sara),
    ]);
    expect(walletLedger(S, 'WAL-100003')).toBe(w0 - base.config.physicalCardFee);
    expect(S.cards['CRD-1003'].physical?.status).toBe('activated');
  });

  it('block and replace: old card blocked for good, tokens removed, new card issued', () => {
    const S = run([ev({ type: 'CARD_BLOCK', cardId: 'CRD-1001', reason: 'lost', replace: true }, layla)]);
    const old = S.cards['CRD-1001'];
    expect(old.status).toBe('blocked');
    expect(old.tokens).toEqual([]);
    const nc = cardForWallet(S, 'WAL-100001')!;
    expect(nc.id).not.toBe('CRD-1001');
    expect(nc.last4).not.toBe(old.last4);
    expect(nc.physical?.status).toBe('ordered'); // old card was physical → physical replacement
    const S2 = buildState([...seedEvents(), ev({ type: 'CARD_BLOCK', cardId: 'CRD-1001', reason: 'lost', replace: false }, layla), ev({ type: 'CARD_UPDATE', cardId: 'CRD-1001', status: 'active' }, layla)]);
    expect(S2.cards['CRD-1001'].status).toBe('blocked');
  });

  it('dispute: four-eyes rule, chargeback raised, then won → credit via the refund path', () => {
    const d = Object.values(base.disputes).find((x) => x.status === 'pending_checker')!;
    const S1 = run([ev({ type: 'DISPUTE_DECIDE', disputeId: d.id, approve: true, comment: 'self' }, staff('U-AISHA'))]);
    expect(S1.disputes[d.id].status).toBe('pending_checker');
    const S2 = run([
      ev({ type: 'DISPUTE_DECIDE', disputeId: d.id, approve: true, comment: 'Agreed' }, staff('U-YOUSSEF')),
      ev({ type: 'DISPUTE_OUTCOME', disputeId: d.id, outcome: 'won' }, EXTERNAL_ACTOR),
    ]);
    expect(S2.disputes[d.id].status).toBe('won');
    const refund = S2.transactions[S2.disputes[d.id].refundTxnId!];
    expect(refund.kind).toBe('visa_refund');
    expect(refund.meta.chargeback).toBe(true);
  });

  it('a customer cannot dispute the same payment twice; staff without the role cannot decide', () => {
    const d = Object.values(base.disputes).find((x) => x.status === 'submitted')!;
    const S = run([
      ev({ type: 'DISPUTE_RAISE', txnId: d.txnId, reason: 'other' }, layla),
      ev({ type: 'DISPUTE_PROPOSE', disputeId: d.id, decision: 'decline', note: 'x' }, staff('U-ARJUN')),
    ]);
    const results = Object.entries(S.results).filter(([id]) => id.startsWith('C'));
    expect(results.slice(-2).map(([, r]) => r.ok)).toEqual([false, false]);
    expect(walletAvailable(S, 'WAL-100001')).toBe(walletAvailable(base, 'WAL-100001'));
  });

  it('every card step maps to a registered API in one of the four vendor services or the bank / internal groups', () => {
    expect(VENDOR_SERVICES.sort()).toEqual(['AML screening', 'Card gateway / acquirer', 'UAE Pass', 'Visa issuer processor']);
    for (const s of TOOL_STEPS.filter((x) => x.key.startsWith('card.'))) {
      for (const k of s.apis) expect(API_BY_KEY[k], `${s.key} → ${k}`).toBeTruthy();
    }
  });
});
