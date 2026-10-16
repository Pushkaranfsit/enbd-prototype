import { brand } from '../config/brand';
import type { DemoConfig } from '../config/business';
import { fmtMoney } from '../engine/money';

/**
 * Help & info content for both apps. Every screen has one “i” button that opens
 * its topic here. Customer / staff help comes first; “How it works” lists the
 * technical steps (APIs, vendors, ledger, bank movement) behind each journey.
 */
export type HelpApp = 'mobile' | 'admin';

export interface HelpTopic {
  id: string;
  title: string;
  app: HelpApp;
  faqs: Array<{ q: string; a: string }>;
  table?: (cfg: DemoConfig) => { head: [string, string]; rows: Array<[string, string]> };
  /** Tool-catalog step keys shown under “How it works”. */
  steps: string[];
}

const m = (v: number) => (v === 0 ? 'Free' : fmtMoney(v));

const FEES_TABLE = (c: DemoConfig) => ({
  head: ['Fee / limit', 'Amount'] as [string, string],
  rows: [
    ['Virtual card', 'Free'],
    ['Physical card', m(c.physicalCardFee)],
    ['Replacement physical card', m(c.cardReplacementFee)],
    ['Monthly / annual fee', 'Free'],
    ['ATM withdrawal — own-bank ATM', m(c.atmFeeOwn)],
    ['ATM withdrawal — other UAE ATM', m(c.atmFeeUae)],
    ['ATM withdrawal — GCC', m(c.atmFeeGcc)],
    ['ATM withdrawal — international', m(c.atmFeeIntl)],
    ['ATM balance enquiry — other UAE ATM', m(c.atmBalanceFeeUae)],
    ['ATM balance enquiry — GCC / international', m(c.atmBalanceFeeAbroad)],
    ['Card limit — per transaction', fmtMoney(c.cardLimitPerTxn)],
    ['Card limit — daily', fmtMoney(c.cardLimitDaily)],
    ['Card limit — monthly', fmtMoney(c.cardLimitMonthly)],
    ['Send to bank — fee', m(c.transferFee)],
    ['Send to wallet — per transfer / daily', `${fmtMoney(c.p2pPerTxnLimit)} / ${fmtMoney(c.p2pDailyLimit)}`],
    ['False dispute (chargeback) fee', m(c.falseChargebackFee)],
  ] as Array<[string, string]>,
});

