/**
 * BUSINESS CONFIGURATION (independent of branding)
 * ------------------------------------------------
 * Partner banks that genuinely hold the accounts in the client safeguarding
 * process, implementation-status classifications and the configurable business
 * rules. Items marked `awaiting: true` are "Business rule awaiting client
 * confirmation" and are editable in Admin › Configuration.
 */

export const partnerBank = {
  /** Bank holding Safeguard, Pre-fund, Collection, VIBAN Pool, Operational and Visa Settlement. */
  name: 'Emirates NBD',
  short: 'ENBD',
};

export const domesticSettlementBank = {
  /** Holder of the FAB Settlement Account (client safeguarding document, section 2.1). */
  name: 'FAB',
  short: 'FAB',
};

/** Replaces {bank}, {bankFull} and {fab} tokens in catalog text. */
export function fillTokens(text: string): string {
  return text
    .replace(/\{bankFull\}/g, partnerBank.name)
    .replace(/\{bank\}/g, partnerBank.short)
    .replace(/\{fab\}/g, domesticSettlementBank.short);
}

export type Classification =
  | 'confirmed'
  | 'existing_api_pending'
  | 'proposed_vendor'
  | 'internal_service'
  | 'awaiting_client'
  | 'illustrative';

export const CLASSIFICATION_LABEL: Record<Classification, string> = {
  confirmed: 'Confirmed in client documentation',
  existing_api_pending: 'Existing external API — integration pending',
  proposed_vendor: 'Proposed vendor integration',
  internal_service: 'Internal platform service to be developed',
  awaiting_client: 'Business rule awaiting client confirmation',
  illustrative: 'Illustrative simulation only',
};

export const AWAITING = 'Business rule awaiting client confirmation';
export const REQUIRES_CONFIRMATION = 'requires confirmation';
export const NO_BANK_MOVEMENT = 'No external bank movement — internal ledger transaction only.';
export const NO_SAFEGUARD_MOVEMENT = 'No money movement from Safeguard until settlement.';

export interface DemoConfig {
  currency: string;
  locale: string;
  /** Accounts counted as safeguarded funds. Default: Safeguard only. (awaiting) */
  safeguardingAccounts: string[];
  /** Pending liability accounts added to the safeguarding requirement. (awaiting) */
  safeguardingPendingLiabilities: string[];
  /** Illustrative MDR used by the simulated acquirer. */
  mdrRatePct: number;
  /** UC1: Operational covers the Pre-fund gap (MDR) at T+1. (awaiting) */
  operationalCoversMdrGap: boolean;
  /** UC3 fee (minor units). Name "Transfer fee (name to be confirmed)". (awaiting) */
  transferFee: number;
  transferFeeName: string;
  beneficiaryScreeningRequired: boolean;
  coolingOffHours: number;
  /** UC4 pending state before the qualifying purchase settles. (awaiting) */
  cashbackPendingEnabled: boolean;
  cashbackRatePct: number;
  cashbackMinPurchase: number;
  /** UC6 limits / fee / reversal / review threshold. (awaiting) */
  p2pPerTxnLimit: number;
  p2pDailyLimit: number;
  p2pFee: number;
  p2pReversalWindowHours: number;
  p2pReviewThreshold: number;
  /** UC5 illustrative interchange rate used for revenue and refund returns. */
  interchangeRatePct: number;
  /** UC5 rule distinguishing domestic and international transactions. (awaiting) */
  domesticRule: 'merchant_country_ae' | 'merchant_country_ae_and_aed';
  /** UC5 whether the FAB Settlement Account is client-owned (changes the domestic journal). (awaiting) */
  fabClientOwned: boolean;
  settlementCurrency: string;
  refundCurrency: string;
  holdExpiryDays: number;
  topupMin: number;
  topupMax: number;
  /** Card limits per transaction / day / month. Reference values from a UAE bank wallet card. (awaiting) */
  cardLimitPerTxn: number;
  cardLimitDaily: number;
  cardLimitMonthly: number;
  /** Card fees (minor units). Reference values from a UAE bank wallet card. (awaiting) */
  physicalCardFee: number;
  cardReplacementFee: number;
  atmFeeOwn: number;
  atmFeeUae: number;
  atmFeeGcc: number;
  atmFeeIntl: number;
  atmBalanceFeeOwn: number;
  atmBalanceFeeUae: number;
  atmBalanceFeeAbroad: number;
  falseChargebackFee: number;
  /** Days after the transaction date in which a customer may raise a dispute. (awaiting) */
  disputeWindowDays: number;
}

