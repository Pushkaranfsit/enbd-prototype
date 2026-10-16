import { domesticSettlementBank, partnerBank } from '../config/business';
import type { BankAccountDef } from './types';

export type AccountType = 'asset' | 'liability' | 'income' | 'expense' | 'equity';
export type AccountGroup =
  | 'bank_mirror'
  | 'receivable'
  | 'wallet'
  | 'clearing'
  | 'payable'
  | 'suspense'
  | 'income'
  | 'expense'
  | 'equity';

export interface LedgerAccount {
  code: string;
  name: string;
  type: AccountType;
  group: AccountGroup;
  /** Proposed codes from the platform R&D — not client-confirmed. */
  proposed: boolean;
  note?: string;
}

/**
 * Proposed chart of accounts (Part E §23). Label: "proposed — not client-confirmed".
 * 3000 and 5900 are added for the simulation (opening balances, approved write-offs).
 */
export const CHART: LedgerAccount[] = [
  { code: '1100', name: 'Safeguard', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1110', name: 'Pre-fund', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1120', name: 'Collection', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1130', name: 'VIBAN Pool', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1140', name: 'Operational', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1150', name: 'Visa Settlement', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1160', name: 'FAB Settlement', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1170', name: 'International settlement', type: 'asset', group: 'bank_mirror', proposed: true },
  { code: '1200', name: 'Acquirer receivable', type: 'asset', group: 'receivable', proposed: true },
  { code: '1210', name: 'Visa refund receivable', type: 'asset', group: 'receivable', proposed: true },
  { code: '2100', name: 'Customer wallets', type: 'liability', group: 'wallet', proposed: true },
  { code: '2105', name: 'VIBAN clearing', type: 'liability', group: 'clearing', proposed: true },
  { code: '2110', name: 'Transfer in transit', type: 'liability', group: 'clearing', proposed: true },
  { code: '2120', name: 'Returned transfers', type: 'liability', group: 'clearing', proposed: true },
  { code: '2130', name: 'Refund pending', type: 'liability', group: 'clearing', proposed: true },
  { code: '2200', name: 'Visa payable', type: 'liability', group: 'payable', proposed: true },
  { code: '2300', name: 'Suspense', type: 'liability', group: 'suspense', proposed: true },
  { code: '2400', name: 'Cashback pending', type: 'liability', group: 'clearing', proposed: true },
  { code: '2500', name: 'Fee payable', type: 'liability', group: 'payable', proposed: true },
  { code: '3000', name: 'Opening balances (simulation)', type: 'equity', group: 'equity', proposed: false, note: 'Illustrative simulation only — funds the demo opening balances.' },
  { code: '4100', name: 'Fee income', type: 'income', group: 'income', proposed: true },
  { code: '4200', name: 'Interchange income', type: 'income', group: 'income', proposed: true },
  { code: '5100', name: 'MDR expense', type: 'expense', group: 'expense', proposed: true },
  { code: '5200', name: 'Cashback expense', type: 'expense', group: 'expense', proposed: true },
  { code: '5300', name: 'Visa fees', type: 'expense', group: 'expense', proposed: true },
  { code: '5900', name: 'Write-offs (code to be confirmed)', type: 'expense', group: 'expense', proposed: false, note: 'Used only by approved maker-checker write-offs. Code requires confirmation.' },
];

export const ACCOUNT_BY_CODE: Record<string, LedgerAccount> = Object.fromEntries(CHART.map((a) => [a.code, a]));

export function accountName(code: string): string {
  return ACCOUNT_BY_CODE[code]?.name ?? code;
}

export function accountLabel(code: string, sub?: string): string {
  const base = `${code} ${accountName(code)}`;
  return sub ? `${base} · ${sub}` : base;
}

/** Debit-normal accounts show debit − credit; credit-normal show credit − debit. */
export function isDebitNormal(code: string): boolean {
  const t = ACCOUNT_BY_CODE[code]?.type;
  return t === 'asset' || t === 'expense';
}

export const BANK_MIRROR_CODES = ['1100', '1110', '1120', '1130', '1140', '1150', '1160', '1170'];

/** The eight accounts in the client safeguarding process (§2.1). */
export const BANK_ACCOUNTS: BankAccountDef[] = [
  {
    code: '1100',
    key: 'safeguard',
    name: 'Safeguard',
    heldAt: partnerBank.short,
    role: 'Holds customer money',
    identity: `${partnerBank.short} safeguard account (illustrative ••••1100)`,
    dataSource: `${partnerBank.short} account transactions`,
    dataSourceConfirmed: true,
    notes: [],
  },
  {
    code: '1110',
    key: 'prefund',
    name: 'Pre-fund',
    heldAt: partnerBank.short,
    role: 'Pays card-top-up value into Safeguard (UC1); pays outgoing transfers (UC3)',
    identity: `${partnerBank.short} pre-fund account (illustrative ••••1110)`,
    dataSource: `${partnerBank.short} account transactions`,
    dataSourceConfirmed: true,
    notes: [],
  },
  {
    code: '1120',
    key: 'collection',
    name: 'Collection',
    heldAt: partnerBank.short,
    role: 'Receives acquirer settlement for card top-ups (UC1)',
    identity: `${partnerBank.short} collection account (illustrative ••••1120)`,
    dataSource: `${partnerBank.short} account transactions + acquirer settlement report (format to be confirmed)`,
    dataSourceConfirmed: true,
    notes: [],
  },
  {
    code: '1130',
    key: 'viban_pool',
    name: 'VIBAN Pool',
    heldAt: partnerBank.short,
    role: 'Receives VIBAN top-ups (UC2)',
    identity: `${partnerBank.short} VIBAN pool account (illustrative ••••1130)`,
    dataSource: `${partnerBank.short} incoming credit notifications + account transactions`,
    dataSourceConfirmed: true,
    notes: [],
  },
  {
    code: '1140',
    key: 'operational',
    name: 'Operational',
    heldAt: partnerBank.short,
    role: 'Funds cashback; pays Visa fees; receives interchange and fee revenue; returns interchange/fee revenue on refunds',
    identity: `${partnerBank.short} operational account (illustrative ••••1140)`,
    dataSource: `${partnerBank.short} account transactions`,
    dataSourceConfirmed: true,
    notes: [],
  },
  {
    code: '1150',
    key: 'visa_settlement',
    name: 'Visa Settlement',
    heldAt: partnerBank.short,
    role: 'Receives settlement value from Safeguard; receives international refunds',
    identity: `${partnerBank.short} Visa settlement account (illustrative ••••1150)`,
    dataSource: `${partnerBank.short} account transactions`,
    dataSourceConfirmed: true,
    notes: [],
  },
  {
    code: '1160',
    key: 'fab_settlement',
    name: 'FAB Settlement',
    heldAt: domesticSettlementBank.short,
    role: 'Receives domestic Visa purchase settlement; receives domestic refunds',
    identity: `${domesticSettlementBank.short} settlement account (ownership to be confirmed)`,
    dataSource: `${domesticSettlementBank.short} data feed (statement, report or confirmation) — to be confirmed`,
    dataSourceConfirmed: false,
    notes: [
      'Ownership of the FAB Settlement Account — Business rule awaiting client confirmation.',
      'Source/system responsible for its data feed — Business rule awaiting client confirmation.',
    ],
  },
  {
    code: '1170',
    key: 'international',
    name: 'Dedicated international settlement account',
    heldAt: 'To be confirmed',
    role: 'International Visa purchases are auto-debited from it',
    identity: 'Identity to be confirmed',
    dataSource: 'To be confirmed',
    dataSourceConfirmed: false,
    notes: [
      'Identity of the dedicated international settlement account — Business rule awaiting client confirmation.',
      'How 1170 is funded — to be confirmed. Opening balance is illustrative.',
    ],
  },
];

export const BANK_ACCOUNT_BY_CODE: Record<string, BankAccountDef> = Object.fromEntries(BANK_ACCOUNTS.map((a) => [a.code, a]));

/** Parties outside the platform used as movement endpoints. */
export const EXTERNAL_PARTIES: Record<string, string> = {
  'EXT:CARD': 'Customer external bank card (via card gateway)',
  'EXT:ACQUIRER': 'Card acquirer (name to be confirmed)',
  'EXT:BENEFICIARY': 'Beneficiary bank (destination IBAN)',
  'EXT:SENDER': "Sender's bank (originating IBAN)",
  'EXT:VISA': 'Visa network',
  'EXT:BANK': `${partnerBank.short} (bank-initiated entry)`,
};

export function endpointLabel(code: string): string {
  if (code.startsWith('EXT:')) return EXTERNAL_PARTIES[code] ?? code;
  const b = BANK_ACCOUNT_BY_CODE[code];
  if (b) return `${b.name} (${b.heldAt})`;
  return accountLabel(code);
}
