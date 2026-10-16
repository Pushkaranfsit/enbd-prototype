import { describe, expect, it } from 'vitest';
import { ADMIN_USERS, adminActor, presenterActor } from '../src/engine/actors';
import type { Command, DemoEvent } from '../src/engine/commands';
import { redactState } from '../src/engine/pii';
import { buildState } from '../src/engine/reducer';
import { seedEvents } from '../src/engine/seed';
import type { Actor, DemoState } from '../src/engine/types';
import { defaultTheme } from '../src/config/brand';

let seq = 0;
function ev(cmd: Command, actor: Actor): DemoEvent {
  seq += 1;
  return { id: `G${String(seq).padStart(4, '0')}`, at: `2026-10-13T09:${String(seq % 60).padStart(2, '0')}:00.000Z`, epoch: '0000-initial', actor, cmd };
}
const staff = (id: string) => adminActor(ADMIN_USERS.find((u) => u.id === id)!);
const run = (extra: DemoEvent[]): DemoState => buildState([...seedEvents(), ...extra]);

describe('role-based access control (engine-enforced)', () => {
  const S0 = buildState(seedEvents());
  const exc = Object.values(S0.exceptions).find((e) => e.type === 'unmapped_viban')!;
  const proposal: Command = {
    type: 'PROPOSAL_SAVE',
    exceptionId: exc.id,
    kind: 'suspense_release',
    title: 'Release',
    amount: exc.amount,
    reason: 'Identified customer',
    evidence: 'Call log',
    refs: [],
    lines: [
      { account: '2300', debit: exc.amount, credit: 0 },
      { account: '2100', sub: 'WAL-100001', debit: 0, credit: exc.amount },
    ],
    followUp: 'viban_release',
    target: { walletId: 'WAL-100001' },
    submit: true,
  };

  it('blocks tasks a role does not have, and audits the attempt', () => {
    const byCompliance = ev(proposal, staff('U-REEM'));
    const byAuditor = ev({ type: 'RECON_RUN', kind: 'bank_mirror' }, staff('U-LINA'));
    const S = run([byCompliance, byAuditor]);
    expect(S.results[byCompliance.id].ok).toBe(false);
    expect(S.results[byAuditor.id].ok).toBe(false);
    expect(S.audit.filter((a) => a.action === 'Action blocked — not permitted for role').length).toBe(2);
  });

  it('a maker cannot approve; a checker can; the head of operations cannot approve own proposal', () => {
    const save = ev(proposal, staff('U-AISHA'));
    const makerApprove = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${save.id}`, decision: 'approve', comment: 'ok' }, staff('U-AISHA'));
    const S1 = run([save, makerApprove]);
    expect(S1.results[makerApprove.id].ok).toBe(false);
    const own = ev(proposal, staff('U-SAMIR'));
    const ownApprove = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${own.id}`, decision: 'approve', comment: 'ok' }, staff('U-SAMIR'));
    const S2 = run([own, ownApprove]);
    expect(S2.results[ownApprove.id].message).toMatch(/Segregation of duties/);
    const ok = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${save.id}`, decision: 'approve', comment: 'ok' }, staff('U-PRIYA'));
    expect(run([save, ok]).proposals[`MC-${save.id}`].status).toBe('approved');
  });

  it('access changes need a request, a different approver, and cannot lock the organisation out', () => {
    const grant = ev(
      { type: 'CHANGE_REQUEST', kind: 'access_change', title: 'Give support the work queue', reason: 'Peak season', payload: JSON.stringify({ changes: [{ type: 'role', role: { ...buildState([]).rbac.roles.support, modules: ['dashboard', 'exceptions', 'investigate', 'work'] } }] }) },
      staff('U-MONA'),
    );
    const approve = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${grant.id}`, decision: 'approve', comment: 'Agreed' }, staff('U-SAMIR'));
    const S = run([grant, approve]);
    expect(S.results[grant.id].ok).toBe(true);
    expect(S.results[approve.id].ok).toBe(true);
    expect(S.rbac.roles.support.modules).toContain('work');

    const selfPromote = ev(
      { type: 'CHANGE_REQUEST', kind: 'access_change', title: 'Head of Ops may reveal PII', reason: 'Cover', payload: JSON.stringify({ changes: [{ type: 'role', role: { ...buildState([]).rbac.roles.head_ops, caps: [...buildState([]).rbac.roles.head_ops.caps, 'pii.reveal'] } }] }) },
      staff('U-MONA'),
    );
    const selfApprove = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${selfPromote.id}`, decision: 'approve', comment: 'ok' }, staff('U-SAMIR'));
    const S2 = run([selfPromote, selfApprove]);
    expect(S2.results[selfPromote.id].ok).toBe(true);
    expect(S2.results[selfApprove.id].message).toMatch(/own access/);
    const removeOnlyApprover = ev(
      { type: 'CHANGE_REQUEST', kind: 'access_change', title: 'Move Samir', reason: 'Cover', payload: JSON.stringify({ changes: [{ type: 'user', userId: 'U-SAMIR', roleId: 'platform_admin' }] }) },
      staff('U-MONA'),
    );
    expect(run([removeOnlyApprover]).results[removeOnlyApprover.id].message).toMatch(/Approve access changes/);

    const lockout = ev(
      { type: 'CHANGE_REQUEST', kind: 'access_change', title: 'Deactivate Mona', reason: 'Leaver', payload: JSON.stringify({ changes: [{ type: 'user', userId: 'U-MONA', active: false }] }) },
      staff('U-MONA'),
    );
    expect(run([lockout]).results[lockout.id].ok).toBe(false);
  });

  it('a deactivated user can no longer act', () => {
    const off = ev(
      { type: 'CHANGE_REQUEST', kind: 'access_change', title: 'Deactivate Aisha', reason: 'Leaver', payload: JSON.stringify({ changes: [{ type: 'user', userId: 'U-AISHA', active: false }] }) },
      staff('U-MONA'),
    );
    const approve = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${off.id}`, decision: 'approve', comment: 'ok' }, staff('U-SAMIR'));
    const attempt = ev(proposal, staff('U-AISHA'));
    expect(run([off, approve, attempt]).results[attempt.id].ok).toBe(false);
  });
});

