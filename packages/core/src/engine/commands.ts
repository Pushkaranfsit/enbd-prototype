import type { DemoConfig } from '../config/business';
import type { Actor, AtmLocation, CardBlockReason, CardStatus, DisputeReason, JournalLine, Minor, ProposalKind, TokenWallet } from './types';

/* Simulation outcome selectors. Each value maps to a documented edge case. */
export type UC1Scenario =
  | 'success'
  | 'declined'
  | '3ds_failed'
  | '3ds_cancelled'
  | 'capture_pending'
  | 'capture_failed'
  | 'timeout'
  | 'credit_missing';
export type UC1SettlementScenario = 'normal' | 'missing' | 'mismatch' | 'op_topup_missing' | 'duplicate_report';
export type UC2Scenario = 'normal' | 'credit_missing' | 'late' | 'sweep_unconfirmed' | 'amount_mismatch';
export type UC3Scenario = 'success' | 'rejected' | 'timeout' | 'accepted_unconfirmed' | 'fee_mismatch';
export type UC4EarnScenario = 'normal' | 'not_eligible' | 'calc_mismatch';
export type UC4ReleaseScenario = 'normal' | 'credit_failed' | 'operational_low';
export type UC5AuthScenario = 'approved' | 'declined' | 'timeout' | 'duplicate_notification';
export type UC5FileScenario = 'normal' | 'missing' | 'amount_differs';
export type UC5RouteScenario = 'normal' | 'fab_missing' | 'fab_late' | 'fab_duplicate' | 'misrouted';
export type UC5RefundScenario = 'normal' | 'no_match' | 'larger' | 'duplicate';
export type UC5RefundSettleScenario = 'normal' | 'fab_missing' | 'interchange_mismatch';
export type UC6Scenario = 'success' | 'timeout' | 'post_failure' | 'suspicious';

export interface SeedCustomer {
  id: string;
  name: string;
  mobile: string;
  email: string;
  walletId?: string;
  viban?: string;
  uaePass: 'not_started' | 'verified' | 'failed';
  aml: 'not_started' | 'pending' | 'cleared' | 'manual_review' | 'rejected';
  approval: 'not_started' | 'pending' | 'approved' | 'rejected' | 'under_review';
  restrictions?: string[];
  walletStatus?: 'active' | 'restricted' | 'inactive' | 'closed';
  vibanStatus?: 'active' | 'inactive' | 'closed';
  canReceive?: boolean;
  opening?: Minor;
  card?: { id: string; last4: string; expiry: string; tokens?: TokenWallet[]; physical?: 'ordered' | 'dispatched' | 'delivered' | 'activated'; status?: CardStatus };
  fundingCards?: Array<{ id: string; label: string; last4: string; scheme: string }>;
  beneficiaries?: Array<{ id: string; name: string; iban: string; bankName: string; screening: 'pending' | 'cleared' | 'rejected'; coolingOffComplete: boolean }>;
  createdAt: string;
}

