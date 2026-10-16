import { ADMIN_USERS, adminActor, customerActor, EXTERNAL_ACTOR, RECON_JOB_ACTOR, SEED_ACTOR } from './actors';
import type { Command, DemoEvent, SeedCustomer } from './commands';
import { cr, dr } from './core';
import { fictionalViban } from './flows/onboarding';
import { buildState } from './reducer';
import type { Actor, DemoState } from './types';
import { makeIban } from './validation';

/**
 * Seeded demo data (Part F §24). Every scenario is produced by running real
 * commands through the engine, so balances, ledger entries, bank records and
 * statuses are always consistent. All names, IBANs and amounts are fictional.
 */

const AED = (major: number) => Math.round(major * 100);

export const DEMO_CUSTOMER_IDS = {
  layla: 'CUS-1001',
  omar: 'CUS-1002',
  sara: 'CUS-1003',
  rahul: 'CUS-1004',
  fatima: 'CUS-1005',
  daniel: 'CUS-1006',
  noura: 'CUS-1007',
  ahmed: 'CUS-1008',
  hessa: 'CUS-1009',
  marco: 'CUS-1010',
  yusuf: 'CUS-1011',
  grace: 'CUS-1012',
};

export const UNMAPPED_VIBAN = fictionalViban('UNMAPPED-VIBAN-1');

const iban = (bank: string, acct: string) => makeIban('AE', bank, acct);

