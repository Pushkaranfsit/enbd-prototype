import type { Actor, AdminRoleId, CapId, DemoState, ModuleId, RbacState, RoleDef, StaffUser } from './types';

/* ------------------------------------------------------------------ catalog */

export interface ModuleMeta {
  id: ModuleId;
  label: string;
  href: string;
  /** Why the tab exists (shown in Access Control and the README). */
  justification: string;
  pii: 'none' | 'masked';
}

/** Admin panel tabs. Each one has a stated reason to exist; everything else lives in the Dashboard or Exception Queue. */
export const MODULES: ModuleMeta[] = [
  { id: 'dashboard', label: 'Dashboard', href: '/', justification: 'Single overview: volumes, exceptions, approvals and safeguarding position by use case. Aggregates only.', pii: 'none' },
  { id: 'exceptions', label: 'Exception Queue', href: '/exceptions', justification: 'Primary operations workspace: every break, its maker-checker proposal and approval. No personal data.', pii: 'none' },
  { id: 'work', label: 'Work Queue', href: '/work', justification: 'Every manual approval, manual task, automated approval and scheduled job across all use cases, with owner role.', pii: 'none' },
  { id: 'investigate', label: 'Investigate', href: '/investigate', justification: 'Record details open only after an exact ID is entered (transaction, wallet, customer). Personal data masked; reveal is permission-based and audited.', pii: 'masked' },
  { id: 'finance', label: 'Finance & Recon', href: '/finance', justification: 'Regulatory safeguarding and reconciliation: bank mirror, settlements, ledger and accounts. No personal data.', pii: 'none' },
  { id: 'audit', label: 'Audit Trail', href: '/audit', justification: 'Compliance record of every admin-panel (desktop) action, including blocked and PII-reveal events.', pii: 'none' },
  { id: 'access', label: 'Access Control', href: '/access', justification: 'Role-based access: which role sees which tab and may perform which task. Changes need a second approver.', pii: 'none' },
  { id: 'branding', label: 'Branding & Config', href: '/branding', justification: 'White-label fonts and colours for the admin panel and the associated mobile app, mobile release, business rules, developer contact.', pii: 'none' },
  { id: 'integrations', label: 'Integrations', href: '/integrations', justification: 'Technical register: the 10 bank APIs and 2 webhooks, vendor services and internal services, with where each is used.', pii: 'none' },
];

export interface CapMeta {
  id: CapId;
  label: string;
  /** Verb phrase used in "not permitted to …" messages. */
  verb: string;
  group: 'Operations' | 'Compliance' | 'Finance' | 'Approvals' | 'Platform';
  sensitive?: boolean;
}

