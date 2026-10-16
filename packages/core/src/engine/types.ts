import type { Classification, DemoConfig } from '../config/business';

/** Amounts are integer minor units (fils) to avoid floating-point errors. */
export type Minor = number;

export type Surface = 'mobile' | 'admin' | 'system' | 'seed';
/** Admin (desktop) staff roles — permissions live in the editable RBAC state. */
export type AdminRoleId = 'ops_maker' | 'ops_checker' | 'compliance' | 'finance' | 'support' | 'auditor' | 'platform_admin' | 'head_ops';
export type ActorRole = AdminRoleId | 'customer' | 'presenter' | 'system' | 'external';

/** Admin panel modules (navigation tabs). */
export type ModuleId = 'dashboard' | 'exceptions' | 'work' | 'investigate' | 'finance' | 'audit' | 'access' | 'branding' | 'integrations';

/** Individual tasks a role may perform. Enforced by the engine, not only by the UI. */
export type CapId =
  | 'exception.work'
  | 'proposal.create'
  | 'proposal.approve'
  | 'kyc.decide'
  | 'account.restrict'
  | 'p2p.review'
  | 'pii.reveal'
  | 'recon.run'
  | 'safeguarding.prepare'
  | 'safeguarding.approve'
  | 'jobs.run'
  | 'config.change'
  | 'config.approve'
  | 'branding.edit'
  | 'branding.approve'
  | 'mobile.deploy'
  | 'rbac.manage'
  | 'rbac.approve'
  | 'support.contact'
  | 'card.service'
  | 'dispute.review'
  | 'dispute.approve';

export interface RoleDef {
  id: AdminRoleId;
  name: string;
  description: string;
  modules: ModuleId[];
  caps: CapId[];
}

export interface StaffUser {
  id: string;
  name: string;
  title: string;
  roleId: AdminRoleId;
  active: boolean;
}

export interface RbacState {
  roles: Record<AdminRoleId, RoleDef>;
  users: Record<string, StaffUser>;
}

/** White-label theme applied at runtime to the admin panel and (after deployment) the mobile app. */
export interface BrandTheme {
  mobileAppName: string;
  adminAppName: string;
  colors: { primary: string; accent: string; teal: string; navy: string; soft: string };
  fontKey: string;
}

export interface BrandVersion {
  id: string;
  version: number;
  theme: BrandTheme;
  approvedAt: string;
  maker: string;
  checker: string;
  proposalId?: string;
  note: string;
}

export interface MobileDeployment {
  id: string;
  versionId: string;
  version: number;
  at: string;
  by: string;
  kind: 'deploy' | 'rollback' | 'initial';
  status: 'live' | 'superseded';
  steps: Array<{ label: string; detail: string }>;
  note: string;
}

export interface BrandingState {
  versions: BrandVersion[];
  /** Version applied to the admin panel (immediately on approval). */
  adminVersionId: string;
  /** Version live in the associated mobile app (only after a deployment). */
  mobileVersionId: string;
  deployments: MobileDeployment[];
}

export interface SupportRequest {
  id: string;
  at: string;
  by: string;
  role: string;
  category: string;
  subject: string;
  message: string;
  page: string;
  status: 'submitted';
}

export interface Actor {
  id: string;
  name: string;
  role: ActorRole;
  surface: Surface;
}

export type UseCase = 'ONB' | 'UC1' | 'UC2' | 'UC3' | 'UC4' | 'UC5' | 'UC6' | 'OPS' | 'ADJ';

export type TxKind =
  | 'card_topup'
  | 'viban_topup'
  | 'external_transfer'
  | 'cashback'
  | 'visa_purchase'
  | 'visa_refund'
  | 'p2p'
  | 'visa_fee'
  | 'adjustment'
  | 'bank_charge'
  | 'card_fee';

export type TxStatus =
  | 'initiated'
  | 'pending'
  | 'authorized'
  | 'completed'
  | 'settled'
  | 'failed'
  | 'declined'
  | 'cancelled'
  | 'unknown'
  | 'reversed'
  | 'returned'
  | 'on_hold'
  | 'needs_investigation'
  | 'refund_processing'
  | 'clawed_back'
  | 'in_suspense';

