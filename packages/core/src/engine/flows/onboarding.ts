import { issueCard } from './cards';
import type { Command } from '../commands';
import { audit, confirmedMovementForJournal, Ctx, EngineError, notify, post, cr, dr } from '../core';
import type { CommandResult, Customer, Wallet } from '../types';
import { makeIban } from '../validation';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

function cust(ctx: Ctx, id: string): Customer {
  const c = ctx.S.customers[id];
  if (!c) throw new EngineError(`Customer ${id} not found`);
  return c;
}

function digitsFrom(s: string, len: number): string {
  let h = 2166136261;
  for (const ch of s) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let out = '';
  while (out.length < len) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    out += String((h >>> 16) % 10);
  }
  return out;
}

export function fictionalViban(seed: string): string {
  // Fictional virtual IBAN for demo only (format-valid, not a real account).
  return makeIban('AE', '026', `09${digitsFrom(seed, 14)}`);
}

export function seedSetup(ctx: Ctx, cmd: C<'SEED_SETUP'>): CommandResult {
  const S = ctx.S;
  let safeguardTotal = 0;
  const walletLines = [];
  for (const sc of cmd.customers) {
    const c: Customer = {
      id: sc.id,
      name: sc.name,
      mobile: sc.mobile,
      email: sc.email,
      createdAt: sc.createdAt,
      uaePass: { status: sc.uaePass, ref: sc.uaePass === 'verified' ? `UAEP-${sc.id.slice(4)}-SIM` : undefined, at: sc.createdAt },
      aml: { status: sc.aml, ref: sc.aml !== 'not_started' ? `AML-${sc.id.slice(4)}-SIM` : undefined, at: sc.createdAt },
      approval: { status: sc.approval, by: sc.approval === 'approved' ? 'Onboarding rules (simulated)' : undefined, at: sc.createdAt },
      restrictions: sc.restrictions ?? [],
      walletId: sc.walletId,
      segment: 'Demo customer (fictional)',
    };
    S.customers[c.id] = c;
    if (sc.walletId) {
      const w: Wallet = {
        id: sc.walletId,
        customerId: c.id,
        viban: sc.viban ?? fictionalViban(sc.walletId),
        vibanStatus: sc.vibanStatus ?? 'active',
        status: sc.walletStatus ?? 'active',
        canReceive: sc.canReceive ?? true,
        currency: S.config.currency,
        createdAt: sc.createdAt,
      };
      S.wallets[w.id] = w;
      if (sc.card) {
        const phys = sc.card.physical;
        S.cards[sc.card.id] = {
          id: sc.card.id,
          walletId: w.id,
          last4: sc.card.last4,
          holder: c.name.toUpperCase(),
          expiry: sc.card.expiry,
          status: sc.card.status ?? 'active',
          pinSet: true,
          pinChangedAt: sc.createdAt,
          tokens: (sc.card.tokens ?? []).map((wallet, i) => ({ wallet, tokenRef: `TKN-${sc.card!.id}-${i + 1}`, addedAt: sc.createdAt })),
          physical: phys ? { ref: `PHY-${sc.card.id}`, status: phys, orderedAt: sc.createdAt, updatedAt: sc.createdAt, fee: 0, replacement: false, deliverTo: 'Registered address (demo)' } : undefined,
          controls: { online: true, international: true, contactless: true, atm: true },
          createdAt: sc.createdAt,
        };
      }
      for (const fc of sc.fundingCards ?? []) {
        S.fundingCards[fc.id] = { id: fc.id, customerId: c.id, label: fc.label, last4: fc.last4, scheme: fc.scheme };
      }
      for (const b of sc.beneficiaries ?? []) {
        S.beneficiaries[b.id] = {
          id: b.id,
          customerId: c.id,
          name: b.name,
          iban: b.iban,
          bankName: b.bankName,
          screening: b.screening,
          addedAt: sc.createdAt,
          // Seeded "cooling-off incomplete" beneficiaries stay blocked until the presenter simulates the period elapsing.
          coolingOffUntil: b.coolingOffComplete ? sc.createdAt : '2099-12-31T00:00:00.000Z',
          coolingOffComplete: b.coolingOffComplete,
        };
      }
      if (sc.opening && sc.opening > 0) {
        safeguardTotal += sc.opening;
        walletLines.push(cr('2100', sc.opening, w.id, 'Opening wallet balance'));
      }
    }
  }
  if (safeguardTotal > 0) {
    const j = post(ctx, {
      description: 'Opening balances — customer wallets funded in Safeguard (illustrative)',
      lines: [dr('1100', safeguardTotal), ...walletLines],
      type: 'opening',
      ref: 'OPENING',
    });
    confirmedMovementForJournal(ctx, j, 'EXT:BANK', '1100', safeguardTotal, 'Opening balance (illustrative)');
  }
  for (const [code, amount] of Object.entries(cmd.bankOpening)) {
    if (!amount) continue;
    const j = post(ctx, {
      description: `Opening balance ${code} (illustrative)`,
      lines: [dr(code, amount), cr('3000', amount)],
      type: 'opening',
      ref: 'OPENING',
    });
    confirmedMovementForJournal(ctx, j, 'EXT:BANK', code, amount, 'Opening balance (illustrative)');
  }
  audit(ctx, 'Demo data seeded', 'System', 'SEED', `${cmd.customers.length} fictional customers and opening balances created`);
  return { ok: true };
}