const CUSTOMERS: SeedCustomer[] = [
  {
    id: 'CUS-1001', name: 'Layla Al Mansouri', mobile: '+971 50 123 4410', email: 'layla.m@example.com', walletId: 'WAL-100001',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(8450), createdAt: '2026-08-14T07:20:00.000Z',
    card: { id: 'CRD-1001', last4: '4821', expiry: '08/29', tokens: ['apple_pay'], physical: 'activated' },
    fundingCards: [
      { id: 'FC-1001', label: 'Personal debit card (demo)', last4: '1881', scheme: 'Visa' },
      { id: 'FC-1002', label: 'Credit card (demo)', last4: '5520', scheme: 'Mastercard' },
    ],
    beneficiaries: [
      { id: 'BEN-1001', name: 'Mariam Haddad', iban: iban('101', '0001234567890123'), bankName: 'Gulf Coast Bank (fictional)', screening: 'cleared', coolingOffComplete: true },
      { id: 'BEN-1002', name: 'Hassan Trading LLC', iban: iban('202', '0009876543210987'), bankName: 'Marina Commercial Bank (fictional)', screening: 'pending', coolingOffComplete: true },
      { id: 'BEN-1003', name: 'Ravi Kumar', iban: iban('303', '0005550001112223'), bankName: 'Al Waha Bank (fictional)', screening: 'cleared', coolingOffComplete: false },
      { id: 'BEN-1004', name: 'Noor Exports FZE', iban: iban('404', '0007778889990001'), bankName: 'Creek Trade Bank (fictional)', screening: 'rejected', coolingOffComplete: true },
    ],
  },
  {
    id: 'CUS-1002', name: 'Omar Siddiqui', mobile: '+971 55 987 2231', email: 'omar.s@example.com', walletId: 'WAL-100002',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(15200), createdAt: '2026-07-02T09:05:00.000Z',
    card: { id: 'CRD-1002', last4: '3390', expiry: '07/29', physical: 'dispatched' },
    fundingCards: [{ id: 'FC-2001', label: 'Personal debit card (demo)', last4: '7764', scheme: 'Visa' }],
    beneficiaries: [{ id: 'BEN-2001', name: 'Faisal Rahman', iban: iban('101', '0004445556667778'), bankName: 'Gulf Coast Bank (fictional)', screening: 'cleared', coolingOffComplete: true }],
  },
  {
    id: 'CUS-1003', name: 'Sara Thomas', mobile: '+971 52 440 9182', email: 'sara.t@example.com', walletId: 'WAL-100003',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(3780.5), createdAt: '2026-08-21T11:40:00.000Z',
    card: { id: 'CRD-1003', last4: '7714', expiry: '09/29' },
    fundingCards: [{ id: 'FC-3001', label: 'Personal debit card (demo)', last4: '2045', scheme: 'Visa' }],
  },
  {
    id: 'CUS-1004', name: 'Rahul Menon', mobile: '+971 56 310 7788', email: 'rahul.m@example.com', walletId: 'WAL-100004',
    uaePass: 'verified', aml: 'manual_review', approval: 'under_review', opening: AED(1250), createdAt: '2026-06-11T06:15:00.000Z',
    walletStatus: 'restricted', restrictions: ['Screening: manual review — outbound payments blocked'],
    card: { id: 'CRD-1004', last4: '6602', expiry: '06/29' },
  },
  {
    id: 'CUS-1005', name: 'Fatima Al Zahra', mobile: '+971 50 772 1934', email: 'fatima.z@example.com',
    uaePass: 'verified', aml: 'pending', approval: 'pending', createdAt: '2026-10-12T08:02:00.000Z',
    restrictions: ['Screening: pending — wallet creation waits for result'],
  },
  {
    id: 'CUS-1006', name: 'Daniel Brooks', mobile: '+971 54 118 6620', email: 'daniel.b@example.com', walletId: 'WAL-100006',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(640), createdAt: '2026-03-30T10:00:00.000Z',
    walletStatus: 'inactive', canReceive: false, vibanStatus: 'inactive',
  },
  {
    id: 'CUS-1007', name: 'Noura Saeed', mobile: '+971 58 221 4479', email: 'noura.s@example.com',
    uaePass: 'verified', aml: 'rejected', approval: 'rejected', createdAt: '2026-10-09T13:22:00.000Z',
    restrictions: ['Screening: rejected — account restricted'],
  },
  {
    id: 'CUS-1008', name: 'Ahmed Yousef', mobile: '+971 50 655 0193', email: 'ahmed.y@example.com', walletId: 'WAL-100008',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(2100), createdAt: '2026-05-18T12:30:00.000Z',
    vibanStatus: 'closed',
    card: { id: 'CRD-1008', last4: '9035', expiry: '05/29' },
  },
  {
    id: 'CUS-1009', name: 'Hessa Al Ketbi', mobile: '+971 50 900 3412', email: 'hessa.k@example.com', walletId: 'WAL-100009',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(22400), createdAt: '2026-04-07T08:45:00.000Z',
    card: { id: 'CRD-1009', last4: '1147', expiry: '04/29' },
    fundingCards: [{ id: 'FC-9001', label: 'Personal debit card (demo)', last4: '6318', scheme: 'Visa' }],
    beneficiaries: [{ id: 'BEN-4001', name: 'Lina Haddad', iban: iban('303', '0002223334445556'), bankName: 'Al Waha Bank (fictional)', screening: 'cleared', coolingOffComplete: true }],
  },
  {
    id: 'CUS-1010', name: 'Marco Bianchi', mobile: '+971 52 671 0055', email: 'marco.b@example.com', walletId: 'WAL-100010',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(980), createdAt: '2026-09-02T14:10:00.000Z',
    canReceive: false, restrictions: ['Receiving blocked: wallet balance limit reached (illustrative)'],
  },
  {
    id: 'CUS-1011', name: 'Yusuf Karim', mobile: '+971 55 302 8814', email: 'yusuf.k@example.com',
    uaePass: 'failed', aml: 'not_started', approval: 'not_started', createdAt: '2026-10-11T16:40:00.000Z',
    restrictions: ['Wallet not yet created'],
  },
  {
    id: 'CUS-1012', name: 'Grace Okafor', mobile: '+971 56 489 2207', email: 'grace.o@example.com', walletId: 'WAL-100012',
    uaePass: 'verified', aml: 'cleared', approval: 'approved', opening: AED(12050), createdAt: '2026-07-19T07:55:00.000Z',
    card: { id: 'CRD-1012', last4: '5589', expiry: '07/29' },
    fundingCards: [{ id: 'FC-1201', label: 'Personal debit card (demo)', last4: '9902', scheme: 'Visa' }],
    beneficiaries: [{ id: 'BEN-5001', name: 'Chinedu Okafor', iban: iban('202', '0003336669990002'), bankName: 'Marina Commercial Bank (fictional)', screening: 'cleared', coolingOffComplete: true }],
  },
];

