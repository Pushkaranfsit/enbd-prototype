import { txnActions } from './actions';
import { allTransactions } from './selectors';
import type { Command } from './commands';
import type { AdminRoleId, CapId, DemoState, Minor, UseCase } from './types';

/**
 * Work Queue catalogue: every step of every use case that needs a manual approval,
 * a manual task, an automated approval (rules / vendor decision) or a scheduled job,
 * with the owning role and the live items waiting right now. No personal data.
 */

export type WorkType = 'manual_approval' | 'manual_task' | 'automated_approval' | 'scheduled_job';

export const WORK_TYPE_LABEL: Record<WorkType, string> = {
  manual_approval: 'Manual approval',
  manual_task: 'Manual task',
  automated_approval: 'Automated approval',
  scheduled_job: 'Scheduled job',
};

export const WORK_TYPE_HELP: Record<WorkType, string> = {
  manual_approval: 'A person with the right role must approve or reject (four-eyes where money, access or rules change).',
  manual_task: 'A person must investigate or perform an operational step.',
  automated_approval: 'Decided automatically by platform rules or a vendor — shown so ops know where decisions come from.',
  scheduled_job: 'Runs on the client timing (T+0/T+1/T+2) or daily. Ops may run it manually for the demo.',
};

export type JobId = 'uc1_settlement' | 'uc3_refill' | 'uc4_release' | 'uc5_t1' | 'uc5_t2' | 'uc5_route' | 'uc5_refunds' | 'bank_confirmations' | 'recon_daily';

export interface LiveItem {
  id: string;
  label: string;
  /** Where to act. Personal-data records open through Investigate (ID lookup). */
  href: string;
  amount?: Minor;
  since?: string;
}

export interface WorkDef {
  id: string;
  useCase: UseCase;
  type: WorkType;
  title: string;
  description: string;
  owner: string;
  roles: AdminRoleId[];
  cap?: CapId;
  trigger: string;
  timing?: string;
  /** Timing / SLA not stated in client documentation. */
  awaiting?: boolean;
  toolKey: string;
  job?: JobId;
  live: (S: DemoState) => LiveItem[];
}

const openExc = (S: DemoState, uc: UseCase, types?: string[]): LiveItem[] =>
  Object.values(S.exceptions)
    .filter((e) => e.useCase === uc && e.status !== 'resolved' && e.status !== 'pending_approval' && (!types || types.includes(e.type)))
    .map((e) => ({ id: e.id, label: e.title, href: `/exceptions/${e.id}`, amount: e.amount, since: e.createdAt }));

const txnsWithAction = (S: DemoState, actionId: string): LiveItem[] =>
  allTransactions(S)
    .filter((t) => txnActions(S, t).some((a) => a.id === actionId))
    .map((t) => ({ id: t.id, label: `${t.id} · ${t.title}`, href: `/investigate?id=${t.id}`, amount: t.amount, since: t.createdAt }));

const pendingProposals = (S: DemoState, kinds: string[]): LiveItem[] =>
  Object.values(S.proposals)
    .filter((p) => kinds.includes(p.kind) && (p.status === 'pending_checker' || p.status === 'resubmitted'))
    .map((p) => ({ id: p.id, label: `${p.id} · ${p.title}`, href: p.exceptionId ? `/exceptions/${p.exceptionId}` : `/work?approve=${p.id}`, amount: p.amount || undefined, since: p.submittedAt ?? p.createdAt }));

const JOURNAL_KINDS = ['adjustment', 'suspense_release', 'write_off'];

