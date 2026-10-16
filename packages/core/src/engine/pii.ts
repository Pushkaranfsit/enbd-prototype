import { formatIban, maskIban } from './validation';
import type { DemoState } from './types';

/**
 * Personal-data protection for the admin panel.
 * The admin panel only ever receives a redacted copy of the demo state; full values
 * are shown only after an audited, permission-checked reveal (see PII_REVEAL).
 */

const DOT = '•';

export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 1 ? w : w[0] + DOT.repeat(Math.min(w.length - 1, 6))))
    .join(' ');
}

export function maskEmail(email: string): string {
  const [user, domain = ''] = email.split('@');
  const [host, ...rest] = domain.split('.');
  return `${user.slice(0, 1)}${DOT.repeat(4)}@${host.slice(0, 1)}${DOT.repeat(4)}${rest.length ? '.' + rest.join('.') : ''}`;
}

export function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  const last = digits.slice(-4);
  const cc = mobile.trim().startsWith('+') ? mobile.trim().split(/\s+/)[0] : '';
  return `${cc ? cc + ' ' : ''}${DOT.repeat(2)} ${DOT.repeat(3)} ${last}`;
}

export function maskIbanText(iban: string): string {
  return maskIban(iban.replace(/\s+/g, ''));
}

interface Pair {
  from: string;
  to: string;
}

function collectPairs(S: DemoState): Pair[] {
  const pairs: Pair[] = [];
  const add = (from: string | undefined, to: string) => {
    if (from && from.trim().length >= 3 && from !== to) pairs.push({ from, to });
  };
  for (const c of Object.values(S.customers)) {
    add(c.name, maskName(c.name));
    add(c.email, maskEmail(c.email));
    add(c.mobile, maskMobile(c.mobile));
  }
  for (const b of Object.values(S.beneficiaries)) {
    add(b.name, maskName(b.name));
    add(b.iban, maskIbanText(b.iban));
    add(formatIban(b.iban), maskIbanText(b.iban));
  }
  for (const w of Object.values(S.wallets)) {
    add(w.viban, maskIbanText(w.viban));
    add(formatIban(w.viban), maskIbanText(w.viban));
  }
  for (const k of Object.values(S.cards)) add(k.holder, maskName(k.holder));
  for (const t of Object.values(S.transactions)) {
    for (const [key, v] of Object.entries(t.meta)) {
      if (typeof v !== 'string') continue;
      if (/iban/i.test(key)) {
        add(v, maskIbanText(v));
        add(formatIban(v), maskIbanText(v));
      } else if (/name|sender|counterparty|beneficiary|recipient/i.test(key) && !/merchant|bank/i.test(key)) add(v, maskName(v));
    }
  }
  // Longest first so full names are replaced before any shorter overlap.
  const seen = new Set<string>();
  return pairs.filter((p) => (seen.has(p.from) ? false : (seen.add(p.from), true))).sort((a, b) => b.from.length - a.from.length);
}

export type Redactor = (text: string) => string;

const redactorCache = new WeakMap<DemoState, Redactor>();

export function redactor(S: DemoState): Redactor {
  const hit = redactorCache.get(S);
  if (hit) return hit;
  const pairs = collectPairs(S);
  const fn: Redactor = (text) => {
    if (!text) return text;
    let out = text;
    for (const p of pairs) if (out.includes(p.from)) out = out.split(p.from).join(p.to);
    return out;
  };
  redactorCache.set(S, fn);
  return fn;
}

function mapStrings<T>(value: T, r: Redactor): T {
  if (typeof value === 'string') return r(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, r)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = /^(id|txnId|walletId|customerId|eventId|exceptionId|proposalId|movementId|journalId|account|code|ref|reference|refs|journalIds|proposalIds|key|toolKey|stepKey)$/.test(k) ? v : mapStrings(v, r);
    return out as T;
  }
  return value;
}

const redactedCache = new WeakMap<DemoState, DemoState>();

/** A copy of the state with personal data masked everywhere it can appear. IDs are preserved. */
export function redactState(S: DemoState): DemoState {
  const hit = redactedCache.get(S);
  if (hit) return hit;
  const r = redactor(S);
  const R: DemoState = {
    ...S,
    customers: Object.fromEntries(
      Object.entries(S.customers).map(([id, c]) => [id, { ...c, name: maskName(c.name), email: maskEmail(c.email), mobile: maskMobile(c.mobile), approval: mapStrings(c.approval, r), aml: mapStrings(c.aml, r) }]),
    ),
    beneficiaries: Object.fromEntries(Object.entries(S.beneficiaries).map(([id, b]) => [id, { ...b, name: maskName(b.name), iban: maskIbanText(b.iban) }])),
    wallets: Object.fromEntries(Object.entries(S.wallets).map(([id, w]) => [id, { ...w, viban: maskIbanText(w.viban) }])),
    cards: Object.fromEntries(Object.entries(S.cards).map(([id, k]) => [id, { ...k, holder: maskName(k.holder), physical: k.physical ? { ...k.physical, deliverTo: '••••••' } : undefined }])),
    disputes: Object.fromEntries(Object.entries(S.disputes).map(([id, d]) => [id, { ...mapStrings(d, r), details: d.details ? 'Customer note (hidden)' : undefined }])),
    fundingCards: mapStrings(S.fundingCards, r),
    transactions: mapStrings(S.transactions, r),
    journals: mapStrings(S.journals, r),
    holds: mapStrings(S.holds, r),
    pending: mapStrings(S.pending, r),
    bankRecords: mapStrings(S.bankRecords, r),
    movements: mapStrings(S.movements, r),
    external: mapStrings(S.external, r),
    exceptions: mapStrings(S.exceptions, r),
    proposals: mapStrings(S.proposals, r),
    audit: mapStrings(S.audit, r),
    notifications: [],
    results: mapStrings(S.results, r),
  };
  redactedCache.set(S, R);
  return R;
}