export const DEFAULT_CONFIG: DemoConfig = {
  currency: 'AED',
  locale: 'en-AE',
  safeguardingAccounts: ['1100'],
  safeguardingPendingLiabilities: ['2110'],
  mdrRatePct: 2,
  operationalCoversMdrGap: true,
  transferFee: 500,
  transferFeeName: 'Transfer fee (name to be confirmed)',
  beneficiaryScreeningRequired: true,
  coolingOffHours: 24,
  cashbackPendingEnabled: true,
  cashbackRatePct: 1,
  cashbackMinPurchase: 5000,
  p2pPerTxnLimit: 500000,
  p2pDailyLimit: 1000000,
  p2pFee: 0,
  p2pReversalWindowHours: 24,
  p2pReviewThreshold: 300000,
  interchangeRatePct: 0.5,
  domesticRule: 'merchant_country_ae',
  fabClientOwned: true,
  settlementCurrency: 'AED',
  refundCurrency: 'AED',
  holdExpiryDays: 7,
  topupMin: 1000,
  topupMax: 2000000,
  cardLimitPerTxn: 1000000,
  cardLimitDaily: 2500000,
  cardLimitMonthly: 2500000,
  physicalCardFee: 2500,
  cardReplacementFee: 2500,
  atmFeeOwn: 0,
  atmFeeUae: 200,
  atmFeeGcc: 600,
  atmFeeIntl: 2000,
  atmBalanceFeeOwn: 0,
  atmBalanceFeeUae: 100,
  atmBalanceFeeAbroad: 300,
  falseChargebackFee: 10000,
  disputeWindowDays: 90,
};