export const CAPABILITIES: CapMeta[] = [
  { id: 'exception.work', label: 'Work exceptions (investigate, retry, match, resolve)', verb: 'work exceptions', group: 'Operations' },
  { id: 'proposal.create', label: 'Propose ledger adjustments (maker)', verb: 'propose ledger adjustments', group: 'Operations' },
  { id: 'jobs.run', label: 'Run scheduled jobs manually', verb: 'run scheduled jobs', group: 'Operations' },
  { id: 'kyc.decide', label: 'Approve / reject customer KYC', verb: 'decide KYC', group: 'Compliance' },
  { id: 'account.restrict', label: 'Restrict or unrestrict wallets and cards', verb: 'restrict wallets or cards', group: 'Compliance' },
  { id: 'p2p.review', label: 'Release / reject held P2P transfers', verb: 'review held P2P transfers', group: 'Compliance' },
  { id: 'card.service', label: 'Block a card for a customer; update card delivery', verb: 'service cards', group: 'Operations' },
  { id: 'dispute.review', label: 'Review card disputes and propose a decision (maker)', verb: 'review card disputes', group: 'Operations' },
  { id: 'pii.reveal', label: 'Reveal masked personal data (reason required, audited)', verb: 'reveal personal data', group: 'Compliance', sensitive: true },
  { id: 'recon.run', label: 'Run reconciliations', verb: 'run reconciliations', group: 'Finance' },
  { id: 'safeguarding.prepare', label: 'Prepare safeguarding review (maker)', verb: 'prepare the safeguarding review', group: 'Finance' },
  { id: 'proposal.approve', label: 'Approve / reject ledger adjustments (checker)', verb: 'approve ledger adjustments', group: 'Approvals', sensitive: true },
  { id: 'safeguarding.approve', label: 'Approve safeguarding review (checker)', verb: 'approve the safeguarding review', group: 'Approvals', sensitive: true },
  { id: 'dispute.approve', label: 'Approve card dispute decisions (checker)', verb: 'approve dispute decisions', group: 'Approvals' },
  { id: 'config.approve', label: 'Approve business-rule changes', verb: 'approve business-rule changes', group: 'Approvals', sensitive: true },
  { id: 'branding.approve', label: 'Approve branding changes', verb: 'approve branding changes', group: 'Approvals' },
  { id: 'rbac.approve', label: 'Approve access changes', verb: 'approve access changes', group: 'Approvals', sensitive: true },
  { id: 'config.change', label: 'Request business-rule changes', verb: 'request business-rule changes', group: 'Platform' },
  { id: 'branding.edit', label: 'Edit branding (fonts, colours, names)', verb: 'edit branding', group: 'Platform' },
  { id: 'mobile.deploy', label: 'Deploy approved branding to the mobile app', verb: 'deploy the mobile app', group: 'Platform' },
  { id: 'rbac.manage', label: 'Request access changes (roles, users)', verb: 'request access changes', group: 'Platform', sensitive: true },
  { id: 'support.contact', label: 'Contact the developer', verb: 'contact the developer', group: 'Platform' },
];

export const CAP_META: Record<CapId, CapMeta> = Object.fromEntries(CAPABILITIES.map((c) => [c.id, c])) as Record<CapId, CapMeta>;

const ALL_MODULES = MODULES.map((m) => m.id);

export const DEFAULT_ROLES: RoleDef[] = [
  {
    id: 'ops_maker',
    name: 'Operations Maker',
    description: 'Works the exception queue and manual tasks; reviews card disputes; proposes adjustments for a checker.',
    modules: ['dashboard', 'exceptions', 'work', 'investigate', 'finance', 'integrations'],
    caps: ['exception.work', 'proposal.create', 'jobs.run', 'card.service', 'dispute.review', 'support.contact'],
  },
  {
    id: 'ops_checker',
    name: 'Operations Checker',
    description: 'Second pair of eyes: approves or rejects adjustments and the safeguarding review. Cannot propose.',
    modules: ['dashboard', 'exceptions', 'work', 'investigate', 'finance', 'audit', 'integrations'],
    caps: ['proposal.approve', 'safeguarding.approve', 'dispute.approve', 'support.contact'],
  },
  {
    id: 'compliance',
    name: 'Compliance Officer (KYC / AML)',
    description: 'KYC decisions, held P2P reviews, wallet/card restrictions; may reveal personal data with a reason.',
    modules: ['dashboard', 'exceptions', 'work', 'investigate', 'audit'],
    caps: ['kyc.decide', 'account.restrict', 'p2p.review', 'pii.reveal', 'support.contact'],
  },
  {
    id: 'finance',
    name: 'Finance & Reconciliation Analyst',
    description: 'Runs reconciliations and scheduled jobs, prepares the safeguarding review, proposes adjustments.',
    modules: ['dashboard', 'exceptions', 'work', 'investigate', 'finance', 'integrations'],
    caps: ['exception.work', 'proposal.create', 'recon.run', 'safeguarding.prepare', 'jobs.run', 'support.contact'],
  },
  {
    id: 'support',
    name: 'Customer Support Agent',
    description: 'Looks up a record by exact ID to answer a customer; blocks a card on request; may reveal personal data with a reason.',
    modules: ['dashboard', 'exceptions', 'investigate'],
    caps: ['pii.reveal', 'card.service', 'support.contact'],
  },
  {
    id: 'auditor',
    name: 'Internal Auditor (read-only)',
    description: 'Reads every tab and the audit trail. Cannot act or reveal personal data.',
    modules: ALL_MODULES,
    caps: [],
  },
  {
    id: 'platform_admin',
    name: 'Platform Administrator',
    description: 'Requests access, branding and business-rule changes; deploys approved branding to the mobile app.',
    modules: ['dashboard', 'work', 'audit', 'access', 'branding', 'integrations'],
    caps: ['rbac.manage', 'branding.edit', 'config.change', 'mobile.deploy', 'support.contact'],
  },
  {
    id: 'head_ops',
    name: 'Head of Operations (approver)',
    description: 'Senior approver for adjustments, safeguarding, access, branding and business rules. Also a maker — never on their own items.',
    modules: ALL_MODULES,
    caps: [
      'exception.work',
      'proposal.create',
      'proposal.approve',
      'safeguarding.approve',
      'kyc.decide',
      'p2p.review',
      'card.service',
      'dispute.review',
      'dispute.approve',
      'recon.run',
      'jobs.run',
      'config.approve',
      'branding.approve',
      'rbac.approve',
      'support.contact',
    ],
  },
];