export function register(ctx: Ctx, cmd: C<'CUSTOMER_REGISTER'>): CommandResult {
  const id = `CUS-${ctx.ev.id}`;
  ctx.S.customers[id] = {
    id,
    name: cmd.name,
    mobile: cmd.mobile,
    email: cmd.email,
    createdAt: ctx.at,
    uaePass: { status: 'not_started' },
    aml: { status: 'not_started' },
    approval: { status: 'not_started' },
    restrictions: ['Wallet not yet created'],
    segment: 'Registered in this demo session',
  };
  audit(ctx, 'Customer registered', 'Customer', id, `${cmd.name} registered (frontend validation passed)`);
  return { ok: true, entityId: id };
}

export function uaePassStart(ctx: Ctx, cmd: C<'UAEPASS_START'>): CommandResult {
  const c = cust(ctx, cmd.customerId);
  c.uaePass = { status: 'in_progress', at: ctx.at };
  audit(ctx, 'UAE Pass verification started', 'Customer', c.id, 'Simulated redirect to UAE Pass');
  return { ok: true, entityId: c.id };
}

export function uaePassResult(ctx: Ctx, cmd: C<'UAEPASS_RESULT'>): CommandResult {
  const c = cust(ctx, cmd.customerId);
  c.uaePass = {
    status: cmd.outcome,
    at: ctx.at,
    ref: cmd.outcome === 'verified' ? `UAEP-${ctx.ev.id}` : undefined,
  };
  audit(ctx, `UAE Pass ${cmd.outcome}`, 'Customer', c.id, 'Identity verification result (simulated — no real credentials collected)');
  if (cmd.outcome === 'verified') {
    c.aml = { status: 'not_started' };
  }
  return { ok: true, entityId: c.id };
}

export function amlResult(ctx: Ctx, cmd: C<'AML_RESULT'>): CommandResult {
  const c = cust(ctx, cmd.customerId);
  if (c.uaePass.status !== 'verified') {
    return { ok: false, message: 'AML/sanctions screening runs only after UAE Pass identity verification.' };
  }
  c.aml = { status: cmd.outcome, at: ctx.at, ref: c.aml.ref ?? `AML-${ctx.ev.id}`, note: cmd.note };
  const restr = new Set(c.restrictions.filter((r) => !r.startsWith('Screening')));
  if (cmd.outcome === 'cleared') {
    if (c.approval.status !== 'rejected') c.approval = { status: 'approved', by: 'Onboarding rules (simulated)', at: ctx.at };
  } else if (cmd.outcome === 'manual_review') {
    restr.add('Screening: manual review — wallet creation and outbound payments blocked');
    c.approval = { status: 'under_review', at: ctx.at };
  } else if (cmd.outcome === 'rejected') {
    restr.add('Screening: rejected — account restricted');
    c.approval = { status: 'rejected', at: ctx.at, by: 'Onboarding rules (simulated)' };
  } else {
    restr.add('Screening: pending — wallet creation waits for result');
    c.approval = { status: 'pending', at: ctx.at };
  }
  c.restrictions = [...restr];
  audit(ctx, `AML/sanctions screening: ${cmd.outcome}`, 'Customer', c.id, cmd.note ?? 'Screening provider to be confirmed (simulated result)');
  return { ok: true, entityId: c.id };
}

