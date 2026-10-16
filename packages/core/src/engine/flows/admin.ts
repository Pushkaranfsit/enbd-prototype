import { contrastRatio, fontOption, HEX_RE } from '../../config/brand';
import { BANK_MIRROR_CODES } from '../accounts';
import type { Command } from '../commands';
import { audit, Ctx } from '../core';
import { accessChangeTouches, accessLockoutReason, applyAccessChanges, CAP_META, describeAccessChange, type AccessChange } from '../rbac';
import type { BrandTheme, CapId, CommandResult, DemoState, Proposal, ProposalKind } from '../types';

type C<T extends Command['type']> = Extract<Command, { type: T }>;

export type ChangeKind = 'access_change' | 'branding_change' | 'config_change';

export function isChangeKind(kind: ProposalKind): kind is ChangeKind {
  return kind === 'access_change' || kind === 'branding_change' || kind === 'config_change';
}

export function approvalCapFor(kind: ProposalKind): CapId {
  if (kind === 'access_change') return 'rbac.approve';
  if (kind === 'branding_change') return 'branding.approve';
  if (kind === 'config_change') return 'config.approve';
  return 'proposal.approve';
}

export const CHANGE_KIND_LABEL: Record<ChangeKind, string> = {
  access_change: 'Access change',
  branding_change: 'Branding change',
  config_change: 'Business-rule change',
};

/** Capability needed when a staff user (admin panel) issues a command. Simulation controls need none. */
export function requiredCap(cmd: Command): CapId | undefined {
  switch (cmd.type) {
    case 'KYC_DECISION':
    case 'AML_RESULT':
    case 'UC3_BENEFICIARY_UPDATE':
      return 'kyc.decide';
    case 'WALLET_UPDATE':
    case 'CARD_UPDATE':
      return 'account.restrict';
    case 'CARD_BLOCK':
    case 'CARD_PHYSICAL_STATUS':
      return 'card.service';
    case 'DISPUTE_PROPOSE':
      return 'dispute.review';
    case 'DISPUTE_DECIDE':
      return 'dispute.approve';
    case 'UC6_REVIEW':
      return 'p2p.review';
    case 'UC6_REVERSE':
    case 'EXCEPTION_ACTION':
      return 'exception.work';
    case 'PROPOSAL_SAVE':
      return 'proposal.create';
    case 'RECON_RUN':
      return 'recon.run';
    case 'SAFEGUARDING_REVIEW':
      return cmd.action === 'approve' || cmd.action === 'reject' ? 'safeguarding.approve' : 'safeguarding.prepare';
    case 'CONFIG_UPDATE':
      return 'config.approve';
    case 'CHANGE_REQUEST':
      return cmd.kind === 'access_change' ? 'rbac.manage' : cmd.kind === 'branding_change' ? 'branding.edit' : 'config.change';
    case 'MOBILE_DEPLOY':
      return 'mobile.deploy';
    case 'PII_REVEAL':
      return 'pii.reveal';
    case 'SUPPORT_REQUEST':
      return 'support.contact';
    default:
      return undefined;
  }
}

export function permissionDenied(ctx: Ctx, cap: CapId): CommandResult {
  const a = ctx.ev.actor;
  audit(ctx, 'Action blocked — not permitted for role', 'Access', a.id, `${a.name} attempted to ${CAP_META[cap].verb} (${ctx.ev.cmd.type})`);
  return { ok: false, message: `Your role is not permitted to ${CAP_META[cap].verb}.` };
}

/* ------------------------------------------------------- change requests */

interface BrandingPayload {
  theme: BrandTheme;
}
interface AccessPayload {
  changes: AccessChange[];
}
interface ConfigPayload {
  patch: Partial<DemoState['config']>;
}

function parse<T>(payload: string): T | undefined {
  try {
    return JSON.parse(payload) as T;
  } catch {
    return undefined;
  }
}

function validateTheme(t: BrandTheme | undefined): string | undefined {
  if (!t) return 'Branding payload is missing.';
  if (!t.mobileAppName?.trim() || !t.adminAppName?.trim()) return 'App names are required.';
  if (t.mobileAppName.length > 40 || t.adminAppName.length > 40) return 'App names must be 40 characters or fewer.';
  for (const [k, v] of Object.entries(t.colors ?? {})) if (!HEX_RE.test(v)) return `Colour “${k}” must be a #RRGGBB value.`;
  if (fontOption(t.fontKey).key !== t.fontKey) return 'Unknown font.';
  if (contrastRatio(t.colors.primary, '#FFFFFF') < 3) return 'Primary colour is too light for white text (contrast below 3:1).';
  return undefined;
}

