import { describe, expect, it } from 'vitest';
import { txnActions } from '../src/engine/actions';
import { ADMIN_USERS, adminActor, presenterActor } from '../src/engine/actors';
import type { Command, DemoEvent } from '../src/engine/commands';
import { EXCEPTION_DEFS } from '../src/engine/exceptionCatalog';
import { recommendedProposals } from '../src/engine/proposals';
import { buildState } from '../src/engine/reducer';
import { seedEvents } from '../src/engine/seed';
import type { DemoState } from '../src/engine/types';

let n = 0;
const at = () => new Date(Date.UTC(2026, 9, 13, 9, 0, 0) + n * 1000).toISOString();
const mk = (cmd: Command, actor = presenterActor('admin')): DemoEvent => {
  n += 1;
  return { id: `X${String(n).padStart(5, '0')}`, at: at(), epoch: '0000-initial', actor, cmd };
};
const maker = adminActor(ADMIN_USERS.find((u) => u.id === 'U-AISHA')!);
const checker = adminActor(ADMIN_USERS.find((u) => u.id === 'U-YOUSSEF')!);

function assertHealthy(S: DemoState, label: string) {
  for (const j of S.journals) expect(j.lines.reduce((s, l) => s + l.debit - l.credit, 0), `${label}: ${j.id}`).toBe(0);
  for (const [id, r] of Object.entries(S.results)) expect(r.message ?? '', `${label}: event ${id}`).not.toMatch(/Unexpected engine error|Unbalanced|Negative journal|not found/);
}