const user = (id: string): Actor => adminActor(ADMIN_USERS.find((u) => u.id === id)!);
const cust = (id: string): Actor => customerActor(id, CUSTOMERS.find((c) => c.id === id)!.name);

let cache: DemoEvent[] | null = null;

export const byTime = (a: DemoEvent, b: DemoEvent): number => (a.at === b.at ? a.id.localeCompare(b.id) : a.at.localeCompare(b.at));

export function seedEvents(): DemoEvent[] {
  if (cache) return cache;
  const ev: DemoEvent[] = [];
  let n = 0;
  const add = (at: string, cmd: Command, actor: Actor = SEED_ACTOR): string => {
    n += 1;
    const id = `S${String(n).padStart(3, '0')}`;
    ev.push({ id, at, epoch: 'seed', actor, cmd });
    return id;
  };
  const T = (id: string, suffix = '') => `TXN-${id}${suffix}`;
  const X = EXTERNAL_ACTOR;

  add('2026-09-01T00:00:00.000Z', {
    type: 'SEED_SETUP',
    customers: CUSTOMERS,
    bankOpening: { '1110': AED(250000), '1140': AED(120000), '1170': AED(50000) },
  });

  // 17 — Month-end Visa fee debit from Operational
  add('2026-09-30T14:00:00.000Z', { type: 'UC5_VISA_FEES', period: 'September 2026', amount: AED(1850) }, { id: 'SYS-FIN', name: 'Finance batch (simulated)', role: 'system', surface: 'system' });

  // 9 — Domestic Visa purchase settled via FAB Settlement (Layla)
  const p9 = add('2026-10-01T15:20:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100001', cardId: 'CRD-1001', merchant: 'Desert Bloom Café', merchantCountry: 'AE', mcc: '5814', channel: 'in_store', originalAmount: AED(320), originalCurrency: 'AED', amount: AED(320), scenario: 'approved', authId: 'AUTH-7Q41K2' }, cust('CUS-1001'));
  add('2026-10-02T06:00:00.000Z', { type: 'UC5_VISA_SETTLEMENT', txnId: T(p9) }, X);
  add('2026-10-03T05:30:00.000Z', { type: 'UC5_SETTLEMENT_FILE', txnId: T(p9), scenario: 'normal' }, X);
  add('2026-10-04T06:00:00.000Z', { type: 'UC5_ROUTE', txnId: T(p9), scenario: 'normal' }, X);

  // 7c — Sara: purchase with linked cashback, later refunded → cashback clawed back
  const ps = add('2026-10-03T10:05:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100003', cardId: 'CRD-1003', merchant: 'Green Basket Supermarket', merchantCountry: 'AE', mcc: '5411', channel: 'in_store', originalAmount: AED(800), originalCurrency: 'AED', amount: AED(800), scenario: 'approved', authId: 'AUTH-2M88PX', linkCashback: true }, cust('CUS-1003'));

  // 12 — International purchase later fully refunded (Layla)
  const p12 = add('2026-10-03T18:40:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100001', cardId: 'CRD-1001', merchant: 'SkyHigh Airways', merchantCountry: 'NL', mcc: '4511', channel: 'online', originalAmount: 22000, originalCurrency: 'EUR', amount: AED(893), scenario: 'approved', authId: 'AUTH-9X12LM' }, cust('CUS-1001'));
  add('2026-10-04T06:05:00.000Z', { type: 'UC5_VISA_SETTLEMENT', txnId: T(ps) }, X);
  add('2026-10-04T06:06:00.000Z', { type: 'UC5_VISA_SETTLEMENT', txnId: T(p12) }, X);
  add('2026-10-05T05:30:00.000Z', { type: 'UC5_SETTLEMENT_FILE', txnId: T(ps), scenario: 'normal' }, X);
  add('2026-10-05T05:31:00.000Z', { type: 'UC5_SETTLEMENT_FILE', txnId: T(p12), scenario: 'normal' }, X);

  // 10 — International purchase auto-debited from the dedicated settlement account (Layla)
  const p10 = add('2026-10-05T12:15:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100001', cardId: 'CRD-1001', merchant: 'Northline Books, London', merchantCountry: 'GB', mcc: '5942', channel: 'online', originalAmount: 4500, originalCurrency: 'GBP', amount: AED(212.4), scenario: 'approved', authId: 'AUTH-4B07RS' }, cust('CUS-1001'));
  add('2026-10-06T06:00:00.000Z', { type: 'UC5_ROUTE', txnId: T(ps), scenario: 'normal' }, X);
  add('2026-10-06T06:01:00.000Z', { type: 'UC5_ROUTE', txnId: T(p12), scenario: 'normal' }, X);

  // 7a — Cashback granted and funded from Operational (Layla)
  const cbA = add('2026-10-06T08:10:00.000Z', { type: 'UC4_EARN', walletId: 'WAL-100001', merchant: 'Al Noor Electronics', purchaseAmount: AED(1250), purchaseRef: 'POS-55120', scenario: 'normal', idempotencyKey: 'CB-POS-55120' }, SEED_ACTOR);
  add('2026-10-06T08:11:00.000Z', { type: 'UC4_RELEASE', txnId: T(cbA), scenario: 'normal' }, SEED_ACTOR);

  // 11 — Domestic partial refund waiting for FAB credit (Layla, on purchase 9)
  const r11 = add('2026-10-06T09:30:00.000Z', { type: 'UC5_REFUND_REQUEST', purchaseTxnId: T(p9), walletId: 'WAL-100001', amount: AED(120), scenario: 'normal' }, cust('CUS-1001'));

  // Ahmed — credit to closed VIBAN → suspense → return to sender (approved maker-checker)
  const vA = add('2026-10-06T10:45:00.000Z', { type: 'UC2_INCOMING_CREDIT', viban: fictionalViban('WAL-100008'), amount: AED(300), currency: 'AED', reference: 'Gift', senderName: 'Yousef Ali', senderIban: iban('101', '0008887776665554'), notificationId: 'NTF-60110', scenario: 'normal' }, X);
  add('2026-10-06T07:00:00.000Z', { type: 'UC5_VISA_SETTLEMENT', txnId: T(p10) }, X);

  // 3 — Matched VIBAN top-up (Layla)
  add('2026-10-07T07:50:00.000Z', { type: 'UC2_INCOMING_CREDIT', viban: fictionalViban('WAL-100001'), amount: AED(2500), currency: 'AED', reference: 'Wallet top-up Oct', senderName: 'Layla Al Mansouri', senderIban: iban('303', '0001010101010101'), notificationId: 'NTF-60321', scenario: 'normal' }, X);
  add('2026-10-07T05:30:00.000Z', { type: 'UC5_SETTLEMENT_FILE', txnId: T(p10), scenario: 'normal' }, X);
  // Sara — not eligible cashback (below minimum)
  add('2026-10-07T13:00:00.000Z', { type: 'UC4_EARN', walletId: 'WAL-100003', merchant: 'Corner Kiosk', purchaseAmount: AED(30), purchaseRef: 'POS-55301', scenario: 'normal', idempotencyKey: 'CB-POS-55301' }, SEED_ACTOR);

  // 2 — Card top-up settled at T+1 net of MDR, Operational covers the Pre-fund gap (Layla)
  const t2 = add('2026-10-08T06:30:00.000Z', { type: 'UC1_TOPUP', walletId: 'WAL-100001', amount: AED(1000), fundingCardId: 'FC-1001', scenario: 'success', idempotencyKey: 'IDEM-UC1-0802' }, cust('CUS-1001'));
  // 5 — Successful external IBAN transfer (Layla → Mariam Haddad)
  const t5 = add('2026-10-08T08:15:00.000Z', { type: 'UC3_TRANSFER', walletId: 'WAL-100001', beneficiaryId: 'BEN-1001', amount: AED(1200), purpose: 'Family support', scenario: 'success', idempotencyKey: 'IDEM-UC3-0815' }, cust('CUS-1001'));
  add('2026-10-08T06:00:00.000Z', { type: 'UC5_ROUTE', txnId: T(p10), scenario: 'normal' }, X);
  // 12 — refund: customer requests at T+5 (example), merchant T+7, file T+8
  const r12 = add('2026-10-08T11:00:00.000Z', { type: 'UC5_REFUND_REQUEST', purchaseTxnId: T(p12), walletId: 'WAL-100001', amount: AED(893), scenario: 'normal' }, cust('CUS-1001'));
  // Sara refund request on the Green Basket purchase
  const rs = add('2026-10-08T12:00:00.000Z', { type: 'UC5_REFUND_REQUEST', purchaseTxnId: T(ps), walletId: 'WAL-100003', amount: AED(800), scenario: 'normal' }, cust('CUS-1003'));
  // 16 — Domestic purchase whose FAB settlement goes missing (Omar)
  const p16 = add('2026-10-08T16:25:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100002', cardId: 'CRD-1002', merchant: 'City Mart Hypermarket', merchantCountry: 'AE', mcc: '5411', channel: 'in_store', originalAmount: AED(430.6), originalCurrency: 'AED', amount: AED(430.6), scenario: 'approved', authId: 'AUTH-6T55WQ' }, cust('CUS-1002'));
  add('2026-10-08T07:00:00.000Z', { type: 'UC5_REFUND_MERCHANT', txnId: T(r11) }, X);

  add('2026-10-09T05:00:00.000Z', { type: 'UC1_ACQUIRER_SETTLEMENT', txnId: T(t2), scenario: 'normal' }, X);
  add('2026-10-09T05:10:00.000Z', { type: 'UC3_SAFEGUARD_REFILL', txnId: T(t5) }, X);
  add('2026-10-09T06:00:00.000Z', { type: 'UC5_VISA_SETTLEMENT', txnId: T(p16) }, X);
  add('2026-10-09T06:30:00.000Z', { type: 'UC5_REFUND_FILE', txnId: T(r11) }, X);
  // 14 — Duplicate webhook ignored (Omar card top-up)
  const t14 = add('2026-10-09T07:40:00.000Z', { type: 'UC1_TOPUP', walletId: 'WAL-100002', amount: AED(500), fundingCardId: 'FC-2001', scenario: 'success', idempotencyKey: 'IDEM-UC1-0940' }, cust('CUS-1002'));
  add('2026-10-09T07:41:30.000Z', { type: 'UC1_WEBHOOK_REPLAY', txnId: T(t14) }, X);
  // UC1 declined (Sara)
  add('2026-10-09T09:12:00.000Z', { type: 'UC1_TOPUP', walletId: 'WAL-100003', amount: AED(750), fundingCardId: 'FC-3001', scenario: 'declined', idempotencyKey: 'IDEM-UC1-0912' }, cust('CUS-1003'));
  // Hessa — transfer that is later returned by the beneficiary bank
  const tH = add('2026-10-09T10:20:00.000Z', { type: 'UC3_TRANSFER', walletId: 'WAL-100009', beneficiaryId: 'BEN-4001', amount: AED(2000), purpose: 'Rent', scenario: 'success', idempotencyKey: 'IDEM-UC3-1020' }, cust('CUS-1009'));
  // Grace — purchase reversed (hold released)
  const pG = add('2026-10-09T17:05:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100012', cardId: 'CRD-1012', merchant: 'Palm Spa & Wellness', merchantCountry: 'AE', mcc: '7298', channel: 'in_store', originalAmount: AED(560), originalCurrency: 'AED', amount: AED(560), scenario: 'approved', authId: 'AUTH-3H90ZB' }, cust('CUS-1012'));

  add('2026-10-10T05:00:00.000Z', { type: 'UC1_ACQUIRER_SETTLEMENT', txnId: T(t14), scenario: 'normal' }, X);
  add('2026-10-10T05:05:00.000Z', { type: 'UC3_SAFEGUARD_REFILL', txnId: T(tH) }, X);
  add('2026-10-10T05:30:00.000Z', { type: 'UC5_SETTLEMENT_FILE', txnId: T(p16), scenario: 'normal' }, X);
  add('2026-10-10T07:00:00.000Z', { type: 'UC5_REFUND_MERCHANT', txnId: T(r12) }, X);
  add('2026-10-10T07:01:00.000Z', { type: 'UC5_REFUND_MERCHANT', txnId: T(rs) }, X);
  add('2026-10-10T08:00:00.000Z', { type: 'UC5_HOLD_RELEASE', txnId: T(pG), reason: 'reversal' }, X);
  // 15 — Acquirer settlement mismatch (Sara top-up)
  const t15 = add('2026-10-10T09:00:00.000Z', { type: 'UC1_TOPUP', walletId: 'WAL-100003', amount: AED(500), fundingCardId: 'FC-3001', scenario: 'success', idempotencyKey: 'IDEM-UC1-1009' }, cust('CUS-1003'));
  // Grace — transfer rejected by the bank (reversal)
  add('2026-10-10T11:30:00.000Z', { type: 'UC3_TRANSFER', walletId: 'WAL-100012', beneficiaryId: 'BEN-5001', amount: AED(1500), purpose: 'Education', scenario: 'rejected', idempotencyKey: 'IDEM-UC3-1130' }, cust('CUS-1012'));
  // 18 — Bank mirror mismatch: bank-only charge on Operational
  add('2026-10-10T15:00:00.000Z', { type: 'BANK_RECORD_INJECT', account: '1140', amount: -AED(35), reference: 'BCHG-OCT-0010', description: 'Bank charges — account maintenance (no ledger entry)' }, X);

  add('2026-10-11T05:00:00.000Z', { type: 'UC1_ACQUIRER_SETTLEMENT', txnId: T(t15), scenario: 'mismatch' }, X);
  add('2026-10-11T05:30:00.000Z', { type: 'UC5_ROUTE', txnId: T(p16), scenario: 'fab_missing' }, X);
  add('2026-10-11T06:00:00.000Z', { type: 'UC5_REFUND_FILE', txnId: T(r12) }, X);
  add('2026-10-11T06:01:00.000Z', { type: 'UC5_REFUND_FILE', txnId: T(rs) }, X);
  add('2026-10-11T07:00:00.000Z', { type: 'UC5_REFUND_SETTLE', txnId: T(r12), scenario: 'normal' }, X);
  add('2026-10-11T07:01:00.000Z', { type: 'UC5_REFUND_SETTLE', txnId: T(rs), scenario: 'normal' }, X);
  add('2026-10-11T09:45:00.000Z', { type: 'UC3_RETURN', txnId: T(tH) }, X);
  // 4 — Unmapped VIBAN credit in suspense
  add('2026-10-11T10:30:00.000Z', { type: 'UC2_INCOMING_CREDIT', viban: UNMAPPED_VIBAN, amount: AED(750), currency: 'AED', reference: 'Rent share', senderName: 'Khalid Rahman', senderIban: iban('202', '0001112223334445'), notificationId: 'NTF-61188', scenario: 'normal' }, X);
  // 13 — Successful P2P (Layla → Omar), no bank movement
  add('2026-10-11T12:10:00.000Z', { type: 'UC6_P2P', fromWalletId: 'WAL-100001', toWalletId: 'WAL-100002', amount: AED(150), note: 'Dinner split', scenario: 'success', idempotencyKey: 'IDEM-P2P-1210' }, cust('CUS-1001'));

  // 1 — Card top-up credited at T+0, acquirer settlement pending (Layla)
  add('2026-10-12T06:05:00.000Z', { type: 'UC1_TOPUP', walletId: 'WAL-100001', amount: AED(1000), fundingCardId: 'FC-1001', scenario: 'success', idempotencyKey: 'IDEM-UC1-1205' }, cust('CUS-1001'));
  // Grace P2P then reversed within the window
  const g2s = add('2026-10-12T07:00:00.000Z', { type: 'UC6_P2P', fromWalletId: 'WAL-100012', toWalletId: 'WAL-100003', amount: AED(200), note: 'Book club', scenario: 'success', idempotencyKey: 'IDEM-P2P-0700' }, cust('CUS-1012'));
  add('2026-10-12T07:20:00.000Z', { type: 'UC6_REVERSE', txnId: T(g2s), reason: 'Sent to the wrong recipient' }, user('U-SAMIR'));
  // 19 — Safeguarding shortfall: VIBAN sweep unconfirmed + cashback funding failed
  add('2026-10-12T08:00:00.000Z', { type: 'UC2_INCOMING_CREDIT', viban: fictionalViban('WAL-100002'), amount: AED(5000), currency: 'AED', reference: 'Savings transfer', senderName: 'Omar Siddiqui', senderIban: iban('404', '0002020202020202'), notificationId: 'NTF-62004', scenario: 'sweep_unconfirmed' }, X);
  const cbG = add('2026-10-12T08:30:00.000Z', { type: 'UC4_EARN', walletId: 'WAL-100012', merchant: 'Marina Fitness Club', purchaseAmount: AED(2500), purchaseRef: 'POS-56044', scenario: 'normal', idempotencyKey: 'CB-POS-56044' }, SEED_ACTOR);
  add('2026-10-12T08:31:00.000Z', { type: 'UC4_RELEASE', txnId: T(cbG), scenario: 'operational_low' }, SEED_ACTOR);
  // 6 — Transfer timeout awaiting status enquiry (Omar)
  add('2026-10-12T09:15:00.000Z', { type: 'UC3_TRANSFER', walletId: 'WAL-100002', beneficiaryId: 'BEN-2001', amount: AED(3000), purpose: 'Family support', scenario: 'timeout', idempotencyKey: 'IDEM-UC3-0915' }, cust('CUS-1002'));
  // Omar → Grace P2P held for review (above threshold)
  add('2026-10-12T09:40:00.000Z', { type: 'UC6_P2P', fromWalletId: 'WAL-100002', toWalletId: 'WAL-100012', amount: AED(4000), note: 'Car deposit', scenario: 'success', idempotencyKey: 'IDEM-P2P-0940' }, cust('CUS-1002'));
  // Sara — two concurrent P2P requests using the same balance
  add('2026-10-12T10:05:00.000Z', { type: 'UC6_CONCURRENT', fromWalletId: 'WAL-100003', legs: [{ toWalletId: 'WAL-100001', amount: AED(2500) }, { toWalletId: 'WAL-100012', amount: AED(2500) }] }, cust('CUS-1003'));
  // Hessa — declined purchase (insufficient available balance) and a pending capture top-up
  add('2026-10-12T10:40:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100009', cardId: 'CRD-1009', merchant: 'Luxe Watches Dubai Mall', merchantCountry: 'AE', mcc: '5944', channel: 'in_store', originalAmount: AED(30000), originalCurrency: 'AED', amount: AED(30000), scenario: 'approved', authId: 'AUTH-8P31CV' }, cust('CUS-1009'));
  add('2026-10-12T11:05:00.000Z', { type: 'UC1_TOPUP', walletId: 'WAL-100009', amount: AED(2000), fundingCardId: 'FC-9001', scenario: 'capture_pending', idempotencyKey: 'IDEM-UC1-1105' }, cust('CUS-1009'));
  // 8 — Visa purchase with an active hold before T+2, with linked pending cashback (7b)
  add('2026-10-12T12:30:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100001', cardId: 'CRD-1001', merchant: 'Al Noor Electronics', merchantCountry: 'AE', mcc: '5732', channel: 'in_store', originalAmount: AED(245.75), originalCurrency: 'AED', amount: AED(245.75), scenario: 'approved', authId: 'AUTH-1C77DN', linkCashback: true }, cust('CUS-1001'));

  // Reconciliation jobs (end of day 12 Oct)
  add('2026-10-12T18:00:00.000Z', { type: 'RECON_RUN', kind: 'transactions' }, RECON_JOB_ACTOR);
  add('2026-10-12T18:02:00.000Z', { type: 'RECON_RUN', kind: 'uc5' }, RECON_JOB_ACTOR);
  add('2026-10-12T18:05:00.000Z', { type: 'RECON_RUN', kind: 'bank_mirror' }, RECON_JOB_ACTOR);
  add('2026-10-12T18:06:00.000Z', { type: 'RECON_RUN', kind: 'safeguarding' }, RECON_JOB_ACTOR);
  add('2026-10-12T18:10:00.000Z', { type: 'SAFEGUARDING_REVIEW', action: 'prepare', comment: 'Shortfall driven by unconfirmed VIBAN sweep and cashback funding — escalated.' }, user('U-KHALID'));

  // Maker-checker history (proposals reference exceptions created above).
  const find = (pred: (S: DemoState) => string | undefined): string => {
    const id = pred(buildState([...ev].sort(byTime)));
    if (!id) throw new Error('Seed lookup failed');
    return id;
  };
  const excAhmed = find((S) => Object.values(S.exceptions).find((e) => e.txnId === T(vA))?.id);
  const pA = add('2026-10-06T15:00:00.000Z', {
    type: 'PROPOSAL_SAVE', exceptionId: excAhmed, kind: 'suspense_release', title: 'Return to sender', amount: AED(300),
    reason: 'VIBAN closed in May 2026; sender confirmed the transfer was intended for the former account. Return funds.',
    evidence: 'Wallet WAL-100008 VIBAN status closed; sender call log 06-Oct; notification NTF-60110.', refs: [T(vA), 'NTF-60110'],
    lines: [dr('2300', AED(300)), cr('1130', AED(300))], followUp: 'viban_return', target: {}, submit: true,
  }, user('U-AISHA'));
  add('2026-10-07T09:00:00.000Z', { type: 'PROPOSAL_DECIDE', proposalId: `MC-${pA}`, decision: 'approve', comment: 'Evidence sufficient. Approved for return to sender.' }, user('U-YOUSSEF'));
  const exc15 = find((S) => Object.values(S.exceptions).find((e) => e.txnId === T(t15) && e.type === 'acquirer_settlement_mismatch')?.id);
  const pB = add('2026-10-11T16:00:00.000Z', {
    type: 'PROPOSAL_SAVE', exceptionId: exc15, kind: 'write_off', title: 'Write off residual acquirer receivable', amount: AED(2.5),
    reason: 'Acquirer applied a different MDR on this card type; residual is immaterial.', evidence: 'Acquirer settlement report line ACQ for TXN; expected net AED 490.00, received AED 487.50.',
    refs: [T(t15)], lines: [dr('5900', AED(2.5)), cr('1200', AED(2.5))], followUp: 'none', target: {}, submit: true,
  }, user('U-AISHA'));
  add('2026-10-12T08:30:00.000Z', { type: 'PROPOSAL_DECIDE', proposalId: `MC-${pB}`, decision: 'reject', comment: 'Confirm the MDR rate with the acquirer in writing before writing off.' }, user('U-YOUSSEF'));
  const exc18 = find((S) => Object.values(S.exceptions).find((e) => e.type === 'bank_mirror_mismatch')?.id);
  const rec18 = find((S) => S.bankRecords.find((r) => r.reference === 'BCHG-OCT-0010')?.id);
  add('2026-10-12T18:20:00.000Z', {
    type: 'PROPOSAL_SAVE', exceptionId: exc18, kind: 'adjustment', title: 'Record the bank debit in the ledger', amount: AED(35),
    reason: 'Monthly account maintenance charge debited by the bank without a platform instruction.', evidence: 'Operational account transactions 10-Oct, reference BCHG-OCT-0010.',
    refs: [rec18], lines: [dr('5900', AED(35)), cr('1140', AED(35))], followUp: 'link_bank_record', target: { bankRecordId: rec18, account: '1140' }, submit: true,
  }, user('U-KHALID'));

  // Card servicing — ATM withdrawal with fee, disputes (maker-checker)
  add('2026-10-10T19:05:00.000Z', { type: 'UC5_AUTHORIZE', walletId: 'WAL-100001', cardId: 'CRD-1001', merchant: 'ATM withdrawal — Mall of the Emirates', merchantCountry: 'AE', mcc: '6011', channel: 'atm', originalAmount: AED(500), originalCurrency: 'AED', amount: AED(500), scenario: 'approved', authId: 'AUTH-ATM51Q', atmLocation: 'uae' }, cust('CUS-1001'));
  add('2026-10-11T09:10:00.000Z', { type: 'DISPUTE_RAISE', txnId: T(p10), reason: 'not_received', details: 'Order never arrived' }, cust('CUS-1001'));
  const dOmar = add('2026-10-10T08:20:00.000Z', { type: 'DISPUTE_RAISE', txnId: T(p16), reason: 'charged_twice' }, cust('CUS-1002'));
  add('2026-10-11T11:00:00.000Z', { type: 'DISPUTE_PROPOSE', disputeId: `DSP-${dOmar}`, decision: 'chargeback', note: 'Two identical charges at the merchant terminal — raise a duplicate-processing chargeback.' }, user('U-AISHA'));

  // Keep events chronological so merging with live events is stable.
  ev.sort(byTime);
  cache = ev;
  return ev;
}