function validateConfig(S: DemoState, patch: Partial<DemoState['config']> | undefined): string | undefined {
  if (!patch || !Object.keys(patch).length) return 'No business-rule change in the request.';
  if (patch.safeguardingAccounts) {
    if (!patch.safeguardingAccounts.length) return 'Choose at least one safeguarding account.';
    if (patch.safeguardingAccounts.length === BANK_MIRROR_CODES.length) return 'Never count every account as safeguarded — choose a subset.';
  }
  for (const k of Object.keys(patch)) if (!(k in S.config)) return `Unknown setting ${k}.`;
  return undefined;
}

export function changeRequest(ctx: Ctx, cmd: C<'CHANGE_REQUEST'>): CommandResult {
  const S = ctx.S;
  const actor = ctx.ev.actor;
  if (!cmd.reason.trim()) return { ok: false, message: 'A reason is required.' };
  let summary = '';
  if (cmd.kind === 'branding_change') {
    const p = parse<BrandingPayload>(cmd.payload);
    const err = validateTheme(p?.theme);
    if (err) return { ok: false, message: err };
    summary = `${p!.theme.mobileAppName} / ${p!.theme.adminAppName} · ${fontOption(p!.theme.fontKey).label} · primary ${p!.theme.colors.primary}`;
  } else if (cmd.kind === 'access_change') {
    const p = parse<AccessPayload>(cmd.payload);
    if (!p?.changes?.length) return { ok: false, message: 'No access change in the request.' };
    const lock = accessLockoutReason(applyAccessChanges(S.rbac, p.changes));
    if (lock) return { ok: false, message: lock };
    summary = p.changes.map((c) => describeAccessChange(S.rbac, c)).join(' | ');
  } else {
    const p = parse<ConfigPayload>(cmd.payload);
    const err = validateConfig(S, p?.patch);
    if (err) return { ok: false, message: err };
    summary = Object.entries(p!.patch).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join('; ');
  }
  const id = `MC-${ctx.ev.id}`;
  const pr: Proposal = {
    id,
    kind: cmd.kind,
    title: cmd.title,
    amount: 0,
    currency: S.config.currency,
    reason: cmd.reason,
    evidence: summary,
    refs: [],
    lines: [],
    target: { payload: cmd.payload, summary },
    status: 'pending_checker',
    maker: { id: actor.id, name: actor.name },
    createdAt: ctx.at,
    submittedAt: ctx.at,
    comments: [],
    history: [{ at: ctx.at, by: actor.name, status: 'pending_checker', note: 'Change requested and submitted for approval' }],
    version: 1,
    journalIds: [],
  };
  S.proposals[id] = pr;
  audit(ctx, `${CHANGE_KIND_LABEL[cmd.kind]} requested`, 'ChangeRequest', id, `${cmd.title}: ${summary}`);
  return { ok: true, entityId: id };
}

export function decideChangeRequest(ctx: Ctx, p: Proposal, decision: 'approve' | 'reject', comment: string): CommandResult {
  const S = ctx.S;
  const actor = ctx.ev.actor;
  const kind = p.kind as ChangeKind;
  const payload = p.target.payload ?? '';
  if (kind === 'access_change' && decision === 'approve') {
    const changes = parse<AccessPayload>(payload)?.changes ?? [];
    if (accessChangeTouches(S.rbac, changes, actor.id)) {
      audit(ctx, 'Segregation of duties violation blocked', 'ChangeRequest', p.id, `${actor.name} attempted to approve a change to their own access`);
      return { ok: false, message: 'Segregation of duties: you cannot approve a change to your own access.' };
    }
    const next = applyAccessChanges(S.rbac, changes);
    const lock = accessLockoutReason(next);
    if (lock) return { ok: false, message: lock };
  }
  p.checker = { id: actor.id, name: actor.name };
  p.decidedAt = ctx.at;
  p.comments.push({ at: ctx.at, by: actor.name, role: 'Approver', text: comment || (decision === 'approve' ? 'Approved' : '') });
  if (decision === 'reject') {
    p.status = 'rejected';
    p.history.push({ at: ctx.at, by: actor.name, status: 'rejected', note: `Rejected: ${comment}` });
    audit(ctx, `${CHANGE_KIND_LABEL[kind]} rejected`, 'ChangeRequest', p.id, comment);
    return { ok: true, entityId: p.id };
  }
  let note = '';
  if (kind === 'access_change') {
    const changes = parse<AccessPayload>(payload)?.changes ?? [];
    S.rbac = applyAccessChanges(S.rbac, changes);
    note = 'Access updated — takes effect immediately for the affected users';
  } else if (kind === 'branding_change') {
    const theme = parse<BrandingPayload>(payload)!.theme;
    const version = S.branding.versions.length + 1;
    const vid = `BRV-${version}`;
    S.branding.versions.push({ id: vid, version, theme, approvedAt: ctx.at, maker: p.maker.name, checker: actor.name, proposalId: p.id, note: p.reason });
    S.branding.adminVersionId = vid;
    note = `Branding v${version} applied to the admin panel. Deploy it to the mobile app from Branding & Config → Mobile app release.`;
  } else {
    const patch = parse<ConfigPayload>(payload)!.patch;
    Object.assign(S.config, patch);
    const keys = Object.keys(patch);
    audit(ctx, 'Configuration updated', 'Configuration', keys.join(','), keys.map((k) => `${k}=${JSON.stringify((patch as Record<string, unknown>)[k])}`).join('; '));
    note = 'Business rules updated — apply to new simulated events';
  }
  p.status = 'approved';
  p.history.push({ at: ctx.at, by: actor.name, status: 'approved', note });
  audit(ctx, `${CHANGE_KIND_LABEL[kind]} approved`, 'ChangeRequest', p.id, `${p.title} — ${note}`);
  return { ok: true, entityId: p.id, message: note };
}