describe('branding release', () => {
  it('branding is requested, approved (admin applies), then deployed to the mobile app', () => {
    const theme = { ...defaultTheme(), mobileAppName: 'Demo Wallet', fontKey: 'cairo', colors: { ...defaultTheme().colors, primary: '#7A1F3D' } };
    const req = ev({ type: 'CHANGE_REQUEST', kind: 'branding_change', title: 'Festive theme', reason: 'Campaign', payload: JSON.stringify({ theme }) }, staff('U-MONA'));
    const approve = ev({ type: 'PROPOSAL_DECIDE', proposalId: `MC-${req.id}`, decision: 'approve', comment: 'ok' }, staff('U-SAMIR'));
    const S1 = run([req, approve]);
    expect(S1.branding.adminVersionId).toBe('BRV-2');
    expect(S1.branding.mobileVersionId).toBe('BRV-1');
    const deploy = ev({ type: 'MOBILE_DEPLOY', versionId: 'BRV-2' }, staff('U-MONA'));
    const S2 = run([req, approve, deploy]);
    expect(S2.branding.mobileVersionId).toBe('BRV-2');
    expect(S2.branding.deployments.filter((d) => d.status === 'live').length).toBe(1);
    const rollback = ev({ type: 'MOBILE_DEPLOY', versionId: 'BRV-1' }, staff('U-MONA'));
    expect(run([req, approve, deploy, rollback]).branding.deployments.at(-1)!.kind).toBe('rollback');
  });

  it('rejects unreadable colours and needs the right role to deploy', () => {
    const bad = { ...defaultTheme(), colors: { ...defaultTheme().colors, primary: '#F5F5F5' } };
    const req = ev({ type: 'CHANGE_REQUEST', kind: 'branding_change', title: 'Pale', reason: 'Test', payload: JSON.stringify({ theme: bad }) }, staff('U-MONA'));
    const deploy = ev({ type: 'MOBILE_DEPLOY', versionId: 'BRV-1' }, staff('U-AISHA'));
    const S = run([req, deploy]);
    expect(S.results[req.id].ok).toBe(false);
    expect(S.results[deploy.id].ok).toBe(false);
  });
});