/** Runs every simulation action/outcome on every transaction (depth 2 for new scenarios). */
describe('simulation coverage', () => {
  it('every action and outcome on every seeded transaction is safe', () => {
    const base = seedEvents();
    const S0 = buildState(base);
    let runs = 0;
    for (const t of Object.values(S0.transactions)) {
      for (const a of txnActions(S0, t)) {
        for (const o of a.options?.map((x) => x.value) ?? ['']) {
          const ev = mk(a.build(o));
          const S1 = buildState([...base, ev]);
          assertHealthy(S1, `${t.id} ${a.id} ${o}`);
          runs += 1;
          // depth 2 on the same transaction
          const t1 = S1.transactions[t.id];
          for (const a2 of txnActions(S1, t1).slice(0, 4)) {
            const ev2 = mk(a2.build(a2.options?.[0]?.value ?? ''));
            assertHealthy(buildState([...base, ev, ev2]), `${t.id} ${a.id} ${o} → ${a2.id}`);
            runs += 1;
          }
        }
      }
    }
    expect(runs).toBeGreaterThan(80);
  }, 60_000);

  it('every use-case scenario runs cleanly, then its follow-up actions', () => {
    const base = seedEvents();
    const cmds: Command[] = [];
    for (const s of ['success', 'declined', '3ds_failed', '3ds_cancelled', 'capture_pending', 'capture_failed', 'timeout', 'credit_missing'] as const)
      cmds.push({ type: 'UC1_TOPUP', walletId: 'WAL-100001', amount: 50000, fundingCardId: 'FC-1001', scenario: s, idempotencyKey: `K-${s}` });
    for (const s of ['normal', 'credit_missing', 'late', 'sweep_unconfirmed', 'amount_mismatch'] as const)
      cmds.push({ type: 'UC2_INCOMING_CREDIT', viban: buildState(base).wallets['WAL-100003'].viban, amount: 40000, currency: 'AED', reference: `R-${s}`, senderName: 'S', senderIban: 'AE000', notificationId: `N-${s}`, scenario: s });
    cmds.push({ type: 'UC2_INCOMING_CREDIT', viban: buildState(base).wallets['WAL-100003'].viban, amount: 40000, currency: 'USD', reference: 'usd', senderName: 'S', senderIban: 'AE000', notificationId: 'N-usd', scenario: 'normal' });
    for (const s of ['success', 'rejected', 'timeout', 'accepted_unconfirmed', 'fee_mismatch'] as const)
      cmds.push({ type: 'UC3_TRANSFER', walletId: 'WAL-100009', beneficiaryId: 'BEN-4001', amount: 10000, scenario: s, idempotencyKey: `T-${s}` });
    for (const s of ['normal', 'not_eligible', 'calc_mismatch'] as const)
      cmds.push({ type: 'UC4_EARN', walletId: 'WAL-100012', merchant: 'M', purchaseAmount: 100000, purchaseRef: `P-${s}`, scenario: s, idempotencyKey: `CB-${s}` });
    for (const s of ['approved', 'declined', 'timeout', 'duplicate_notification'] as const)
      for (const country of ['AE', 'GB'])
        cmds.push({ type: 'UC5_AUTHORIZE', walletId: 'WAL-100002', cardId: 'CRD-1002', merchant: 'M', merchantCountry: country, mcc: '5411', channel: 'in_store', originalAmount: 10000, originalCurrency: country === 'AE' ? 'AED' : 'GBP', amount: 10000, scenario: s, authId: `A-${s}-${country}`, linkCashback: true });
    for (const s of ['success', 'timeout', 'post_failure', 'suspicious'] as const)
      cmds.push({ type: 'UC6_P2P', fromWalletId: 'WAL-100002', toWalletId: 'WAL-100003', amount: 10000, scenario: s, idempotencyKey: `P2P-${s}` });
    let runs = 0;
    for (const cmd of cmds) {
      const ev = mk(cmd);
      const S1 = buildState([...base, ev]);
      expect(S1.results[ev.id].ok, `${cmd.type} ${JSON.stringify(cmd).slice(0, 80)} → ${S1.results[ev.id].message}`).toBe(true);
      assertHealthy(S1, cmd.type);
      const created = Object.values(S1.transactions).filter((t) => t.id.startsWith(`TXN-${ev.id}`));
      // Walk each new transaction down its happy/edge paths up to 4 levels.
      const walk = (events: DemoEvent[], depth: number) => {
        if (depth === 0) return;
        const S = buildState([...base, ...events]);
        for (const t of created) {
          for (const a of txnActions(S, S.transactions[t.id])) {
            for (const o of a.options?.map((x) => x.value) ?? ['']) {
              const e2 = mk(a.build(o));
              const S2 = buildState([...base, ...events, e2]);
              assertHealthy(S2, `${t.id} ${a.id} ${o}`);
              runs += 1;
              if (o === (a.options?.[0]?.value ?? '')) walk([...events, e2], depth - 1);
            }
          }
        }
      };
      walk([ev], 3);
    }
    expect(runs).toBeGreaterThan(100);
  }, 180_000);

  it('every open exception can be retried, proposed and approved without breaking the ledger', () => {
    const base = seedEvents();
    const S0 = buildState(base);
    for (const e of Object.values(S0.exceptions).filter((x) => x.status !== 'resolved')) {
      const def = EXCEPTION_DEFS[e.type];
      for (const o of def.retryOutcomes ?? []) {
        const ev = mk({ type: 'EXCEPTION_ACTION', exceptionId: e.id, action: 'retry_status_query', result: o.value }, maker);
        assertHealthy(buildState([...base, ev]), `${e.type} retry ${o.value}`);
      }
      for (const tpl of recommendedProposals(S0, e)) {
        const target = { ...tpl.target, walletId: tpl.target.walletId || 'WAL-100001' };
        const save = mk({ type: 'PROPOSAL_SAVE', exceptionId: e.id, kind: tpl.kind, title: tpl.title, amount: tpl.defaultAmount || 100, reason: 'Test reason', evidence: 'x', refs: [], lines: tpl.build(tpl.defaultAmount || 100, target), followUp: tpl.followUp, target, submit: true }, maker);
        const dec = mk({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${save.id}`, decision: 'approve', comment: 'ok' }, checker);
        const S1 = buildState([...base, save, dec]);
        assertHealthy(S1, `${e.type} ${tpl.key}`);
        // Some seeded exceptions already carry a pending proposal; ours must still be approved.
        expect(S1.proposals[`MC-${save.id}`].status, `${e.type} ${tpl.key}`).toBe('approved');
      }
    }
  });
});