/* ------------------------------------------------------ mobile app release */

export function mobileDeploy(ctx: Ctx, cmd: C<'MOBILE_DEPLOY'>): CommandResult {
  const S = ctx.S;
  const v = S.branding.versions.find((x) => x.id === cmd.versionId);
  if (!v) return { ok: false, message: 'Branding version not found.' };
  if (S.branding.mobileVersionId === v.id) return { ok: false, message: `Version ${v.version} is already live in the mobile app.` };
  const current = S.branding.versions.find((x) => x.id === S.branding.mobileVersionId);
  const kind = current && v.version < current.version ? 'rollback' : 'deploy';
  for (const d of S.branding.deployments) if (d.status === 'live') d.status = 'superseded';
  const ratio = contrastRatio(v.theme.colors.primary, '#FFFFFF');
  S.branding.deployments.push({
    id: `DEP-${ctx.ev.id}`,
    versionId: v.id,
    version: v.version,
    at: ctx.at,
    by: ctx.actor,
    kind,
    status: 'live',
    steps: [
      { label: 'Package mobile build', detail: `Theme v${v.version} (${fontOption(v.theme.fontKey).label}) bundled with the mobile web app` },
      { label: 'Automated checks', detail: `White text on primary: contrast ${ratio}:1 ${ratio >= 4.5 ? '(AA pass)' : '(below AA for body text — large text only)'}; font fallback verified` },
      { label: kind === 'rollback' ? 'Roll back production' : 'Release to production', detail: `Mobile app now serves theme v${v.version} — simulated release, no real deployment` },
    ],
    note: cmd.note ?? '',
  });
  S.branding.mobileVersionId = v.id;
  audit(ctx, kind === 'rollback' ? 'Mobile app rolled back' : 'Mobile app deployed', 'MobileRelease', v.id, `Theme v${v.version} live in the mobile app (simulated)${cmd.note ? ` — ${cmd.note}` : ''}`);
  return { ok: true, entityId: v.id, message: `Theme v${v.version} is live in the mobile app (simulated release).` };
}

/* ----------------------------------------------------- data protection */

export function piiReveal(ctx: Ctx, cmd: C<'PII_REVEAL'>): CommandResult {
  if (cmd.reason.trim().length < 5) return { ok: false, message: 'Give a reason of at least 5 characters.' };
  const S = ctx.S;
  const exists =
    (cmd.entity === 'Customer' && S.customers[cmd.entityId]) ||
    (cmd.entity === 'Wallet' && S.wallets[cmd.entityId]) ||
    (cmd.entity === 'Transaction' && S.transactions[cmd.entityId]) ||
    (cmd.entity === 'Beneficiary' && S.beneficiaries[cmd.entityId]);
  if (!exists) return { ok: false, message: 'Record not found.' };
  audit(ctx, 'Personal data revealed', cmd.entity, cmd.entityId, `Reason: ${cmd.reason.trim()}`);
  return { ok: true, entityId: cmd.entityId };
}

export function recordLookup(ctx: Ctx, cmd: C<'RECORD_LOOKUP'>): CommandResult {
  audit(ctx, cmd.found ? 'Record opened by ID' : 'Record lookup — no match', 'Lookup', cmd.found ?? '-', `Entered: ${cmd.query.slice(0, 40)}`);
  return { ok: true, entityId: cmd.found };
}

export function supportRequest(ctx: Ctx, cmd: C<'SUPPORT_REQUEST'>): CommandResult {
  if (!cmd.subject.trim() || !cmd.message.trim()) return { ok: false, message: 'Subject and message are required.' };
  const id = `SUP-${ctx.ev.id}`;
  ctx.S.supportRequests.push({
    id,
    at: ctx.at,
    by: ctx.actor,
    role: ctx.ev.actor.role,
    category: cmd.category,
    subject: cmd.subject.trim(),
    message: cmd.message.trim(),
    page: cmd.page,
    status: 'submitted',
  });
  audit(ctx, 'Developer support request submitted', 'SupportRequest', id, `${cmd.category}: ${cmd.subject.trim()}`);
  return { ok: true, entityId: id, message: `Request ${id} sent to the development team (simulated).` };
}