export type StepStatus = 'done' | 'current' | 'upcoming' | 'failed' | 'skipped' | 'warning';

export interface TimelineStep {
  key: string;
  label: string;
  /** Client timing label, e.g. "T+0", "T+1", "T+2", "T+5 (example)". */
  tday: string;
  /** Offset in days from the transaction's business date T (null when not date-bound). */
  offset: number | null;
  status: StepStatus;
  at?: string;
  note?: string;
  awaiting?: boolean;
  /** True when the step involves a real bank movement in the client process. */
  bank?: boolean;
}

export interface StatusHistoryEntry {
  at: string;
  status: TxStatus;
  customerStatus: string;
  note: string;
  actor: string;
}

export interface SettlementInfo {
  code: 'na' | 'waiting' | 'in_progress' | 'settled' | 'overdue' | 'failed' | 'partial';
  label: string;
}

export interface Transaction {
  id: string;
  useCase: UseCase;
  kind: TxKind;
  title: string;
  walletId?: string;
  customerId?: string;
  counterpartyWalletId?: string;
  amount: Minor;
  fee: Minor;
  currency: string;
  status: TxStatus;
  customerStatus: string;
  settlement: SettlementInfo;
  reconStatus: 'not_due' | 'matched' | 'timing' | 'unmatched' | 'exception';
  businessDate: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
  externalRefs: Array<{ label: string; value: string }>;
  meta: Record<string, string | number | boolean | undefined>;
  steps: TimelineStep[];
  history: StatusHistoryEntry[];
  exceptionIds: string[];
  /** Visible notes for the presenter (e.g. "Duplicate webhook ignored"). */
  notes: string[];
  awaiting: boolean;
  direction: 'in' | 'out' | 'none';
}

export interface JournalLine {
  account: string;
  /** Sub-ledger (e.g. wallet ID for 2100 Customer wallets). */
  sub?: string;
  debit: Minor;
  credit: Minor;
  memo?: string;
}

export interface Journal {
  id: string;
  eventId: string;
  txnId?: string;
  type: 'standard' | 'reversal' | 'adjustment' | 'opening';
  stepKey?: string;
  description: string;
  postedAt: string;
  businessDate: string;
  currency: string;
  lines: JournalLine[];
  ref: string;
  reversalOf?: string;
  adjustmentRef?: string;
  bankMovementId?: string;
  awaiting?: boolean;
}

export interface Hold {
  id: string;
  walletId: string;
  txnId: string;
  amount: Minor;
  currency: string;
  kind: 'card_authorization' | 'p2p_review';
  status: 'active' | 'released' | 'converted' | 'expired';
  createdAt: string;
  closedAt?: string;
  note?: string;
}

export interface PendingPosting {
  id: string;
  txnId?: string;
  stepKey?: string;
  description: string;
  currency: string;
  lines: JournalLine[];
  createdAt: string;
  status: 'awaiting_confirmation' | 'posted' | 'cancelled';
  journalId?: string;
  bankMovementId?: string;
  awaiting?: boolean;
}

export interface BankAccountDef {
  code: string;
  key:
    | 'safeguard'
    | 'prefund'
    | 'collection'
    | 'viban_pool'
    | 'operational'
    | 'visa_settlement'
    | 'fab_settlement'
    | 'international';
  name: string;
  heldAt: string;
  role: string;
  identity: string;
  dataSource: string;
  dataSourceConfirmed: boolean;
  notes: string[];
}

export interface BankRecord {
  id: string;
  account: string;
  at: string;
  businessDate: string;
  /** Signed: positive = money into the account, negative = money out. */
  amount: Minor;
  currency: string;
  reference: string;
  description: string;
  source: string;
  movementId?: string;
  flags: string[];
}

export interface BankMovement {
  id: string;
  txnId?: string;
  stepKey?: string;
  from: string;
  to: string;
  amount: Minor;
  currency: string;
  timing: string;
  businessDate: string;
  description: string;
  clientQuote?: string;
  status: 'requested' | 'confirmed' | 'failed';
  requestedAt: string;
  confirmedAt?: string;
  failedReason?: string;
  bankRecordIds: string[];
  journalId?: string;
  pendingId?: string;
  lines: JournalLine[];
  awaiting?: boolean;
  late?: boolean;
  history: Array<{ at: string; note: string }>;
}