export type Command =
  | { type: 'SEED_SETUP'; customers: SeedCustomer[]; bankOpening: Record<string, Minor> }
  | { type: 'CUSTOMER_REGISTER'; name: string; mobile: string; email: string }
  | { type: 'UAEPASS_START'; customerId: string }
  | { type: 'UAEPASS_RESULT'; customerId: string; outcome: 'verified' | 'failed' | 'cancelled' }
  | { type: 'AML_RESULT'; customerId: string; outcome: 'pending' | 'cleared' | 'manual_review' | 'rejected'; note?: string }
  | { type: 'WALLET_CREATE'; customerId: string }
  | { type: 'KYC_DECISION'; customerId: string; decision: 'approve' | 'reject' | 'review'; note?: string }
  | { type: 'WALLET_UPDATE'; walletId: string; status?: 'active' | 'restricted' | 'inactive' | 'closed'; canReceive?: boolean; vibanStatus?: 'active' | 'inactive' | 'closed' }
  // UC1
  | { type: 'UC1_TOPUP'; walletId: string; amount: Minor; fundingCardId: string; scenario: UC1Scenario; idempotencyKey: string }
  | { type: 'UC1_CAPTURE_RESULT'; txnId: string; result: 'captured' | 'failed' }
  | { type: 'UC1_STATUS_QUERY'; txnId: string; result: 'captured' | 'not_captured' }
  | { type: 'UC1_WEBHOOK_REPLAY'; txnId: string }
  | { type: 'UC1_ACQUIRER_SETTLEMENT'; txnId: string; scenario: UC1SettlementScenario }
  | { type: 'UC1_CHARGEBACK'; txnId: string }
  // UC2
  | { type: 'UC2_INCOMING_CREDIT'; viban: string; amount: Minor; currency: string; reference?: string; senderName: string; senderIban: string; notificationId: string; scenario: UC2Scenario; walletHint?: string }
  | { type: 'UC2_NOTIFICATION_REPLAY'; txnId: string }
  // UC3
  | { type: 'UC3_ADD_BENEFICIARY'; customerId: string; name: string; iban: string; bankName: string; screening: 'pending' | 'cleared' | 'rejected' }
  | { type: 'UC3_BENEFICIARY_UPDATE'; beneficiaryId: string; screening?: 'pending' | 'cleared' | 'rejected'; coolingOffComplete?: boolean }
  | { type: 'UC3_TRANSFER'; walletId: string; beneficiaryId: string; amount: Minor; purpose?: string; scenario: UC3Scenario; idempotencyKey: string }
  | { type: 'UC3_STATUS_QUERY'; txnId: string; result: 'completed' | 'rejected' }
  | { type: 'UC3_SAFEGUARD_REFILL'; txnId: string }
  | { type: 'UC3_RETURN'; txnId: string }
  // UC4
  | { type: 'UC4_EARN'; walletId: string; merchant: string; purchaseAmount: Minor; purchaseRef: string; purchaseTxnId?: string; scenario: UC4EarnScenario; idempotencyKey: string }
  | { type: 'UC4_RELEASE'; txnId: string; scenario: UC4ReleaseScenario }
  | { type: 'UC4_PURCHASE_REFUNDED'; txnId: string; refundAmount: Minor; /** Simulation only: treat the wallet as holding this much (funds already spent). */ assumeAvailable?: Minor }
  // UC5
  | { type: 'CARD_UPDATE'; cardId: string; status?: 'active' | 'frozen'; controls?: Partial<{ online: boolean; international: boolean; contactless: boolean; atm: boolean }> }
  // Card servicing (issuer processor — vendor)
  | { type: 'CARD_PIN_SET'; cardId: string }
  | { type: 'CARD_TOKENIZE'; cardId: string; wallet: TokenWallet }
  | { type: 'CARD_BLOCK'; cardId: string; reason: CardBlockReason; replace: boolean; byStaff?: boolean }
  | { type: 'CARD_REPLACE'; cardId: string }
  | { type: 'CARD_PHYSICAL_ORDER'; cardId: string; deliverTo: string }
  | { type: 'CARD_PHYSICAL_STATUS'; cardId: string; status: 'dispatched' | 'delivered' }
  | { type: 'CARD_PHYSICAL_ACTIVATE'; cardId: string }
  | { type: 'CARD_ATM_BALANCE'; cardId: string; location: AtmLocation }
  | { type: 'DISPUTE_RAISE'; txnId: string; reason: DisputeReason; details?: string }
  | { type: 'DISPUTE_PROPOSE'; disputeId: string; decision: 'chargeback' | 'decline'; note: string }
  | { type: 'DISPUTE_DECIDE'; disputeId: string; approve: boolean; comment: string }
  | { type: 'DISPUTE_OUTCOME'; disputeId: string; outcome: 'won' | 'lost' }
  | { type: 'UC5_AUTHORIZE'; walletId: string; cardId: string; merchant: string; merchantCountry: string; mcc: string; channel: 'in_store' | 'online' | 'atm'; originalAmount: Minor; originalCurrency: string; amount: Minor; scenario: UC5AuthScenario; authId: string; linkCashback?: boolean; atmLocation?: AtmLocation; wallet?: TokenWallet }
  | { type: 'UC5_AUTH_RESOLVE'; txnId: string; result: 'approved' | 'declined' }
  | { type: 'UC5_AUTH_REPLAY'; txnId: string }
  | { type: 'UC5_HOLD_RELEASE'; txnId: string; reason: 'expiry' | 'reversal' }
  | { type: 'UC5_VISA_SETTLEMENT'; txnId: string }
  | { type: 'UC5_SETTLEMENT_FILE'; txnId: string; scenario: UC5FileScenario; settledAmount?: Minor }
  | { type: 'UC5_ROUTE'; txnId: string; scenario: UC5RouteScenario }
  | { type: 'UC5_REFUND_REQUEST'; purchaseTxnId?: string; walletId: string; amount: Minor; merchant?: string; scenario: UC5RefundScenario }
  | { type: 'UC5_REFUND_MERCHANT'; txnId: string }
  | { type: 'UC5_REFUND_FILE'; txnId: string }
  | { type: 'UC5_REFUND_SETTLE'; txnId: string; scenario: UC5RefundSettleScenario }
  | { type: 'UC5_VISA_FEES'; period: string; amount: Minor }
  // UC6
  | { type: 'UC6_P2P'; fromWalletId: string; toWalletId: string; amount: Minor; note?: string; scenario: UC6Scenario; idempotencyKey: string; via?: 'mobile' | 'qr' }
  | { type: 'UC6_CONCURRENT'; fromWalletId: string; legs: Array<{ toWalletId: string; amount: Minor }> }
  | { type: 'UC6_STATUS_QUERY'; txnId: string; result: 'posted' | 'not_posted' }
  | { type: 'UC6_REVIEW'; txnId: string; decision: 'release' | 'reject' }
  | { type: 'UC6_REVERSE'; txnId: string; reason: string }
  // Bank, operations, controls
  | { type: 'BANK_MOVEMENT_CONFIRM'; movementId: string; late?: boolean }
  | { type: 'BANK_MOVEMENT_FAIL'; movementId: string; reason: string }
  | { type: 'BANK_RECORD_INJECT'; account: string; amount: Minor; reference: string; description: string }
  | { type: 'EXCEPTION_ACTION'; exceptionId: string; action: 'investigate' | 'escalate' | 'resolve' | 'retry_status_query' | 'match'; note?: string; result?: string }
  | { type: 'PROPOSAL_SAVE'; proposalId?: string; exceptionId?: string; kind: ProposalKind; title: string; amount: Minor; reason: string; evidence: string; refs: string[]; lines: JournalLine[]; followUp?: string; target?: Record<string, string | undefined>; submit: boolean }
  | { type: 'PROPOSAL_DECIDE'; proposalId: string; decision: 'approve' | 'reject'; comment: string }
  | { type: 'RECON_RUN'; kind: 'transactions' | 'uc5' | 'bank_mirror' | 'safeguarding' }
  | { type: 'SAFEGUARDING_REVIEW'; reviewId?: string; action: 'prepare' | 'submit' | 'approve' | 'reject'; comment?: string }
  | { type: 'CONFIG_UPDATE'; patch: Partial<DemoConfig> }
  // Admin governance (maker-checker change requests, branding release, data protection)
  | { type: 'CHANGE_REQUEST'; kind: 'access_change' | 'branding_change' | 'config_change'; title: string; reason: string; payload: string }
  | { type: 'MOBILE_DEPLOY'; versionId: string; note?: string }
  | { type: 'PII_REVEAL'; entity: 'Customer' | 'Wallet' | 'Transaction' | 'Beneficiary'; entityId: string; reason: string }
  | { type: 'RECORD_LOOKUP'; query: string; found?: string }
  | { type: 'SUPPORT_REQUEST'; category: string; subject: string; message: string; page: string };

export type CommandType = Command['type'];

export interface DemoEvent {
  id: string;
  /** Wall-clock time the event was simulated (ISO). Seed events use fixed times. */
  at: string;
  /** Reset epoch the event belongs to (newest epoch wins when merging). */
  epoch: string;
  actor: Actor;
  cmd: Command;
}
