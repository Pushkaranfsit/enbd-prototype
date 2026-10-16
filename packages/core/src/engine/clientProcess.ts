import { fillTokens } from '../config/business';

/**
 * Client safeguarding process — money movements quoted word for word from §2.2.
 * The Bank Movement tab of each tool drawer quotes these strings.
 */
const RAW = {
  uc1_t0: 'Customer tops up by external bank card → debit Pre-fund → credit Safeguard',
  uc1_t1:
    'Acquirer credits Collection → debit Collection → credit Pre-fund → Operational covers any MDR shortfall in Pre-fund (Business rule awaiting client confirmation)',
  uc2_t0_credit: 'Customer tops up via IBAN → credit confirmed to VIBAN Pool + credit notification',
  uc2_t0_sweep: 'Debit VIBAN Pool → credit Safeguard',
  uc3_t0: 'Debit Pre-fund with value plus fees → transfer funds to destination',
  uc3_t1: 'Debit Safeguard with value plus fees → credit Pre-fund with value plus fees',
  uc4_t0: 'Customer is granted cashback → debit Operational → credit Safeguard',
  uc5_purchase: 'Customer purchases in store or online. No money movement from Safeguard until settlement.',
  uc5_t1: 'Visa settlement',
  uc5_t2: 'Settlement file received and processed → debit Safeguard → credit Visa Settlement with settlement value',
  uc5_after_t2:
    'Domestic transactions transferred to FAB Settlement; international transactions auto-debited from the dedicated settlement account → end of purchase cycle',
  uc5_fees: 'Debit Operational with Visa fees',
  uc5_revenue: 'Credit Operational with interchange and fee revenue',
  uc5r_t5:
    'Customer initiates a refund with the merchant (example point on the timeline, measured from the purchase cycle — not a system delay)',
  uc5r_t2: 'Merchant refunds the amount through the Visa network',
  uc5r_t1: 'Refund file received and processed',
  uc5r_after:
    'Domestic → refunded to FAB Settlement; international → refunded to Visa Settlement at {bank}; debit Operational with interchange and fee revenue to return to the customer',
  uc5r_then: 'Credit Safeguard → customer account credited with the refund amount',
  uc6: 'Internal book transfer between two wallets. No bank movement. (Not in the safeguarding document; Business rule awaiting client confirmation)',
} as const;

export type ClientQuoteKey = keyof typeof RAW;

export const CLIENT_QUOTES: Record<ClientQuoteKey, string> = Object.fromEntries(
  Object.entries(RAW).map(([k, v]) => [k, fillTokens(v)]),
) as Record<ClientQuoteKey, string>;

export const CLIENT_TIMING: Record<ClientQuoteKey, string> = {
  uc1_t0: 'T+0',
  uc1_t1: 'T+1',
  uc2_t0_credit: 'T+0',
  uc2_t0_sweep: 'T+0',
  uc3_t0: 'T+0',
  uc3_t1: 'T+1',
  uc4_t0: 'T+0',
  uc5_purchase: 'T (purchase) → T+1',
  uc5_t1: 'T+1',
  uc5_t2: 'T+2',
  uc5_after_t2: 'After T+2',
  uc5_fees: 'Monthly / quarterly',
  uc5_revenue: 'With settlement',
  uc5r_t5: 'T+5',
  uc5r_t2: 'T+2 after that',
  uc5r_t1: 'T+1 after that',
  uc5r_after: 'After file',
  uc5r_then: 'Then',
  uc6: 'Immediate',
};