export type ExternalRecordType =
  | 'gateway_capture'
  | 'gateway_webhook'
  | 'acquirer_settlement'
  | 'credit_notification'
  | 'transfer_status'
  | 'issuer_authorization'
  | 'visa_settlement_file'
  | 'visa_refund_file'
  | 'fab_record';

export interface ExternalRecord {
  id: string;
  type: ExternalRecordType;
  source: string;
  txnId?: string;
  reference: string;
  amount: Minor;
  currency: string;
  receivedAt: string;
  businessDate: string;
  fileName?: string;
  status: 'processed' | 'ignored_duplicate' | 'mismatch' | 'unmatched' | 'late';
  details: Record<string, string | number>;
  duplicateOf?: string;
}

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type ExceptionStatus = 'open' | 'investigating' | 'escalated' | 'pending_approval' | 'resolved';

export interface ExceptionItem {
  id: string;
  type: string;
  title: string;
  useCase: UseCase;
  severity: Severity;
  amount: Minor;
  currency: string;
  reference: string;
  createdAt: string;
  businessDate: string;
  txnId?: string;
  account?: string;
  likelyCause: string;
  recommendedAction: string;
  owner?: string;
  status: ExceptionStatus;
  evidence: string[];
  history: Array<{ at: string; actor: string; action: string; note: string }>;
  moneyImpact: boolean;
  toolKey: string;
  awaiting: boolean;
  proposalIds: string[];
  resolution?: string;
  data: Record<string, string | number | undefined>;
}

export type ProposalKind = 'adjustment' | 'suspense_release' | 'write_off' | 'access_change' | 'branding_change' | 'config_change';
export type ProposalStatus = 'draft' | 'pending_checker' | 'approved' | 'rejected' | 'resubmitted';

