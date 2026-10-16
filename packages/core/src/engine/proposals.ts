import { cr, dr, rawBal } from './core';
import type { DemoState, ExceptionItem, JournalLine, Minor, ProposalKind } from './types';

/** Recommended maker-checker proposal templates per exception type. */
export interface ProposalTemplate {
  key: string;
  kind: ProposalKind;
  title: string;
  description: string;
  defaultAmount: Minor;
  /** True when the maker must choose a wallet (e.g. suspense release). */
  needsWallet?: boolean;
  followUp: string;
  target: Record<string, string | undefined>;
  build: (amount: Minor, target: Record<string, string | undefined>) => JournalLine[];
}

export function recommendedProposals(S: DemoState, exc: ExceptionItem): ProposalTemplate[] {
  const txn = exc.txnId ? S.transactions[exc.txnId] : undefined;
  const w = txn?.walletId;
  const amt = exc.amount;
  const out: ProposalTemplate[] = [];
  switch (exc.type) {
    case 'unmapped_viban':
    case 'inactive_viban':
    case 'duplicate_reference':
    case 'viban_amount_mismatch':
      out.push({
        key: 'viban_release',
        kind: 'suspense_release',
        title: 'Release from suspense to wallet',
        description: 'Credit the identified customer wallet from 2300 Suspense, then sweep VIBAN Pool → Safeguard (simulated).',
        defaultAmount: amt,
        needsWallet: true,
        followUp: 'viban_release',
        target: { walletId: w },
        build: (a, t) => [dr('2300', a), cr('2100', a, t.walletId)],
      });
      out.push({
        key: 'viban_return',
        kind: 'suspense_release',
        title: 'Return to sender',
        description: "Return the unmatched credit from the VIBAN Pool to the sender's bank (simulated).",
        defaultAmount: amt,
        followUp: 'viban_return',
        target: {},
        build: (a) => [dr('2300', a), cr('1130', a)],
      });
      break;
    case 'currency_mismatch':
      out.push({
        key: 'viban_return',
        kind: 'suspense_release',
        title: 'Return to sender',
        description: "Return the foreign-currency credit to the sender's bank (simulated). FX conversion rules are not confirmed.",
        defaultAmount: amt,
        followUp: 'viban_return',
        target: {},
        build: (a) => [dr('2300', a), cr('1130', a)],
      });
      break;
    case 'missing_wallet_credit':
      if (exc.data.source === 'UC2') {
        out.push({
          key: 'uc2_post_credit',
          kind: 'adjustment',
          title: 'Post the missing wallet credit',
          description: 'Post 2105 VIBAN clearing → 2100 wallet once, then sweep VIBAN Pool → Safeguard (simulated).',
          defaultAmount: amt,
          followUp: 'uc2_post_credit',
          target: { walletId: w },
          build: (a, t) => [dr('2105', a), cr('2100', a, t.walletId)],
        });
      } else {
        out.push({
          key: 'uc1_post_credit',
          kind: 'adjustment',
          title: 'Post the missing wallet credit',
          description: 'Post 1200 Acquirer receivable → 2100 wallet once, then Pre-fund → Safeguard (simulated).',
          defaultAmount: amt,
          followUp: 'uc1_post_credit',
          target: { walletId: w },
          build: (a, t) => [dr('1200', a), cr('2100', a, t.walletId)],
        });
      }
      break;
    case 'acquirer_settlement_mismatch':
      out.push({
        key: 'write_off_receivable',
        kind: 'write_off',
        title: 'Write off residual acquirer receivable',
        description: 'Write off the unrecovered difference left in 1200 Acquirer receivable.',
        defaultAmount: amt,
        followUp: 'none',
        target: {},
        build: (a) => [dr('5900', a), cr('1200', a)],
      });
      break;
    case 'chargeback':
      out.push({
        key: 'write_off_chargeback',
        kind: 'write_off',
        title: 'Write off chargeback shortfall',
        description: 'Write off the amount that could not be recovered from the wallet (held in 2300 Suspense).',
        defaultAmount: Number(exc.data.shortfall ?? amt),
        followUp: 'none',
        target: {},
        build: (a) => [dr('5900', a), cr('2300', a)],
      });
      out.push({
        key: 'recover_chargeback',
        kind: 'adjustment',
        title: 'Recover shortfall from wallet',
        description: 'Debit the customer wallet for the shortfall once funds are available.',
        defaultAmount: Number(exc.data.shortfall ?? amt),
        followUp: 'none',
        target: { walletId: w },
        build: (a, t) => [dr('2100', a, t.walletId), cr('2300', a)],
      });
      break;
    case 'returned_transfer':
      out.push({
        key: 'returned_release',
        kind: 'suspense_release',
        title: 'Credit returned funds to the wallet',
        description: 'Release 2120 Returned transfers to the customer wallet; move the funds Pre-fund → Safeguard (Business rule awaiting client confirmation).',
        defaultAmount: amt,
        followUp: 'returned_release',
        target: { walletId: w },
        build: (a, t) => [dr('2120', a), cr('2100', a, t.walletId)],
      });
      break;
    case 'transfer_fee_mismatch':
      out.push({
        key: 'write_off_fee',
        kind: 'write_off',
        title: 'Write off the fee difference',
        description: 'Expense the unexpected bank fee difference held in 2300 Suspense.',
        defaultAmount: amt,
        followUp: 'none',
        target: {},
        build: (a) => [dr('5900', a), cr('2300', a)],
      });
      break;
    case 'cashback_calc_mismatch':
      out.push({
        key: 'cashback_align',
        kind: 'adjustment',
        title: 'Align pending cashback to the campaign amount',
        description: 'Increase the pending cashback by the difference (pending state awaiting client confirmation).',
        defaultAmount: amt,
        followUp: 'cashback_align',
        target: { walletId: w },
        build: (a, t) => [dr('5200', a), cr('2400', a, t.walletId)],
      });
      break;
    case 'clawback_shortfall':
      out.push({
        key: 'write_off_clawback',
        kind: 'write_off',
        title: 'Write off unrecovered cashback',
        description: 'Reclassify the cashback that could not be clawed back to write-offs.',
        defaultAmount: amt,
        followUp: 'none',
        target: {},
        build: (a) => [dr('5900', a), cr('5200', a)],
      });
      break;
    case 'settled_amount_mismatch':
      out.push({
        key: 'goodwill_difference',
        kind: 'adjustment',
        title: 'Goodwill credit of the difference',
        description: 'Credit the customer the difference between settled and authorized amounts.',
        defaultAmount: Math.abs(amt),
        followUp: 'none',
        target: { walletId: w },
        build: (a, t) => [dr('5900', a), cr('2100', a, t.walletId)],
      });
      break;
    case 'misrouted':
      out.push({
        key: 'reroute',
        kind: 'adjustment',
        title: 'Re-route settlement value to the international account',
        description: 'Move the settlement value from Visa Settlement to the dedicated international account to match the actual route (simulated).',
        defaultAmount: amt,
        followUp: 'bank_transfer',
        target: { from: '1150', to: '1170' },
        build: (a) => [dr('1170', a), cr('1150', a)],
      });
      break;
    case 'unmatched_refund':
      out.push({
        key: 'refund_release',
        kind: 'suspense_release',
        title: 'Match refund to customer and release from suspense',
        description: 'Move the refund from 2300 Suspense to 2130 Refund pending for the identified customer; the refund then continues (Safeguard before customer).',
        defaultAmount: amt,
        needsWallet: true,
        followUp: 'refund_release',
        target: { walletId: w },
        build: (a, t) => [dr('2300', a), cr('2130', a, t.walletId)],
      });
      break;
    case 'refund_exceeds_purchase':
      out.push({
        key: 'excess_release',
        kind: 'suspense_release',
        title: 'Release excess refund to the customer',
        description: 'Credit the excess held in 2300 Suspense to the customer (only if the merchant confirms the larger refund).',
        defaultAmount: amt,
        followUp: 'none',
        target: { walletId: String(exc.data.walletId ?? w ?? '') },
        build: (a, t) => [dr('2300', a), cr('2100', a, t.walletId)],
      });
      out.push({
        key: 'excess_return',
        kind: 'suspense_release',
        title: 'Return the excess to the scheme',
        description: 'Return the excess held in suspense out of Safeguard to the Visa network (simulated) when the merchant confirms an error.',
        defaultAmount: amt,
        followUp: 'bank_transfer',
        target: { from: '1100', to: 'EXT:VISA' },
        build: (a) => [dr('2300', a), cr('1100', a)],
      });
      break;
    case 'interchange_return_mismatch':
      out.push({
        key: 'interchange_topup',
        kind: 'adjustment',
        title: 'Return the remaining interchange to the customer',
        description: 'Reverse the remaining interchange income to the customer and fund Safeguard from Operational (amount and purpose to be confirmed).',
        defaultAmount: amt,
        followUp: 'bank_transfer',
        target: { walletId: String(exc.data.walletId ?? w ?? ''), from: '1140', to: '1100' },
        build: (a, t) => [dr('4200', a), cr('2100', a, t.walletId), dr('1100', a), cr('1140', a)],
      });
      break;
    case 'bank_mirror_mismatch': {
      const account = exc.account ?? '1140';
      const signed = Number(exc.data.signedAmount ?? -amt);
      out.push({
        key: 'record_bank_entry',
        kind: 'adjustment',
        title: signed < 0 ? 'Record the bank debit in the ledger' : 'Record the bank credit in suspense',
        description: signed < 0 ? 'Recognise the bank-only debit (e.g. bank charges) and link it to the bank record.' : 'Recognise the unexplained bank credit in suspense pending investigation.',
        defaultAmount: amt,
        followUp: 'link_bank_record',
        target: { bankRecordId: String(exc.data.bankRecordId ?? ''), account },
        build: (a) => (signed < 0 ? [dr('5900', a), cr(account, a)] : [dr(account, a), cr('2300', a)]),
      });
      break;
    }
    case 'safeguarding_shortfall':
      out.push({
        key: 'fund_shortfall',
        kind: 'adjustment',
        title: 'Fund the shortfall from Operational',
        description: 'Simulated transfer Operational → Safeguard for the shortfall amount. Real funding requires bank execution outside the prototype.',
        defaultAmount: amt,
        followUp: 'bank_transfer',
        target: { from: '1140', to: '1100' },
        build: (a) => [dr('1100', a), cr('1140', a)],
      });
      break;
    default:
      break;
  }
  return out;
}

/** Accounts offered for a custom adjustment. */
export const ADJUSTABLE_ACCOUNTS = ['1100', '1110', '1120', '1130', '1140', '1150', '1160', '1170', '1200', '1210', '2100', '2105', '2110', '2120', '2130', '2200', '2300', '2400', '2500', '4100', '4200', '5100', '5200', '5300', '5900'];

export function suspenseBalance(S: DemoState): Minor {
  return -rawBal(S, '2300');
}