export const WORK_DEFS: WorkDef[] = [
  // ------------------------------------------------------------ onboarding
  { id: 'onb.uaepass', useCase: 'ONB', type: 'automated_approval', title: 'UAE Pass identity verification', description: 'Identity verified by UAE Pass (vendor); a failure or cancellation stops onboarding.', owner: 'UAE Pass (vendor)', roles: [], trigger: 'Customer completes UAE Pass in the app', toolKey: 'onb.uaepass', live: (S) => Object.values(S.customers).filter((c) => c.uaePass.status === 'in_progress').map((c) => ({ id: c.id, label: `${c.id} · verification in progress`, href: `/investigate?id=${c.id}` })) },
  { id: 'onb.aml', useCase: 'ONB', type: 'automated_approval', title: 'AML / sanctions auto-screening', description: 'No hits → cleared automatically; possible match → manual review.', owner: 'AML screening (vendor)', roles: [], trigger: 'After identity verification', toolKey: 'onb.aml', live: (S) => Object.values(S.customers).filter((c) => c.aml.status === 'pending').map((c) => ({ id: c.id, label: `${c.id} · screening pending`, href: `/investigate?id=${c.id}` })) },
  { id: 'onb.aml_review', useCase: 'ONB', type: 'manual_approval', title: 'AML possible match — manual review', description: 'Compliance clears or rejects the screening result.', owner: 'Compliance Officer', roles: ['compliance', 'head_ops'], cap: 'kyc.decide', trigger: 'Screening returns a possible match', awaiting: true, toolKey: 'onb.edge.aml_review', live: (S) => Object.values(S.customers).filter((c) => c.aml.status === 'manual_review').map((c) => ({ id: c.id, label: `${c.id} · screening needs review`, href: `/investigate?id=${c.id}`, since: c.aml.at })) },
  { id: 'onb.approval', useCase: 'ONB', type: 'manual_approval', title: 'Customer KYC approval', description: 'Internal approval before the wallet is fully active.', owner: 'Compliance Officer', roles: ['compliance', 'head_ops'], cap: 'kyc.decide', trigger: 'Identity verified and screening cleared', awaiting: true, toolKey: 'onb.approval', live: (S) => Object.values(S.customers).filter((c) => c.approval.status === 'pending' || c.approval.status === 'under_review').map((c) => ({ id: c.id, label: `${c.id} · approval ${c.approval.status.replace('_', ' ')}`, href: `/investigate?id=${c.id}`, since: c.approval.at })) },
  { id: 'onb.wallet', useCase: 'ONB', type: 'scheduled_job', title: 'Wallet and VIBAN creation', description: 'Wallet created and VIBAN allocated through the bank Virtual Accounts API.', owner: 'Internal onboarding service', roles: [], trigger: 'Customer approved', toolKey: 'onb.wallet', live: (S) => Object.values(S.customers).filter((c) => c.approval.status === 'approved' && !c.walletId).map((c) => ({ id: c.id, label: `${c.id} · wallet not yet created`, href: `/investigate?id=${c.id}` })) },
  // ------------------------------------------------------------------ UC1
  { id: 'uc1.auth', useCase: 'UC1', type: 'automated_approval', title: 'Card payment authorization and 3DS', description: 'Card gateway decides approval; the wallet is credited only on a confirmed capture.', owner: 'Card gateway (vendor)', roles: [], trigger: 'Customer confirms a card top-up', timing: 'T+0', toolKey: 'uc1.auth', live: (S) => allTransactions(S).filter((t) => t.kind === 'card_topup' && ['pending', 'unknown'].includes(t.status)).map((t) => ({ id: t.id, label: `${t.id} · capture ${t.status}`, href: `/investigate?id=${t.id}`, amount: t.amount })) },
  { id: 'uc1.settle', useCase: 'UC1', type: 'scheduled_job', title: 'Acquirer settlement, Collection → Pre-fund and MDR top-up', description: 'Acquirer settles net of MDR into Collection; Collection refills Pre-fund; Operational covers the MDR gap.', owner: 'Settlement ingestion (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Acquirer settlement report', timing: 'T+1', toolKey: 'uc1.settle', job: 'uc1_settlement', live: (S) => txnsWithAction(S, 'uc1-settle') },
  { id: 'uc1.exceptions', useCase: 'UC1', type: 'manual_task', title: 'Card top-up breaks', description: 'Missing / mismatched settlement, missing wallet credit, MDR top-up missing, chargebacks.', owner: 'Operations Maker', roles: ['ops_maker', 'finance', 'head_ops'], cap: 'exception.work', trigger: 'Reconciliation or event exception', toolKey: 'adm.exceptions', live: (S) => openExc(S, 'UC1') },
  // ------------------------------------------------------------------ UC2
  { id: 'uc2.match', useCase: 'UC2', type: 'automated_approval', title: 'VIBAN credit matching', description: 'Virtual Account Credit Notification → match VIBAN, amount, currency and duplicate check, then credit the wallet.', owner: 'Internal VIBAN matching service', roles: [], trigger: 'Virtual Account Credit Notification (webhook)', timing: 'T+0', toolKey: 'uc2.match', live: () => [] },
  { id: 'uc2.sweep', useCase: 'UC2', type: 'scheduled_job', title: 'VIBAN Pool → Safeguard sweep confirmation', description: 'The sweep is mirrored only when the Account Transactions record confirms it.', owner: 'Treasury sweep (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Wallet credited', timing: 'T+0', toolKey: 'uc2.sweep', job: 'bank_confirmations', live: (S) => Object.values(S.movements).filter((m) => m.status === 'requested' && S.transactions[m.txnId ?? '']?.useCase === 'UC2').map((m) => ({ id: m.id, label: `${m.id} · ${m.description}`, href: `/finance?tab=settlements`, amount: m.amount })) },
  { id: 'uc2.suspense', useCase: 'UC2', type: 'manual_task', title: 'Unmatched credits in suspense', description: 'Unknown / inactive VIBAN, wrong currency or amount: allocate (maker-checker) or return to sender.', owner: 'Operations Maker', roles: ['ops_maker', 'finance', 'head_ops'], cap: 'exception.work', trigger: 'Credit cannot be matched', toolKey: 'uc2.edge.unmapped', live: (S) => openExc(S, 'UC2') },
  // ------------------------------------------------------------------ UC3
  { id: 'uc3.validation', useCase: 'UC3', type: 'automated_approval', title: 'IBAN, beneficiary and limit checks', description: 'IBAN Format Validation, Beneficiary Validation, cooling-off and available-balance checks.', owner: 'Internal transfer service + bank APIs', roles: [], trigger: 'Customer adds a beneficiary / submits a transfer', toolKey: 'uc3.beneficiary', live: () => [] },
  { id: 'uc3.screening', useCase: 'UC3', type: 'manual_approval', title: 'Beneficiary screening review', description: 'Pending or possible-match beneficiary screening is cleared or rejected by Compliance.', owner: 'Compliance Officer', roles: ['compliance', 'head_ops'], cap: 'kyc.decide', trigger: 'Screening pending on a new beneficiary', awaiting: true, toolKey: 'uc3.screening', live: (S) => Object.values(S.beneficiaries).filter((b) => b.screening === 'pending').map((b) => ({ id: b.id, label: `${b.id} · screening pending (customer ${b.customerId})`, href: `/investigate?id=${b.customerId}`, since: b.addedAt })) },
  { id: 'uc3.refill', useCase: 'UC3', type: 'scheduled_job', title: 'Safeguard → Pre-fund refill', description: 'Refills the Pre-fund account for value + fee paid out on T+0.', owner: 'Treasury sweep (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Pre-fund debit confirmed', timing: 'T+1', toolKey: 'uc3.refill', job: 'uc3_refill', live: (S) => txnsWithAction(S, 'uc3-refill') },
  { id: 'uc3.status', useCase: 'UC3', type: 'manual_task', title: 'Unknown transfer status', description: 'Timeouts and accepted-but-unconfirmed transfers: query Payment Tracker with the original reference — never resend.', owner: 'Operations Maker', roles: ['ops_maker', 'finance', 'head_ops'], cap: 'exception.work', trigger: 'Transfers API timeout / no status', toolKey: 'uc3.edge.timeout', live: (S) => openExc(S, 'UC3') },
  // ------------------------------------------------------------------ UC4
  { id: 'uc4.eligibility', useCase: 'UC4', type: 'automated_approval', title: 'Cashback eligibility and calculation', description: 'Rules engine decides eligibility, rate and minimum purchase.', owner: 'Internal cashback engine', roles: [], trigger: 'Qualifying purchase', toolKey: 'uc4.calc', live: () => [] },
  { id: 'uc4.release', useCase: 'UC4', type: 'scheduled_job', title: 'Release pending cashback and fund Safeguard', description: 'When the purchase settles: wallet credited and Operational → Safeguard.', owner: 'Internal cashback engine', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Purchase settled', timing: 'T+0 of grant', toolKey: 'uc4.available', job: 'uc4_release', live: (S) => txnsWithAction(S, 'uc4-release') },
  { id: 'uc4.exceptions', useCase: 'UC4', type: 'manual_task', title: 'Cashback breaks', description: 'Calculation mismatch, credit failed, Operational too low, clawback shortfall.', owner: 'Operations Maker', roles: ['ops_maker', 'finance', 'head_ops'], cap: 'exception.work', trigger: 'Exception raised', toolKey: 'adm.exceptions', live: (S) => openExc(S, 'UC4') },
  // ------------------------------------------------------------------ UC5
  { id: 'uc5.auth', useCase: 'UC5', type: 'automated_approval', title: 'Card authorization and hold', description: 'Issuer processor authorizes; card controls and available balance checked; a hold is placed.', owner: 'Visa issuer processor (vendor)', roles: [], trigger: 'Card used at a merchant', timing: 'T+0', toolKey: 'uc5.auth', live: () => [] },
  { id: 'uc5.t1', useCase: 'UC5', type: 'scheduled_job', title: 'Visa T+1 settlement', description: 'Settlement recorded; still no Safeguard movement.', owner: 'Settlement ingestion (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Visa settlement', timing: 'T+1', toolKey: 'uc5.visa_settle', job: 'uc5_t1', live: (S) => txnsWithAction(S, 'uc5-t1') },
  { id: 'uc5.t2', useCase: 'UC5', type: 'scheduled_job', title: 'T+2 settlement file and Safeguard → Visa Settlement', description: 'File processed, hold converted, Safeguard funds the Visa Settlement account.', owner: 'Settlement ingestion (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Settlement file received', timing: 'T+2', toolKey: 'uc5.file', job: 'uc5_t2', live: (S) => txnsWithAction(S, 'uc5-t2') },
  { id: 'uc5.route', useCase: 'UC5', type: 'scheduled_job', title: 'Route settled purchases (FAB / international)', description: 'Domestic to the FAB Settlement Account, international via the dedicated account.', owner: 'Treasury sweep (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'After T+2', timing: 'T+2 onwards', awaiting: true, toolKey: 'uc5.route', job: 'uc5_route', live: (S) => txnsWithAction(S, 'uc5-route') },
  { id: 'uc5.refunds', useCase: 'UC5', type: 'scheduled_job', title: 'Refund file processing', description: 'Merchant refund → refund file → funds to Safeguard → customer credited.', owner: 'Settlement ingestion (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Refund file', timing: 'T+1 after file', toolKey: 'uc5r.file', job: 'uc5_refunds', live: (S) => [...txnsWithAction(S, 'uc5r-merchant'), ...txnsWithAction(S, 'uc5r-file'), ...txnsWithAction(S, 'uc5r-land')] },
  { id: 'uc5.breaks', useCase: 'UC5', type: 'manual_task', title: 'Five-point match and routing breaks', description: 'Settlement differs, FAB missing / late / duplicate, misrouted, refund without match.', owner: 'Finance & Reconciliation', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'exception.work', trigger: 'UC5 reconciliation', toolKey: 'adm.recon.uc5', live: (S) => openExc(S, 'UC5') },
  // ------------------------------------------------------- UC5 card servicing
  { id: 'card.issue', useCase: 'UC5', type: 'automated_approval', title: 'Virtual card issued with the wallet', description: 'Issuer processor creates the virtual Visa card when the wallet is created.', owner: 'Visa issuer processor (vendor)', roles: [], trigger: 'Wallet created', toolKey: 'card.issue', live: () => [] },
  { id: 'card.tokens', useCase: 'UC5', type: 'automated_approval', title: 'Phone wallet tokens', description: 'Apple Pay / Google Pay / Samsung Pay tokens provisioned through the Visa token service.', owner: 'Visa issuer processor (vendor)', roles: [], trigger: 'Customer adds the card to a phone wallet', toolKey: 'card.tokenize', live: () => [] },
  { id: 'card.physical', useCase: 'UC5', type: 'manual_task', title: 'Physical card deliveries', description: 'Track production and courier status (3–5 working days); chase late deliveries.', owner: 'Customer Support / Operations', roles: ['support', 'ops_maker', 'head_ops'], cap: 'card.service', trigger: 'Customer orders a physical card', timing: '3–5 working days', awaiting: true, toolKey: 'card.physical', live: (S) => Object.values(S.cards).filter((c) => c.physical && ['ordered', 'dispatched'].includes(c.physical.status)).map((c) => ({ id: c.id, label: `${c.id} · physical card ${c.physical!.status}`, href: `/investigate?id=${c.id}`, since: c.physical!.orderedAt })) },
  { id: 'card.dispute_review', useCase: 'UC5', type: 'manual_task', title: 'Card disputes — review', description: 'Check the payment and evidence; propose a chargeback or decline for a checker.', owner: 'Operations Maker', roles: ['ops_maker', 'head_ops'], cap: 'dispute.review', trigger: 'Customer raises a dispute in the app', timing: 'Within the dispute window', awaiting: true, toolKey: 'card.dispute_review', live: (S) => Object.values(S.disputes).filter((d) => d.status === 'submitted').map((d) => ({ id: d.id, label: `${d.id} · ${d.txnId}`, href: d.exceptionId ? `/exceptions/${d.exceptionId}` : `/investigate?id=${d.txnId}`, amount: d.amount, since: d.raisedAt })) },
  { id: 'card.dispute_approve', useCase: 'UC5', type: 'manual_approval', title: 'Card dispute decisions', description: 'A different person approves the chargeback or decline.', owner: 'Operations Checker / Head of Operations', roles: ['ops_checker', 'head_ops'], cap: 'dispute.approve', trigger: 'Maker proposes a decision', toolKey: 'card.dispute_review', live: (S) => Object.values(S.disputes).filter((d) => d.status === 'pending_checker').map((d) => ({ id: d.id, label: `${d.id} · ${d.proposal?.decision === 'chargeback' ? 'raise chargeback' : 'decline'}`, href: d.exceptionId ? `/exceptions/${d.exceptionId}` : `/investigate?id=${d.txnId}`, amount: d.amount, since: d.proposal?.at })) },
  { id: 'card.chargeback', useCase: 'UC5', type: 'automated_approval', title: 'Chargeback outcome', description: 'Visa decides the chargeback; a win is credited through the refund file.', owner: 'Visa network via issuer processor (vendor)', roles: [], trigger: 'Chargeback raised', timing: 'Up to 180 days', toolKey: 'card.dispute_outcome', live: (S) => Object.values(S.disputes).filter((d) => d.status === 'chargeback_raised').map((d) => ({ id: d.id, label: `${d.id} · awaiting Visa`, href: d.exceptionId ? `/exceptions/${d.exceptionId}` : `/investigate?id=${d.txnId}`, amount: d.amount, since: d.decidedAt })) },
  // ------------------------------------------------------------------ UC6
  { id: 'uc6.limits', useCase: 'UC6', type: 'automated_approval', title: 'P2P limits and risk rules', description: 'Per-transaction and daily limits, recipient checks; suspicious transfers are held.', owner: 'Internal platform transfer service', roles: [], trigger: 'Customer sends money', toolKey: 'uc6.edge.limit', live: () => [] },
  { id: 'uc6.review', useCase: 'UC6', type: 'manual_approval', title: 'Held P2P transfer review', description: 'Compliance releases or rejects a transfer held by the risk rules.', owner: 'Compliance Officer', roles: ['compliance', 'head_ops'], cap: 'p2p.review', trigger: 'Transfer held for review', awaiting: true, toolKey: 'uc6.edge.suspicious', live: (S) => allTransactions(S).filter((t) => t.kind === 'p2p' && t.status === 'on_hold').map((t) => ({ id: t.id, label: `${t.id} · held for review`, href: `/investigate?id=${t.id}`, amount: t.amount, since: t.createdAt })) },
  { id: 'uc6.exceptions', useCase: 'UC6', type: 'manual_task', title: 'P2P breaks and reversals', description: 'Posting failures and reversal requests.', owner: 'Operations Maker', roles: ['ops_maker', 'head_ops'], cap: 'exception.work', trigger: 'Exception raised', toolKey: 'adm.exceptions', live: (S) => openExc(S, 'UC6') },
  // ------------------------------------------------------- operations / finance
  { id: 'ops.bank_confirm', useCase: 'OPS', type: 'scheduled_job', title: 'Bank movement confirmations', description: 'Account Transactions records confirm requested movements; only then is the bank mirror posted.', owner: 'Reconciliation job (internal)', roles: ['finance', 'ops_maker', 'head_ops'], cap: 'jobs.run', trigger: 'Intraday polling', timing: 'Intraday', awaiting: true, toolKey: 'ops.bank_unconfirmed', job: 'bank_confirmations', live: (S) => Object.values(S.movements).filter((m) => m.status === 'requested').map((m) => ({ id: m.id, label: `${m.id} · ${m.description}`, href: '/finance?tab=settlements', amount: m.amount })) },
  { id: 'ops.recon', useCase: 'OPS', type: 'scheduled_job', title: 'Daily reconciliations', description: 'Transaction matching, UC5 five-point match, bank mirror and safeguarding calculation.', owner: 'Finance & Reconciliation', roles: ['finance', 'head_ops'], cap: 'recon.run', trigger: 'Daily', timing: 'Daily', awaiting: true, toolKey: 'adm.recon.mirror', job: 'recon_daily', live: (S) => (S.reconRuns.length ? [] : [{ id: 'recon', label: 'No reconciliation run yet', href: '/finance' }]) },
  { id: 'ops.safeguarding_prepare', useCase: 'OPS', type: 'manual_task', title: 'Prepare the safeguarding review', description: 'Finance prepares the daily safeguarding position for checker sign-off.', owner: 'Finance & Reconciliation', roles: ['finance'], cap: 'safeguarding.prepare', trigger: 'Daily', timing: 'Daily', awaiting: true, toolKey: 'adm.recon.safeguarding', live: (S) => (S.safeguardingReviews.some((r) => r.status === 'pending_checker') ? [] : [{ id: 'sg', label: 'No review awaiting approval', href: '/finance?tab=safeguarding' }]) },
  { id: 'ops.safeguarding', useCase: 'OPS', type: 'manual_approval', title: 'Safeguarding review sign-off', description: 'Checker approves or rejects the prepared position (preparer cannot approve).', owner: 'Operations Checker / Head of Operations', roles: ['ops_checker', 'head_ops'], cap: 'safeguarding.approve', trigger: 'Review submitted', toolKey: 'adm.recon.safeguarding', live: (S) => S.safeguardingReviews.filter((r) => r.status === 'pending_checker').map((r) => ({ id: r.id, label: `${r.id} · prepared by ${r.preparedBy}`, href: '/finance?tab=safeguarding' })) },
  { id: 'ops.adjustments', useCase: 'OPS', type: 'manual_approval', title: 'Ledger adjustments, suspense releases and write-offs', description: 'Maker proposes, a different checker approves; only then does the ledger post.', owner: 'Operations Checker / Head of Operations', roles: ['ops_checker', 'head_ops'], cap: 'proposal.approve', trigger: 'Maker submits a proposal', toolKey: 'adm.mc.approve', live: (S) => pendingProposals(S, JOURNAL_KINDS) },
  // ------------------------------------------------------------- governance
  { id: 'gov.access', useCase: 'OPS', type: 'manual_approval', title: 'Access changes (roles and users)', description: 'Requested by a Platform Administrator, approved by a different approver.', owner: 'Head of Operations', roles: ['head_ops'], cap: 'rbac.approve', trigger: 'Access change requested', toolKey: 'adm.access', live: (S) => pendingProposals(S, ['access_change']) },
  { id: 'gov.branding', useCase: 'OPS', type: 'manual_approval', title: 'Branding changes', description: 'Fonts, colours and app names — applied to the admin panel on approval.', owner: 'Head of Operations', roles: ['head_ops'], cap: 'branding.approve', trigger: 'Branding change requested', toolKey: 'adm.branding', live: (S) => pendingProposals(S, ['branding_change']) },
  { id: 'gov.config', useCase: 'OPS', type: 'manual_approval', title: 'Business-rule changes', description: 'Fees, limits and assumptions awaiting client confirmation.', owner: 'Head of Operations', roles: ['head_ops'], cap: 'config.approve', trigger: 'Rule change requested', toolKey: 'adm.config', live: (S) => pendingProposals(S, ['config_change']) },
  { id: 'gov.deploy', useCase: 'OPS', type: 'manual_task', title: 'Deploy approved branding to the mobile app', description: 'Release the approved theme to the associated mobile app (or roll back).', owner: 'Platform Administrator', roles: ['platform_admin'], cap: 'mobile.deploy', trigger: 'Branding approved', toolKey: 'adm.branding', live: (S) => {
    const latest = S.branding.versions.at(-1);
    return latest && latest.id !== S.branding.mobileVersionId ? [{ id: latest.id, label: `Theme v${latest.version} approved — not yet live in the mobile app`, href: '/branding?tab=release', since: latest.approvedAt }] : [];
  } },
];

/** Commands a scheduled job would issue right now (one per due item). */
export function jobCommands(S: DemoState, job: JobId): Command[] {
  const fromAction = (ids: string[]) => {
    const out: Command[] = [];
    for (const t of allTransactions(S)) {
      const a = txnActions(S, t).find((x) => ids.includes(x.id));
      if (a) out.push(a.build(a.options?.[0]?.value ?? ''));
    }
    return out;
  };
  switch (job) {
    case 'uc1_settlement':
      return fromAction(['uc1-settle']);
    case 'uc3_refill':
      return fromAction(['uc3-refill']);
    case 'uc4_release':
      return fromAction(['uc4-release']);
    case 'uc5_t1':
      return fromAction(['uc5-t1']);
    case 'uc5_t2':
      return fromAction(['uc5-t2']);
    case 'uc5_route':
      return fromAction(['uc5-route']);
    case 'uc5_refunds':
      return fromAction(['uc5r-merchant', 'uc5r-file', 'uc5r-land']);
    case 'bank_confirmations':
      return Object.values(S.movements)
        .filter((m) => m.status === 'requested')
        .map((m) => ({ type: 'BANK_MOVEMENT_CONFIRM', movementId: m.id, late: true }) as Command);
    case 'recon_daily':
      return (['transactions', 'uc5', 'bank_mirror', 'safeguarding'] as const).map((kind) => ({ type: 'RECON_RUN', kind }) as Command);
    default:
      return [];
  }
}
