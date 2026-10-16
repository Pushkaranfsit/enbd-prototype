import { CARD_STEPS } from './cat-card';
import { ONBOARDING_STEPS } from './cat-onboarding';
import { OPS_STEPS } from './cat-ops';
import { UC1_STEPS } from './cat-uc1';
import { UC2_STEPS } from './cat-uc2';
import { UC3_STEPS } from './cat-uc3';
import { UC4_STEPS } from './cat-uc4';
import { UC5_STEPS } from './cat-uc5';
import { UC6_STEPS } from './cat-uc6';
import { noBank, noLedger } from './helpers';
import type { ToolStep } from './types';

export const TOOL_STEPS: ToolStep[] = [
  ...ONBOARDING_STEPS,
  ...UC1_STEPS,
  ...UC2_STEPS,
  ...UC3_STEPS,
  ...UC4_STEPS,
  ...UC5_STEPS,
  ...CARD_STEPS,
  ...UC6_STEPS,
  ...OPS_STEPS,
];

const BY_KEY: Record<string, ToolStep> = Object.fromEntries(TOOL_STEPS.map((s) => [s.key, s]));

/** Timeline step keys that share a tool entry with an edge case. */
const ALIASES: Record<string, string> = {
  'uc1.chargeback': 'uc1.edge.chargeback',
  'uc3.returned': 'uc3.edge.returned',
  'uc6.reversal': 'uc6.edge.reversal',
  'uc5.route_fab': 'uc5.route',
  adj: 'adm.mc.approve',
};

export function getToolStep(key: string): ToolStep {
  const hit = BY_KEY[key] ?? BY_KEY[ALIASES[key] ?? ''];
  if (hit) return hit;
  return {
    key,
    title: key,
    useCase: 'OPS',
    overview: { what: 'No specific documentation for this step.', why: '—', owner: '—', customerSees: '—' },
    apis: [],
    ledger: noLedger('—'),
    bank: noBank(),
    recon: { records: '—', matching: '—', checks: '—', expected: '—', exceptionCondition: '—', recovery: '—' },
    errors: { failure: '—', customerMessage: '—', internalStatus: '—', retry: '—', duplicatePrevention: '—', reversal: '—', opsAction: '—' },
    status: ['illustrative'],
  };
}

export function hasToolStep(key: string): boolean {
  return !!(BY_KEY[key] ?? BY_KEY[ALIASES[key] ?? '']);
}