describe('personal data protection', () => {
  const S = buildState(seedEvents());
  const R = redactState(S);
  const names = Object.values(S.customers).map((c) => c.name);
  const emails = Object.values(S.customers).map((c) => c.email);
  const benNames = Object.values(S.beneficiaries).map((b) => b.name);

  it('masks customer and beneficiary data everywhere the admin panel reads', () => {
    const text = JSON.stringify({ c: R.customers, t: R.transactions, e: R.exceptions, p: R.proposals, a: R.audit, j: R.journals, b: R.beneficiaries, w: R.wallets });
    for (const n of [...names, ...benNames]) expect(text.includes(n), n).toBe(false);
    for (const m of emails) expect(text.includes(m), m).toBe(false);
    for (const w of Object.values(S.wallets)) expect(text.includes(w.viban), w.viban).toBe(false);
    expect(Object.keys(R.transactions)).toEqual(Object.keys(S.transactions));
  });

  it('reveal requires the permission and a reason, and is audited', () => {
    const bySupport = ev({ type: 'PII_REVEAL', entity: 'Customer', entityId: 'CUS-1001', reason: 'Customer called about a top-up' }, staff('U-ARJUN'));
    const byMaker = ev({ type: 'PII_REVEAL', entity: 'Customer', entityId: 'CUS-1001', reason: 'Curious' }, staff('U-AISHA'));
    const noReason = ev({ type: 'PII_REVEAL', entity: 'Customer', entityId: 'CUS-1001', reason: '' }, staff('U-REEM'));
    const S2 = run([bySupport, byMaker, noReason]);
    expect(S2.results[bySupport.id].ok).toBe(true);
    expect(S2.results[byMaker.id].ok).toBe(false);
    expect(S2.results[noReason.id].ok).toBe(false);
    expect(S2.audit.some((a) => a.action === 'Personal data revealed' && a.entityId === 'CUS-1001')).toBe(true);
  });

  it('presenter and customer actions are never blocked by staff permissions', () => {
    const e = ev({ type: 'RECON_RUN', kind: 'transactions' }, presenterActor('admin'));
    expect(run([e]).results[e.id].ok).toBe(true);
  });
});

import { API_REGISTER } from '../src/tools/apis';
import { TOOL_STEPS } from '../src/tools/catalog';

describe('integration register', () => {
  it('uses all 10 bank API products and both webhooks in at least one use-case step', () => {
    const used = new Set(TOOL_STEPS.flatMap((s) => s.apis));
    const products = new Set(API_REGISTER.filter((a) => a.group === 'bank_api').map((a) => a.product));
    const hooks = API_REGISTER.filter((a) => a.group === 'bank_webhook');
    expect(products.size).toBe(10);
    expect(hooks.length).toBe(2);
    for (const a of API_REGISTER.filter((x) => x.group === 'bank_api' || x.group === 'bank_webhook')) expect(used.has(a.key), a.key).toBe(true);
  });
});

import { WORK_DEFS, jobCommands } from '../src/engine/workQueue';
import { hasToolStep } from '../src/tools/catalog';

describe('work queue', () => {
  const S = buildState(seedEvents());
  it('every work item has a tool-drawer entry and live items without personal data', () => {
    const R = redactState(S);
    for (const d of WORK_DEFS) {
      expect(hasToolStep(d.toolKey), d.toolKey).toBe(true);
      const text = JSON.stringify(d.live(R));
      for (const c of Object.values(S.customers)) expect(text.includes(c.name), `${d.id} ${c.name}`).toBe(false);
    }
  });
  it('running every scheduled job keeps the ledger balanced and raises no engine errors', () => {
    const extra: DemoEvent[] = [];
    let cur = S;
    for (const job of ['uc1_settlement', 'uc3_refill', 'uc5_t1', 'uc5_t2', 'uc5_route', 'uc5_refunds', 'uc4_release', 'bank_confirmations', 'recon_daily'] as const) {
      for (const cmd of jobCommands(cur, job)) extra.push(ev(cmd, staff('U-KHALID')));
      cur = run(extra);
    }
    const bad = extra.map((e) => cur.results[e.id]).filter((r) => !r.ok && /Unexpected|Unbalanced|not found/.test(r.message ?? ''));
    expect(bad).toEqual([]);
    for (const j of cur.journals) expect(j.lines.reduce((s, l) => s + l.debit - l.credit, 0)).toBe(0);
  });
});
