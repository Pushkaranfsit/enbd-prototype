import type { Classification } from '../config/business';
import type { ClientQuoteKey } from '../engine/clientProcess';
import type { UseCase } from '../engine/types';

export type ApiDirection = 'Outbound' | 'Inbound' | 'Internal';
export type ApiType =
  | 'Request/response'
  | 'Redirect + callback'
  | 'Webhook'
  | 'Notification'
  | 'File'
  | 'Statement / account transactions'
  | 'Internal call'
  | 'Batch / reconciliation job'
  | 'Event consumer';

/** Register grouping: the bank's API Souq APIs and webhooks, vendor services, partner-bank feeds, internal services. */
export type ApiGroup = 'bank_api' | 'bank_webhook' | 'vendor' | 'partner_feed' | 'internal';

export interface ApiRef {
  key: string;
  group?: ApiGroup;
  /** Product name in the bank's API catalogue (API Souq). */
  product?: string;
  /** API Souq domain, e.g. "Account Services". */
  domain?: string;
  /** For vendor interfaces: which vendor service provides it. */
  vendor?: string;
  name: string;
  purpose: string;
  caller: string;
  receiver: string;
  direction: ApiDirection;
  type: ApiType;
  /** Only filled when documented; otherwise "requires confirmation". */
  endpoint: string;
  method: string;
  internalService: string;
  status: Classification;
  kind: 'External API' | 'Vendor' | 'Webhook / notification' | 'File / statement ingestion' | 'Internal platform service' | 'Reconciliation job';
  usedIn: UseCase[];
  notes?: string;
}

export interface LedgerRow {
  debit: string;
  credit: string;
  amount: string;
  condition: string;
  why: string;
  awaiting?: boolean;
  kind?: 'posted' | 'hold' | 'pending' | 'reversal' | 'adjustment';
}

export interface ToolStep {
  key: string;
  title: string;
  useCase: UseCase;
  edge?: boolean;
  overview: { what: string; why: string; owner: string; customerSees: string };
  /** Keys into the API register. Use [] for steps with no external interface. */
  apis: string[];
  /** Per-step usage note for the APIs tab (e.g. "called once per top-up"). */
  apiNote?: string;
  ledger: { rows: LedgerRow[]; holds?: string; reversal: string; reference: string; note?: string };
  bank: {
    moves: boolean;
    quoteKeys?: ClientQuoteKey[];
    source?: string;
    destination?: string;
    timing?: string;
    confirmation?: string;
    expectedRecord?: string;
    mirrorEffect?: string;
    note?: string;
  };
  recon: { records: string; matching: string; checks: string; expected: string; exceptionCondition: string; recovery: string };
  errors: {
    failure: string;
    customerMessage: string;
    internalStatus: string;
    retry: string;
    duplicatePrevention: string;
    reversal: string;
    opsAction: string;
  };
  status: Classification[];
  statusNotes?: string[];
}