export interface Proposal {
  id: string;
  exceptionId?: string;
  kind: ProposalKind;
  title: string;
  amount: Minor;
  currency: string;
  reason: string;
  evidence: string;
  refs: string[];
  lines: JournalLine[];
  followUp?: string;
  target: Record<string, string | undefined>;
  status: ProposalStatus;
  maker: { id: string; name: string };
  checker?: { id: string; name: string };
  createdAt: string;
  submittedAt?: string;
  decidedAt?: string;
  comments: Array<{ at: string; by: string; role: string; text: string }>;
  history: Array<{ at: string; by: string; status: ProposalStatus; note: string }>;
  version: number;
  journalIds: string[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  actorRole: ActorRole;
  surface: Surface;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  eventId: string;
}

export interface Notification {
  id: string;
  customerId: string;
  at: string;
  title: string;
  body: string;
  txnId?: string;
}

export interface ReconRun {
  id: string;
  kind: 'transactions' | 'uc5' | 'bank_mirror' | 'safeguarding';
  at: string;
  actor: string;
  summary: string;
  issues: number;
}

export interface SafeguardingReview {
  id: string;
  businessDate: string;
  status: 'draft' | 'pending_checker' | 'approved' | 'rejected';
  preparedBy: string;
  preparedById: string;
  approvedBy?: string;
  snapshot: { requirement: Minor; eligible: Minor; difference: Minor };
  history: Array<{ at: string; by: string; action: string; comment: string }>;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  email: string;
  createdAt: string;
  uaePass: { status: 'not_started' | 'in_progress' | 'verified' | 'failed' | 'cancelled'; ref?: string; at?: string };
  aml: { status: 'not_started' | 'pending' | 'cleared' | 'manual_review' | 'rejected'; ref?: string; at?: string; note?: string };
  approval: { status: 'not_started' | 'pending' | 'approved' | 'rejected' | 'under_review'; by?: string; at?: string; note?: string };
  restrictions: string[];
  walletId?: string;
  segment: string;
}

export interface Wallet {
  id: string;
  customerId: string;
  viban: string;
  vibanStatus: 'active' | 'inactive' | 'closed';
  status: 'active' | 'restricted' | 'inactive' | 'closed';
  canReceive: boolean;
  currency: string;
  createdAt: string;
}

export type CardStatus = 'active' | 'frozen' | 'blocked';
export type CardBlockReason = 'lost' | 'stolen' | 'damaged' | 'suspected_fraud' | 'other';
export type TokenWallet = 'apple_pay' | 'google_pay' | 'samsung_pay';
export type AtmLocation = 'own' | 'uae' | 'gcc' | 'intl';

export interface CardToken {
  wallet: TokenWallet;
  tokenRef: string;
  addedAt: string;
}

/** Physical card order — produced and delivered by the issuer processor's card bureau (vendor, to be confirmed). */
export interface PhysicalCardOrder {
  ref: string;
  status: 'ordered' | 'dispatched' | 'delivered' | 'activated';
  orderedAt: string;
  updatedAt: string;
  fee: Minor;
  feeTxnId?: string;
  replacement: boolean;
  deliverTo: string;
}

export interface Card {
  id: string;
  walletId: string;
  last4: string;
  holder: string;
  expiry: string;
  status: CardStatus;
  blockReason?: CardBlockReason;
  blockedAt?: string;
  /** New card issued after a block (block and replace). */
  replacedById?: string;
  replacesId?: string;
  /** The PIN itself is never stored by the platform — it is set at the issuer processor (PCI). */
  pinSet: boolean;
  pinChangedAt?: string;
  tokens: CardToken[];
  physical?: PhysicalCardOrder;
  controls: { online: boolean; international: boolean; contactless: boolean; atm: boolean };
  createdAt: string;
}

export type DisputeReason = 'not_recognised' | 'not_received' | 'charged_twice' | 'wrong_amount' | 'refund_not_received' | 'other';
export type DisputeStatus = 'submitted' | 'pending_checker' | 'chargeback_raised' | 'declined' | 'won' | 'lost';

/** Card transaction dispute (customer raises in the app within the dispute window). */
export interface Dispute {
  id: string;
  txnId: string;
  walletId: string;
  customerId: string;
  cardId?: string;
  amount: Minor;
  currency: string;
  reason: DisputeReason;
  details?: string;
  raisedAt: string;
  status: DisputeStatus;
  proposal?: { decision: 'chargeback' | 'decline'; note: string; by: string; byId: string; at: string };
  decidedBy?: string;
  decidedAt?: string;
  refundTxnId?: string;
  exceptionId?: string;
  history: Array<{ at: string; by: string; action: string; note: string }>;
}

export interface FundingCard {
  id: string;
  customerId: string;
  label: string;
  last4: string;
  scheme: string;
}

export interface Beneficiary {
  id: string;
  customerId: string;
  name: string;
  iban: string;
  bankName: string;
  screening: 'pending' | 'cleared' | 'rejected';
  addedAt: string;
  coolingOffUntil: string;
  coolingOffComplete: boolean;
}

export interface CommandResult {
  ok: boolean;
  txnId?: string;
  entityId?: string;
  message?: string;
  duplicate?: boolean;
}

export interface DemoState {
  config: DemoConfig;
  customers: Record<string, Customer>;
  wallets: Record<string, Wallet>;
  cards: Record<string, Card>;
  disputes: Record<string, Dispute>;
  fundingCards: Record<string, FundingCard>;
  beneficiaries: Record<string, Beneficiary>;
  transactions: Record<string, Transaction>;
  txnOrder: string[];
  journals: Journal[];
  holds: Hold[];
  pending: PendingPosting[];
  bankRecords: BankRecord[];
  movements: Record<string, BankMovement>;
  external: ExternalRecord[];
  exceptions: Record<string, ExceptionItem>;
  proposals: Record<string, Proposal>;
  audit: AuditEntry[];
  notifications: Notification[];
  reconRuns: ReconRun[];
  safeguardingReviews: SafeguardingReview[];
  rbac: RbacState;
  branding: BrandingState;
  supportRequests: SupportRequest[];
  idempotency: Record<string, string>;
  processedMessages: Record<string, string>;
  results: Record<string, CommandResult>;
  /** Running ledger balances keyed "code" and "code:sub", signed debit − credit. */
  acct: Record<string, Minor>;
  /** Running bank-reported balances keyed by account code, signed (+ = funds held). */
  bankBal: Record<string, Minor>;
  lastEventAt: string;
  eventCount: number;
}

export type { Classification };