export function walletCreate(ctx: Ctx, cmd: C<'WALLET_CREATE'>): CommandResult {
  const c = cust(ctx, cmd.customerId);
  if (c.walletId) return { ok: true, entityId: c.walletId, duplicate: true, message: 'Wallet already exists' };
  if (c.uaePass.status !== 'verified' || c.aml.status !== 'cleared' || c.approval.status !== 'approved') {
    return { ok: false, message: 'Wallet creation requires UAE Pass verified, screening cleared and internal approval.' };
  }
  const walletId = `WAL-${ctx.ev.id}`;
  const w: Wallet = {
    id: walletId,
    customerId: c.id,
    viban: fictionalViban(walletId),
    vibanStatus: 'active',
    status: 'active',
    canReceive: true,
    currency: ctx.S.config.currency,
    createdAt: ctx.at,
  };
  ctx.S.wallets[walletId] = w;
  c.walletId = walletId;
  c.restrictions = c.restrictions.filter((r) => r !== 'Wallet not yet created' && !r.startsWith('Screening'));
  const card = issueCard(ctx, walletId, c.name.toUpperCase(), `CRD-${ctx.ev.id}`);
  audit(ctx, 'Virtual card issued', 'Card', card.id, `Visa •••• ${card.last4} issued for the wallet by the issuer processor (simulated)`);
  ctx.S.fundingCards[`FC-${ctx.ev.id}`] = {
    id: `FC-${ctx.ev.id}`,
    customerId: c.id,
    label: 'Personal debit card (demo)',
    last4: '4417',
    scheme: 'Visa',
  };
  audit(ctx, 'Wallet created', 'Wallet', walletId, `Wallet and fictional VIBAN ${w.viban} created for ${c.name}`);
  notify(ctx, c.id, 'Welcome — your wallet is ready', `Your wallet, account number and virtual Visa card •••• ${card.last4} are ready.`);
  return { ok: true, entityId: walletId };
}

export function kycDecision(ctx: Ctx, cmd: C<'KYC_DECISION'>): CommandResult {
  const c = cust(ctx, cmd.customerId);
  if (cmd.decision === 'approve') {
    if (c.aml.status !== 'cleared') {
      return { ok: false, message: 'Internal approval requires AML/sanctions screening to be cleared first.' };
    }
    c.approval = { status: 'approved', by: ctx.actor, at: ctx.at, note: cmd.note };
    c.restrictions = c.restrictions.filter((r) => !r.startsWith('Screening') && !r.startsWith('Ops'));
    if (c.walletId && ctx.S.wallets[c.walletId]?.status === 'restricted') ctx.S.wallets[c.walletId].status = 'active';
  } else if (cmd.decision === 'reject') {
    c.approval = { status: 'rejected', by: ctx.actor, at: ctx.at, note: cmd.note };
    if (!c.restrictions.includes('Ops: rejected — account restricted')) c.restrictions.push('Ops: rejected — account restricted');
    if (c.walletId && ctx.S.wallets[c.walletId]) ctx.S.wallets[c.walletId].status = 'restricted';
  } else {
    c.approval = { status: 'under_review', by: ctx.actor, at: ctx.at, note: cmd.note };
  }
  audit(ctx, `Internal approval: ${cmd.decision}`, 'Customer', c.id, cmd.note ?? 'Simulated operations decision');
  return { ok: true, entityId: c.id };
}

export function walletUpdate(ctx: Ctx, cmd: C<'WALLET_UPDATE'>): CommandResult {
  const w = ctx.S.wallets[cmd.walletId];
  if (!w) return { ok: false, message: 'Wallet not found' };
  if (cmd.status) w.status = cmd.status;
  if (cmd.canReceive !== undefined) w.canReceive = cmd.canReceive;
  if (cmd.vibanStatus) w.vibanStatus = cmd.vibanStatus;
  audit(ctx, 'Wallet updated', 'Wallet', w.id, `status=${w.status}, canReceive=${w.canReceive}, VIBAN=${w.vibanStatus}`);
  return { ok: true, entityId: w.id };
}