/** Fictional staff. Names are illustrative only. */
export const DEFAULT_STAFF: StaffUser[] = [
  { id: 'U-AISHA', name: 'Aisha Rahman', title: 'Operations Analyst', roleId: 'ops_maker', active: true },
  { id: 'U-KHALID', name: 'Khalid Mansoori', title: 'Reconciliation Analyst', roleId: 'finance', active: true },
  { id: 'U-YOUSSEF', name: 'Youssef Haddad', title: 'Finance Control Lead', roleId: 'ops_checker', active: true },
  { id: 'U-PRIYA', name: 'Priya Nair', title: 'Operations Manager', roleId: 'ops_checker', active: true },
  { id: 'U-REEM', name: 'Reem Al Hashimi', title: 'Compliance Officer', roleId: 'compliance', active: true },
  { id: 'U-ARJUN', name: 'Arjun Pillai', title: 'Customer Support Agent', roleId: 'support', active: true },
  { id: 'U-MONA', name: 'Mona Khalil', title: 'Platform Administrator', roleId: 'platform_admin', active: true },
  { id: 'U-SAMIR', name: 'Samir Aziz', title: 'Head of Operations', roleId: 'head_ops', active: true },
  { id: 'U-LINA', name: 'Lina Farouk', title: 'Internal Auditor', roleId: 'auditor', active: true },
];

export function defaultRbac(): RbacState {
  return {
    roles: Object.fromEntries(DEFAULT_ROLES.map((r) => [r.id, { ...r, modules: [...r.modules], caps: [...r.caps] }])) as RbacState['roles'],
    users: Object.fromEntries(DEFAULT_STAFF.map((u) => [u.id, { ...u }])),
  };
}

/* ------------------------------------------------------------------ checks */

export const ADMIN_ROLE_IDS: AdminRoleId[] = DEFAULT_ROLES.map((r) => r.id);

export function isStaffActor(actor: Actor): boolean {
  return actor.surface === 'admin' && (ADMIN_ROLE_IDS as string[]).includes(actor.role);
}

/** The role currently assigned to a staff actor (state is authoritative, not the actor snapshot). */
export function staffRole(S: Pick<DemoState, 'rbac'>, actor: Actor): RoleDef | undefined {
  const u = S.rbac.users[actor.id];
  if (u) return u.active ? S.rbac.roles[u.roleId] : undefined;
  return (ADMIN_ROLE_IDS as string[]).includes(actor.role) ? S.rbac.roles[actor.role as AdminRoleId] : undefined;
}

export function can(S: Pick<DemoState, 'rbac'>, actor: Actor, cap: CapId): boolean {
  if (!isStaffActor(actor)) return true; // customers, presenter, system and simulated external events
  return Boolean(staffRole(S, actor)?.caps.includes(cap));
}

export function roleCan(S: Pick<DemoState, 'rbac'>, roleId: AdminRoleId, cap: CapId): boolean {
  return Boolean(S.rbac.roles[roleId]?.caps.includes(cap));
}

