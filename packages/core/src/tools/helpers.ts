import { NO_BANK_MOVEMENT } from '../config/business';
import type { ClientQuoteKey } from '../engine/clientProcess';
import type { LedgerRow, ToolStep } from './types';

export const noBank = (note?: string): ToolStep['bank'] => ({ moves: false, note: note ?? NO_BANK_MOVEMENT });

export function bank(
  quoteKeys: ClientQuoteKey[] | undefined,
  source: string,
  destination: string,
  timing: string,
  extra: Partial<ToolStep['bank']> = {},
): ToolStep['bank'] {
  return {
    moves: true,
    quoteKeys,
    source,
    destination,
    timing,
    confirmation: 'Posted to the bank mirror only when the bank account-transaction record is received. A request alone is never proof that money moved.',
    expectedRecord: `Debit on ${source}; credit on ${destination}`,
    mirrorEffect: `Mirror ${source} decreases; mirror ${destination} increases`,
    ...extra,
  };
}

export function L(
  debit: string,
  credit: string,
  amount: string,
  condition: string,
  why: string,
  extra: Partial<LedgerRow> = {},
): LedgerRow {
  return { debit, credit, amount, condition, why, kind: 'posted', ...extra };
}

export const NONE_POSTED = 'Not applicable — nothing is posted at this step.';

export function noLedger(note: string, reference = 'Transaction ID'): ToolStep['ledger'] {
  return { rows: [], reversal: NONE_POSTED, reference, note };
}

export const STD_DUP = 'Idempotency key / message ID checked before posting — repeated taps or messages never create a second posting.';