/** Metadata used by Admin › Configuration to label and edit each rule. */
export const CONFIG_META: Array<{
  key: keyof DemoConfig;
  label: string;
  group: string;
  awaiting: boolean;
  kind: 'money' | 'percent' | 'number' | 'boolean' | 'text' | 'select' | 'accounts';
  help: string;
  options?: Array<{ value: string; label: string }>;
}> = [
  { key: 'safeguardingAccounts', label: 'Accounts counted as safeguarded funds', group: 'Safeguarding', awaiting: true, kind: 'accounts', help: 'Default: Safeguard account only. Never count every account as safeguarded.' },
  { key: 'safeguardingPendingLiabilities', label: 'Pending liabilities added to the requirement', group: 'Safeguarding', awaiting: true, kind: 'accounts', help: 'Which pending ledger balances are treated as customer liabilities for safeguarding.' },
  { key: 'mdrRatePct', label: 'Illustrative acquirer MDR (%)', group: 'UC1 Card top-up', awaiting: false, kind: 'percent', help: 'Illustrative simulation only. Actual MDR comes from the acquirer agreement.' },
  { key: 'operationalCoversMdrGap', label: 'Operational covers the Pre-fund gap (MDR) at T+1', group: 'UC1 Card top-up', awaiting: true, kind: 'boolean', help: 'Current assumption: Operational → Pre-fund for the MDR amount after acquirer settlement.' },
  { key: 'transferFee', label: 'Transfer fee (name to be confirmed)', group: 'UC3 External transfer', awaiting: true, kind: 'money', help: 'The client document refers to this fee as "Tabby fees". Displayed name pending confirmation.' },
  { key: 'beneficiaryScreeningRequired', label: 'Beneficiary screening required', group: 'UC3 External transfer', awaiting: true, kind: 'boolean', help: 'Apply screening before the first transfer to a new beneficiary.' },
  { key: 'coolingOffHours', label: 'Cooling-off period for new beneficiaries (hours)', group: 'UC3 External transfer', awaiting: true, kind: 'number', help: 'Transfers to a new beneficiary are blocked until the period has elapsed.' },
  { key: 'cashbackPendingEnabled', label: 'Cashback pending until purchase settles', group: 'UC4 Cashback', awaiting: true, kind: 'boolean', help: 'When off, cashback is granted directly (confirmed T+0 grant).' },
  { key: 'cashbackRatePct', label: 'Illustrative cashback rate (%)', group: 'UC4 Cashback', awaiting: false, kind: 'percent', help: 'Illustrative simulation only.' },
  { key: 'cashbackMinPurchase', label: 'Minimum qualifying purchase', group: 'UC4 Cashback', awaiting: false, kind: 'money', help: 'Illustrative eligibility rule.' },
  { key: 'domesticRule', label: 'Domestic vs international rule', group: 'UC5 Visa', awaiting: true, kind: 'select', help: 'Rule for distinguishing domestic and international transactions.', options: [
    { value: 'merchant_country_ae', label: 'Merchant country = AE' },
    { value: 'merchant_country_ae_and_aed', label: 'Merchant country = AE and original currency = AED' },
  ] },
  { key: 'fabClientOwned', label: 'FAB Settlement Account is client-owned', group: 'UC5 Visa', awaiting: true, kind: 'boolean', help: 'If not client-owned, the domestic step becomes one entry: 2200 Visa payable / 1150 Visa Settlement.' },
  { key: 'settlementCurrency', label: 'Settlement currency', group: 'UC5 Visa', awaiting: true, kind: 'text', help: 'Settlement and refund currencies are awaiting client confirmation.' },
  { key: 'refundCurrency', label: 'Refund currency', group: 'UC5 Visa', awaiting: true, kind: 'text', help: 'Settlement and refund currencies are awaiting client confirmation.' },
  { key: 'interchangeRatePct', label: 'Illustrative interchange rate (%)', group: 'UC5 Visa', awaiting: false, kind: 'percent', help: 'Illustrative simulation only. Used for revenue and refund returns.' },
  { key: 'holdExpiryDays', label: 'Authorization hold expiry (days)', group: 'UC5 Visa', awaiting: true, kind: 'number', help: 'Hold released if no settlement arrives within this period.' },
  { key: 'cardLimitPerTxn', label: 'Card limit per transaction', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 10,000 (UAE bank wallet card).' },
  { key: 'cardLimitDaily', label: 'Card daily limit', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 25,000.' },
  { key: 'cardLimitMonthly', label: 'Card monthly limit', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 25,000.' },
  { key: 'physicalCardFee', label: 'Physical card fee', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 25. Virtual card free.' },
  { key: 'cardReplacementFee', label: 'Replacement card fee (physical)', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 25 for a lost/stolen physical card.' },
  { key: 'atmFeeOwn', label: 'ATM withdrawal — own-bank ATM', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: free.' },
  { key: 'atmFeeUae', label: 'ATM withdrawal — other UAE ATM', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 2.' },
  { key: 'atmFeeGcc', label: 'ATM withdrawal — GCC', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 6.' },
  { key: 'atmFeeIntl', label: 'ATM withdrawal — international', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 20.' },
  { key: 'atmBalanceFeeUae', label: 'ATM balance enquiry — other UAE ATM', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 1. Own-bank ATM free.' },
  { key: 'atmBalanceFeeAbroad', label: 'ATM balance enquiry — GCC / international', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 3.' },
  { key: 'disputeWindowDays', label: 'Dispute window (days)', group: 'UC5 Card', awaiting: true, kind: 'number', help: 'Reference: 90 days from the transaction date.' },
  { key: 'falseChargebackFee', label: 'False chargeback fee', group: 'UC5 Card', awaiting: true, kind: 'money', help: 'Reference: AED 100 when a dispute is found invalid.' },
  { key: 'p2pPerTxnLimit', label: 'P2P per-transaction limit', group: 'UC6 P2P', awaiting: true, kind: 'money', help: 'P2P limits are business rules awaiting client confirmation.' },
  { key: 'p2pDailyLimit', label: 'P2P daily limit', group: 'UC6 P2P', awaiting: true, kind: 'money', help: 'P2P limits are business rules awaiting client confirmation.' },
  { key: 'p2pFee', label: 'P2P fee', group: 'UC6 P2P', awaiting: true, kind: 'money', help: 'P2P fees are business rules awaiting client confirmation.' },
  { key: 'p2pReviewThreshold', label: 'P2P amount held for review above', group: 'UC6 P2P', awaiting: true, kind: 'money', help: 'P2P screening rules are awaiting client confirmation.' },
  { key: 'p2pReversalWindowHours', label: 'P2P reversal window (hours)', group: 'UC6 P2P', awaiting: true, kind: 'number', help: 'P2P reversal rules are awaiting client confirmation.' },
];