export function roleSees(S: Pick<DemoState, 'rbac'>, roleId: AdminRoleId, module: ModuleId): boolean {
  return Boolean(S.rbac.roles[roleId]?.modules.includes(module));
}

/** Holders of a capability among active users (for lock-out prevention). */
export function holders(rbac: RbacState, cap: CapId): StaffUser[] {
  return Object.values(rbac.users).filter((u) => u.active && rbac.roles[u.roleId]?.caps.includes(cap));
}

/* ----------------------------------------------------------- access changes */

export type AccessChange =
  | { type: 'role'; role: RoleDef }
  | { type: 'user'; userId: string; roleId?: AdminRoleId; active?: boolean };

export function applyAccessChanges(rbac: RbacState, changes: AccessChange[]): RbacState {
  const next: RbacState = {
    roles: Object.fromEntries(Object.entries(rbac.roles).map(([k, r]) => [k, { ...r, modules: [...r.modules], caps: [...r.caps] }])) as RbacState['roles'],
    users: Object.fromEntries(Object.entries(rbac.users).map(([k, u]) => [k, { ...u }])),
  };
  for (const c of changes) {
    if (c.type === 'role') {
      if (!next.roles[c.role.id]) continue;
      next.roles[c.role.id] = { ...next.roles[c.role.id], modules: [...c.role.modules], caps: [...c.role.caps] };
    } else {
      const u = next.users[c.userId];
      if (!u) continue;
      if (c.roleId) u.roleId = c.roleId;
      if (typeof c.active === 'boolean') u.active = c.active;
    }
  }
  return next;
}

/** Returns a reason when the change would lock the organisation out of access management. */
export function accessLockoutReason(next: RbacState): string | undefined {
  if (!holders(next, 'rbac.manage').length) return 'At least one active user must keep “Request access changes”.';
  if (!holders(next, 'rbac.approve').length) return 'At least one active user must keep “Approve access changes”.';
  const managers = holders(next, 'rbac.manage').map((u) => u.id);
  const approvers = holders(next, 'rbac.approve').map((u) => u.id);
  if (!approvers.some((a) => managers.some((m) => m !== a))) return 'Access changes need a requester and a different approver.';
  return undefined;
}

/** Users and roles touched by a change (for “cannot approve your own access” checks). */
export function accessChangeTouches(rbac: RbacState, changes: AccessChange[], userId: string): boolean {
  const u = rbac.users[userId];
  return changes.some((c) => (c.type === 'user' ? c.userId === userId : Boolean(u && c.role.id === u.roleId)));
}

export function describeAccessChange(rbac: RbacState, c: AccessChange): string {
  if (c.type === 'user') {
    const u = rbac.users[c.userId];
    const parts: string[] = [];
    if (c.roleId && u && c.roleId !== u.roleId) parts.push(`role ${rbac.roles[u.roleId]?.name ?? u.roleId} → ${rbac.roles[c.roleId]?.name ?? c.roleId}`);
    if (typeof c.active === 'boolean' && u && c.active !== u.active) parts.push(c.active ? 'reactivate' : 'deactivate');
    return `${u?.name ?? c.userId}: ${parts.join(', ') || 'no change'}`;
  }
  const before = rbac.roles[c.role.id];
  const addM = c.role.modules.filter((m) => !before?.modules.includes(m));
  const remM = (before?.modules ?? []).filter((m) => !c.role.modules.includes(m));
  const addC = c.role.caps.filter((x) => !before?.caps.includes(x));
  const remC = (before?.caps ?? []).filter((x) => !c.role.caps.includes(x));
  const label = (id: string) => MODULES.find((m) => m.id === id)?.label ?? CAP_META[id as CapId]?.label ?? id;
  const parts = [
    ...addM.map((m) => `+ tab ${label(m)}`),
    ...remM.map((m) => `− tab ${label(m)}`),
    ...addC.map((x) => `+ ${label(x)}`),
    ...remC.map((x) => `− ${label(x)}`),
  ];
  return `${before?.name ?? c.role.id}: ${parts.join('; ') || 'no change'}`;
}
