import type { UseCase } from '../engine/types';
import { API_BY_KEY } from './apis';
import { TOOL_STEPS } from './catalog';

/**
 * Feasibility of each journey against the bank's 10 APIs + 2 webhooks, the four vendor
 * services, partner-bank feeds and internal services. Interfaces are derived from the
 * tool catalog (every step’s API list); the verdict and dependency are the desk-check result.
 */
export type Verdict = 'feasible' | 'confirm' | 'vendor';

export const VERDICT_LABEL: Record<Verdict, string> = {
  feasible: 'Feasible',
  confirm: 'Feasible — to confirm',
  vendor: 'Depends on vendor',
};

export interface FeasibilityRow {
  id: string;
  journey: string;
  verdict: Verdict;
  dependsOn: string;
  bank: string[];
  vendors: string[];
  partner: string[];
  internal: string[];
  steps: number;
}

const JOURNEYS: Array<{ id: string; journey: string; match: (key: string, uc: UseCase) => boolean; verdict: Verdict; dependsOn: string }> = [
  { id: 'ONB', journey: 'Onboarding — wallet, IBAN and virtual card', match: (k, uc) => uc === 'ONB' || k === 'card.issue' || k === 'card.pin', verdict: 'confirm', dependsOn: 'UAE Pass and AML vendors; card issued by the issuer processor; VIBAN naming and limits to confirm.' },
  { id: 'UC1', journey: 'UC1 · Add money by card', match: (_k, uc) => uc === 'UC1', verdict: 'confirm', dependsOn: 'Acquirer / gateway; Transfers API must move money between the programme’s own accounts.' },
  { id: 'UC2', journey: 'UC2 · Bank transfer in (VIBAN)', match: (_k, uc) => uc === 'UC2', verdict: 'feasible', dependsOn: 'Rails that reach a VIBAN (UAEFTS / instant / SWIFT) to confirm.' },
  { id: 'UC3', journey: 'UC3 · Send to a bank account', match: (_k, uc) => uc === 'UC3', verdict: 'confirm', dependsOn: 'Beneficiary Validation for other UAE banks; payment rail and cut-offs.' },
  { id: 'UC4', journey: 'UC4 · Cashback', match: (_k, uc) => uc === 'UC4', verdict: 'feasible', dependsOn: 'Who funds cashback (business decision).' },
  { id: 'UC5', journey: 'UC5 · Card purchase and refund', match: (k, uc) => uc === 'UC5' && !k.startsWith('card.'), verdict: 'vendor', dependsOn: 'Issuer processor (authorization, settlement and refund files), BIN sponsor, FAB feed. ENBD APIs only move money between accounts.' },
  { id: 'CARD', journey: 'Card servicing — PIN, phone wallets, physical card, ATM, block/replace, disputes', match: (k) => k.startsWith('card.') && k !== 'card.issue', verdict: 'vendor', dependsOn: 'All through the issuer processor (Visa token service, card bureau, Visa disputes). Fees use the Transfers API.' },
  { id: 'UC6', journey: 'UC6 · Wallet to wallet (incl. QR)', match: (_k, uc) => uc === 'UC6', verdict: 'feasible', dependsOn: 'Internal ledger only — no bank movement.' },
  { id: 'OPS', journey: 'Operations — reconciliation, safeguarding, exceptions', match: (_k, uc) => uc === 'OPS', verdict: 'confirm', dependsOn: 'FAB and international settlement statements: format and channel to confirm.' },
];

export function feasibility(): FeasibilityRow[] {
  return JOURNEYS.map((j) => {
    const steps = TOOL_STEPS.filter((s) => j.match(s.key, s.useCase));
    const bank = new Set<string>();
    const vendors = new Set<string>();
    const partner = new Set<string>();
    const internal = new Set<string>();
    for (const s of steps) {
      for (const k of s.apis) {
        const a = API_BY_KEY[k];
        if (!a) continue;
        if (a.group === 'bank_api' || a.group === 'bank_webhook') bank.add(a.product ?? a.name);
        else if (a.group === 'vendor') vendors.add(a.vendor ?? a.name);
        else if (a.group === 'partner_feed') partner.add(a.key === 'fab_feed' ? 'FAB settlement feed' : 'International settlement statement');
        else internal.add(a.name);
      }
    }
    return { id: j.id, journey: j.journey, verdict: j.verdict, dependsOn: j.dependsOn, bank: [...bank], vendors: [...vendors], partner: [...partner], internal: [...internal], steps: steps.length };
  });
}