export const HELP_TOPICS: HelpTopic[] = [
  /* ------------------------------------------------------------ mobile */
  {
    id: 'start',
    app: 'mobile',
    title: 'Opening your wallet',
    faqs: [
      { q: 'What do I need?', a: 'Your mobile number, email and UAE Pass. It takes a few minutes.' },
      { q: 'What happens after UAE Pass?', a: 'A quick security screening. Then your wallet, your own account number (IBAN) and a virtual Visa card are created together.' },
      { q: 'Do I need to apply for the card?', a: 'No. The virtual card is created with your wallet. Set a PIN to use it at ATMs.' },
    ],
    steps: ['onb.register', 'onb.uaepass', 'onb.aml', 'onb.approval', 'onb.wallet', 'card.issue', 'card.pin', 'onb.edge.uaepass_failed', 'onb.edge.aml_review'],
  },
  {
    id: 'balance',
    app: 'mobile',
    title: 'Balance and privacy',
    faqs: [
      { q: 'Why is my balance hidden?', a: 'For privacy. Tap the eye and enter your password. It hides again after 60 seconds or when you leave the app.' },
      { q: 'Available vs total?', a: 'Available is what you can spend now. Total includes card payments on hold until the shop settles.' },
      { q: 'What is “on hold”?', a: 'A card payment is held for a few days until the shop collects it. Then it becomes final.' },
    ],
    steps: ['home.balances', 'uc5.auth', 'uc5.rule'],
  },
  {
    id: 'add-card',
    app: 'mobile',
    title: 'Add money by card',
    faqs: [
      { q: 'Which cards can I use?', a: 'UAE debit and credit cards. You confirm the payment with your card issuer (3-D Secure).' },
      { q: 'When can I spend it?', a: 'Straight away, once the payment is confirmed.' },
      { q: 'Is there a fee?', a: 'Shown before you pay. None in this prototype.' },
    ],
    steps: ['uc1.amount', 'uc1.3ds', 'uc1.auth', 'uc1.credit', 'uc1.prefund', 'uc1.settle', 'uc1.refill', 'uc1.mdrgap', 'uc1.edge.declined', 'uc1.edge.timeout', 'uc1.edge.duplicate'],
  },
  {
    id: 'add-bank',
    app: 'mobile',
    title: 'Add money by bank transfer',
    faqs: [
      { q: 'How?', a: 'Share your wallet IBAN. Any UAE bank transfer to it lands in your wallet.' },
      { q: 'How long?', a: 'Usually minutes. We notify you when it arrives.' },
      { q: 'Wrong amount or name?', a: 'Our team checks unmatched payments and contacts you or returns them.' },
    ],
    steps: ['uc2.show', 'uc2.incoming', 'uc2.notify', 'uc2.match', 'uc2.credit', 'uc2.sweep', 'uc2.edge.unmapped', 'uc2.edge.duplicate', 'uc2.edge.late'],
  },
  {
    id: 'send-bank',
    app: 'mobile',
    title: 'Send to a bank account',
    faqs: [
      { q: 'Who can I send to?', a: 'Any UAE bank account (IBAN). We check the IBAN and the account name first.' },
      { q: 'Why wait for a new beneficiary?', a: 'New beneficiaries are screened and have a short cooling-off period for your safety.' },
      { q: 'Fee?', a: 'Shown before you confirm.' },
    ],
    steps: ['uc3.beneficiary', 'uc3.screening', 'uc3.amount', 'uc3.submit', 'uc3.initiate', 'uc3.prefund', 'uc3.status', 'uc3.refill', 'uc3.edge.invalid_iban', 'uc3.edge.cooling_off', 'uc3.edge.timeout', 'uc3.edge.returned'],
  },
  {
    id: 'send-wallet',
    app: 'mobile',
    title: 'Send to a wallet and QR code',
    faqs: [
      { q: 'How do I send?', a: 'Choose a contact by mobile number or scan their QR code. Money arrives instantly.' },
      { q: 'What is my QR code for?', a: 'Others scan it to send you money. If they don’t have the app, it asks them to download it.' },
      { q: 'Limits?', a: 'See Fees and limits. Large transfers may be checked before they arrive.' },
    ],
    steps: ['uc6.recipient', 'uc6.qr', 'uc6.amount', 'uc6.post', 'uc6.receipt', 'uc6.edge.limit', 'uc6.edge.suspicious', 'uc6.edge.reversal'],
  },
  {
    id: 'card',
    app: 'mobile',
    title: 'Your card',
    faqs: [
      { q: 'What is my card?', a: 'A Visa prepaid card linked to your wallet. It spends your wallet balance — online, in shops with your phone, and at ATMs with the physical card.' },
      { q: 'How do I see the card number?', a: 'Tap “Show details” and enter your password. Details hide after 30 seconds.' },
      { q: 'Add to Apple Pay, Google Pay or Samsung Pay?', a: 'On the card screen tap the wallet you use and confirm.' },
      { q: 'Freeze vs block?', a: 'Freeze pauses the card — unfreeze any time. Block is permanent (lost, stolen, damaged) and you get a new card.' },
      { q: 'Change my PIN?', a: 'Card › Change PIN. Enter the new PIN twice, then your password. We never see your PIN.' },
      { q: 'Physical card?', a: 'Card › Get physical card. Delivery in 3–5 working days. Activate it in the app when it arrives.' },
      { q: 'Can I withdraw cash?', a: 'Yes, with the physical card and PIN at any ATM. ATM fees apply — see Fees and limits.' },
      { q: 'What if I block my card?', a: 'It can’t be unblocked. Get a replacement now or later from the card screen.' },
    ],
    steps: ['card.issue', 'card.details', 'card.tokenize', 'uc5.card', 'card.pin', 'card.physical', 'card.physical_status', 'card.block', 'card.replace', 'card.limits', 'card.atm', 'card.atm_fee', 'card.atm_balance', 'card.fee_sweep'],
  },
  {
    id: 'fees',
    app: 'mobile',
    title: 'Fees and limits',
    faqs: [{ q: 'Are these final?', a: 'Reference values from a UAE bank wallet card — to be confirmed for this programme.' }],
    table: FEES_TABLE,
    steps: ['card.limits', 'card.atm_fee', 'card.physical', 'uc3.amount', 'uc6.edge.limit'],
  },
  {
    id: 'payments',
    app: 'mobile',
    title: 'Card payments, refunds and disputes',
    faqs: [
      { q: 'Why is a payment “Pending”?', a: 'The shop hasn’t collected it yet. It becomes final in about 2 days.' },
      { q: 'How do refunds work?', a: 'Ask the shop. Their refund reaches your wallet a few days after they send it — we notify you.' },
      { q: 'I don’t recognise a payment', a: 'Open it in Activity › Raise a dispute. You have 90 days from the payment date.' },
      { q: 'How long does a dispute take?', a: 'Up to 180 days. You’ll see the status on the payment.' },
    ],
    steps: ['uc5.auth', 'uc5.visa_settle', 'uc5.file', 'uc5.safeguard', 'uc5r.merchant', 'uc5r.file', 'uc5r.credit', 'card.dispute', 'card.dispute_review', 'card.dispute_outcome', 'uc5.edge.declined'],
  },
  {
    id: 'cashback',
    app: 'mobile',
    title: 'Cashback',
    faqs: [
      { q: 'How do I earn?', a: 'Pay with your card at eligible shops. Cashback shows as pending first.' },
      { q: 'When can I spend it?', a: 'When the payment settles, usually 2 days later.' },
      { q: 'What if I get a refund?', a: 'Cashback on that payment is cancelled.' },
    ],
    steps: ['uc4.eligible', 'uc4.calc', 'uc4.pending', 'uc4.available', 'uc4.funding', 'uc4.cancel', 'uc4.clawback'],
  },
  {
    id: 'activity',
    app: 'mobile',
    title: 'Activity',
    faqs: [
      { q: 'Find card payments only?', a: 'Use the Card filter at the top of Activity.' },
      { q: 'What do the statuses mean?', a: 'Pending — waiting to settle. Completed — done. Declined / Failed — no money taken.' },
    ],
    steps: ['uc5.auth', 'uc5.file', 'uc1.receipt', 'uc6.receipt'],
  },
  {
    id: 'security',
    app: 'mobile',
    title: 'Security',
    faqs: [
      { q: 'How is my money protected?', a: 'Customer money is held in a safeguarded account at the bank.' },
      { q: 'Lost your phone?', a: 'Call us to freeze your card and sign out of the app.' },
    ],
    steps: ['adm.recon.safeguarding', 'home.balances'],
  },
  {
    id: 'about',
    app: 'mobile',
    title: 'About this prototype',
    faqs: [
      { q: 'Is this a real app?', a: brand.disclaimer },
      { q: 'Demo password', a: 'demo1234 (simulated — no real sign-in).' },
      { q: 'Demo controls', a: 'The small “Demo” button simulates outside events: bank transfers in, shop and ATM payments, refunds, card delivery and settlement files.' },
    ],
    steps: ['adm.sync'],
  },

  /* ------------------------------------------------------------- admin */
  {
    id: 'dashboard',
    app: 'admin',
    title: 'Dashboard',
    faqs: [{ q: 'What does it show?', a: 'Aggregates only — volumes, open exceptions, approvals waiting and the safeguarding position. No personal data.' }],
    steps: ['adm.dashboard', 'adm.recon.safeguarding'],
  },
  {
    id: 'exceptions',
    app: 'admin',
    title: 'Exception Queue',
    faqs: [
      { q: 'What is here?', a: 'Every break across the use cases, without personal data. Filter by use case or transaction ID.' },
      { q: 'How are fixes approved?', a: 'A maker proposes; a different checker approves. Only then does the ledger post.' },
    ],
    steps: ['adm.exceptions', 'adm.mc.propose', 'adm.mc.approve'],
  },
  {
    id: 'work',
    app: 'admin',
    title: 'Work Queue',
    faqs: [
      { q: 'What is here?', a: 'Every step that needs a manual approval or task, plus automated decisions and scheduled jobs, with the owning role.' },
      { q: 'Why can’t I act on an item?', a: 'Your role does not have that task. See Access Control.' },
    ],
    steps: ['adm.work', 'card.dispute_review', 'card.physical_status'],
  },
  {
    id: 'investigate',
    app: 'admin',
    title: 'Investigate',
    faqs: [
      { q: 'How do I open a record?', a: 'Enter the exact ID — transaction (TXN-), wallet (WAL-), customer (CUS-) or card (CRD-).' },
      { q: 'Why is data masked?', a: 'Personal data is masked. Roles with reveal permission can unmask for 2 minutes with a reason; it is audited.' },
    ],
    steps: ['adm.investigate', 'adm.kyc'],
  },
  {
    id: 'cards',
    app: 'admin',
    title: 'Cards and disputes',
    faqs: [
      { q: 'What can staff do on a card?', a: 'See status, phone-wallet tokens, physical card delivery and recent declines. Support can block a card on the customer’s request.' },
      { q: 'Where are PIN and card number?', a: 'Never in this panel — they stay with the issuer processor.' },
      { q: 'How are disputes handled?', a: 'Maker reviews and proposes chargeback or decline; a different checker approves. A won chargeback is credited through the refund file.' },
    ],
    table: FEES_TABLE,
    steps: ['card.issue', 'card.block', 'card.replace', 'card.physical', 'card.physical_status', 'card.tokenize', 'card.limits', 'card.atm', 'card.dispute', 'card.dispute_review', 'card.dispute_outcome'],
  },
  {
    id: 'finance',
    app: 'admin',
    title: 'Finance and reconciliation',
    faqs: [
      { q: 'Which reconciliations run?', a: 'A — transaction matching (incl. the UC5 five-point match), B — bank mirror, C — safeguarding.' },
      { q: 'Who signs off safeguarding?', a: 'Finance prepares; a checker approves. The preparer cannot approve.' },
    ],
    steps: ['adm.recon.transactions', 'adm.recon.uc5', 'adm.recon.mirror', 'adm.recon.safeguarding', 'adm.settlements', 'adm.ledger', 'adm.bank_accounts'],
  },
  {
    id: 'audit',
    app: 'admin',
    title: 'Audit Trail',
    faqs: [{ q: 'What is recorded?', a: 'Every admin-panel action, including blocked attempts and data reveals.' }],
    steps: ['adm.audit'],
  },
  {
    id: 'access',
    app: 'admin',
    title: 'Access Control',
    faqs: [
      { q: 'How do roles work?', a: 'Each role sees certain tabs and may perform certain tasks. The server enforces it, not just the screen.' },
      { q: 'How are changes approved?', a: 'Requested by a Platform Administrator, approved by someone else.' },
    ],
    steps: ['adm.access'],
  },
  {
    id: 'branding',
    app: 'admin',
    title: 'Branding and business rules',
    faqs: [
      { q: 'What can be changed?', a: 'App names, colours and font — applied here on approval, then deployed to the mobile app.' },
      { q: 'Business rules?', a: 'Fees, limits and assumptions awaiting client confirmation. Changes need approval.' },
    ],
    steps: ['adm.branding', 'adm.release', 'adm.config'],
  },
  {
    id: 'integrations',
    app: 'admin',
    title: 'Integrations',
    faqs: [
      { q: 'What does the bank provide?', a: '10 APIs and 2 real-time webhooks from its API Souq catalogue. Every one is used.' },
      { q: 'What comes from vendors?', a: 'Four vendor services: card gateway / acquirer, Visa issuer processor (card issue, controls, PIN, tokens, physical cards, authorizations, settlement files, disputes), UAE Pass and AML screening.' },
      { q: 'Is anything live?', a: 'No. Every call is simulated; endpoints are “requires confirmation”.' },
    ],
    steps: ['adm.integrations'],
  },
  {
    id: 'about-admin',
    app: 'admin',
    title: 'About this prototype',
    faqs: [
      { q: 'Is this a real system?', a: brand.disclaimer },
      { q: 'Demo controls', a: 'The small “Demo” button: switch staff user, simulate outside events, share data with the mobile app, reset.' },
      { q: 'Contact developer', a: 'Use the life-buoy button in the header. Do not include customer data.' },
    ],
    steps: ['adm.sync', 'adm.support'],
  },
];

export const HELP_BY_ID: Record<string, HelpTopic> = Object.fromEntries(HELP_TOPICS.map((t) => [t.id, t]));

export function helpTopics(app: HelpApp): HelpTopic[] {
  return HELP_TOPICS.filter((t) => t.app === app);
}
