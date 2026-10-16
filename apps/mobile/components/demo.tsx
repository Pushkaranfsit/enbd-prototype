'use client';

import { FlaskConical, Play, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ATM_LOCATION_LABEL,
  cardForWallet,
  decodeSync,
  EXTERNAL_ACTOR,
  fictionalViban,
  makeIban,
  parseMajorInput,
  txnActions,
  UNMAPPED_VIBAN,
  walletTransactions,
  type AtmLocation,
  type Command,
  type UC1Scenario,
  type UC2Scenario,
  type UC3Scenario,
  type UC5AuthScenario,
  type UC4EarnScenario,
  type UC6Scenario,
} from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, inputCls, useToast } from '@wallet/core/ui';
import { DEMO_PASSWORD, useSession } from './session';

/* ------------------------------------------------------------ next outcomes */

export interface Outcomes {
  uc1: UC1Scenario | 'duplicate';
  uc3: UC3Scenario | 'duplicate';
  uc6: UC6Scenario | 'duplicate';
  uaepass: 'verified' | 'failed';
  aml: 'cleared' | 'pending' | 'manual_review' | 'rejected';
}

const DEFAULT_OUTCOMES: Outcomes = { uc1: 'success', uc3: 'success', uc6: 'success', uaepass: 'verified', aml: 'cleared' };
const OKEY = 'wallet-platform-demo:mobile-outcomes';

const OutcomeCtx = createContext<{ outcomes: Outcomes; setOutcome: <K extends keyof Outcomes>(k: K, v: Outcomes[K]) => void } | null>(null);

export function OutcomesProvider({ children }: { children: ReactNode }) {
  const [outcomes, set] = useState<Outcomes>(DEFAULT_OUTCOMES);
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(OKEY);
      if (raw) set({ ...DEFAULT_OUTCOMES, ...(JSON.parse(raw) as Partial<Outcomes>) });
    } catch {
      /* ignore */
    }
  }, []);
  const setOutcome = useCallback(<K extends keyof Outcomes>(k: K, v: Outcomes[K]) => {
    set((o) => {
      const next = { ...o, [k]: v };
      try {
        window.sessionStorage.setItem(OKEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);
  const value = useMemo(() => ({ outcomes, setOutcome }), [outcomes, setOutcome]);
  return <OutcomeCtx.Provider value={value}>{children}</OutcomeCtx.Provider>;
}

export function useOutcomes() {
  const v = useContext(OutcomeCtx);
  if (!v) throw new Error('useOutcomes outside provider');
  return v;
}

const OUTCOME_OPTIONS: { [K in keyof Outcomes]: Array<[Outcomes[K], string]> } = {
  uc1: [
    ['success', 'Success'],
    ['declined', 'Declined'],
    ['3ds_failed', '3-D Secure failed'],
    ['capture_pending', 'Capture pending'],
    ['capture_failed', 'Capture failed'],
    ['timeout', 'Gateway timeout'],
    ['credit_missing', 'Charged, wallet credit missing'],
    ['duplicate', 'Double tap (idempotent)'],
  ],
  uc3: [
    ['success', 'Success'],
    ['rejected', 'Rejected by bank'],
    ['timeout', 'API timeout'],
    ['accepted_unconfirmed', 'Accepted, debit unconfirmed'],
    ['fee_mismatch', 'Bank fee differs'],
    ['duplicate', 'Double tap (idempotent)'],
  ],
  uc6: [
    ['success', 'Success'],
    ['timeout', 'Timeout'],
    ['post_failure', 'Posting failure'],
    ['suspicious', 'Held for review'],
    ['duplicate', 'Double tap (idempotent)'],
  ],
  uaepass: [
    ['verified', 'Verified'],
    ['failed', 'Failed'],
  ],
  aml: [
    ['cleared', 'Cleared'],
    ['pending', 'Pending'],
    ['manual_review', 'Possible match (manual review)'],
    ['rejected', 'Rejected'],
  ],
};

const OUTCOME_LABEL: Record<keyof Outcomes, string> = { uaepass: 'UAE Pass', aml: 'Screening', uc1: 'Card top-up', uc3: 'Send to bank', uc6: 'Send to wallet' };

/* ------------------------------------------------------------ floating button */

export function DemoButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-0 top-[22%] z-40 flex items-center gap-1 rounded-l-lg bg-slate-900/75 px-1 py-2 text-[10px] font-medium text-white shadow-lift backdrop-blur [writing-mode:vertical-rl] md:bottom-6 md:right-6 md:top-auto md:rounded-full md:px-3 md:py-1.5 md:text-[11px] md:[writing-mode:horizontal-tb]"
        aria-label="Open demo controls"
        data-testid="demo-button"
      >
        <FlaskConical size={12} className="rotate-90 md:rotate-0" /> Demo
      </button>
      {open && (
        <div className="fixed inset-0 z-[75] bg-slate-900/40" onClick={() => setOpen(false)}>
          <aside
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-surface-muted p-3 md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[380px] md:rounded-none"
            onClick={(e) => e.stopPropagation()}
            aria-label="Demo controls"
          >
            <div className="mb-2 flex items-center">
              <h2 className="flex-1 text-sm font-semibold">Demo controls</h2>
              <span className="mr-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Prototype · simulated</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close demo controls" className="rounded-md p-1">
                <X size={18} />
              </button>
            </div>
            <DemoPanel onDone={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-white p-3 shadow-card">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function Sel<T extends string>({ value, onChange, options, label, testid }: { value: T; onChange: (v: T) => void; options: Array<[T, string]>; label: string; testid?: string }) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-28 shrink-0 text-ink-muted">{label}</span>
      <select className={cx(inputCls, 'h-8 py-0 text-xs')} value={value} onChange={(e) => onChange(e.target.value as T)} data-testid={testid}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

const MERCHANTS: Array<{ id: string; label: string; merchant: string; country: string; currency: string; mcc: string; channel: 'in_store' | 'online'; rate?: number }> = [
  { id: 'cafe', label: 'Café (in store)', merchant: 'Sunrise Coffee Roasters', country: 'AE', currency: 'AED', mcc: '5814', channel: 'in_store' },
  { id: 'grocery', label: 'Supermarket (in store)', merchant: 'Fresh Fields Market', country: 'AE', currency: 'AED', mcc: '5411', channel: 'in_store' },
  { id: 'online', label: 'Online shop (UAE)', merchant: 'Souq Lane Online', country: 'AE', currency: 'AED', mcc: '5311', channel: 'online' },
  { id: 'intl', label: 'Online shop (UK, GBP)', merchant: 'Harbour Books, London', country: 'GB', currency: 'GBP', mcc: '5942', channel: 'online', rate: 4.72 },
];

type BankSim = UC2Scenario | 'missing_ref' | 'wrong_currency' | 'unmapped' | 'inactive';

export function DemoPanel({ onDone }: { onDone?: () => void }) {
  const { state, dispatch, reset, exportCode, importPayload } = useDemo();
  const session = useSession();
  const { outcomes, setOutcome } = useOutcomes();
  const toast = useToast();
  const router = useRouter();
  const w = session.wallet;
  const card = w ? cardForWallet(state, w.id) : undefined;
  const [bankAmt, setBankAmt] = useState('2500');
  const [bankSim, setBankSim] = useState<BankSim>('normal');
  const [shop, setShop] = useState(MERCHANTS[0].id);
  const [shopAmt, setShopAmt] = useState('120');
  const [shopOutcome, setShopOutcome] = useState<UC5AuthScenario>('approved');
  const [phonePay, setPhonePay] = useState(false);
  const [atm, setAtm] = useState<AtmLocation>('uae');
  const [atmAmt, setAtmAmt] = useState('500');
  const [cb, setCb] = useState<UC4EarnScenario | 'duplicate'>('normal');
  const [code, setCode] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const ext = EXTERNAL_ACTOR;

  const run = (cmd: Command, okMsg: string) => {
    const r = dispatch(cmd, ext);
    toast(r.ok ? (r.message ?? okMsg) : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
    return r;
  };

  const sendBank = () => {
    if (!w) return;
    const minor = parseMajorInput(bankAmt) ?? 0;
    let viban = w.viban;
    if (bankSim === 'unmapped') viban = UNMAPPED_VIBAN.slice(0, -2) + String((Date.now() % 89) + 10);
    if (bankSim === 'inactive') viban = fictionalViban('WAL-100006');
    run(
      {
        type: 'UC2_INCOMING_CREDIT',
        viban,
        amount: minor,
        currency: bankSim === 'wrong_currency' ? 'USD' : 'AED',
        reference: bankSim === 'missing_ref' ? undefined : 'Wallet top-up',
        senderName: session.customer?.name ?? 'Sender',
        senderIban: makeIban('AE', '303', '0006660001112223'),
        notificationId: `NTF-${Date.now().toString(36).toUpperCase()}`,
        scenario: (['late', 'credit_missing', 'sweep_unconfirmed', 'amount_mismatch'].includes(bankSim) ? bankSim : 'normal') as UC2Scenario,
      },
      'Bank transfer received',
    );
  };

  const pay = () => {
    if (!w || !card) return;
    const m = MERCHANTS.find((x) => x.id === shop)!;
    const aed = parseMajorInput(shopAmt) ?? 0;
    run(
      {
        type: 'UC5_AUTHORIZE',
        walletId: w.id,
        cardId: card.id,
        merchant: m.merchant,
        merchantCountry: m.country,
        mcc: m.mcc,
        channel: m.channel,
        originalAmount: m.rate ? Math.round(aed / m.rate) : aed,
        originalCurrency: m.currency,
        amount: aed,
        scenario: shopOutcome,
        authId: `AUTH-${Date.now().toString(36).toUpperCase()}`,
        linkCashback: m.country === 'AE',
        wallet: phonePay && m.channel === 'in_store' ? (card.tokens[0]?.wallet ?? 'apple_pay') : undefined,
      },
      'Card payment sent by the merchant',
    );
  };

  const withdraw = () => {
    if (!w || !card) return;
    const aed = parseMajorInput(atmAmt) ?? 0;
    run(
      {
        type: 'UC5_AUTHORIZE',
        walletId: w.id,
        cardId: card.id,
        merchant: `ATM withdrawal — ${ATM_LOCATION_LABEL[atm]}`,
        merchantCountry: atm === 'own' || atm === 'uae' ? 'AE' : atm === 'gcc' ? 'SA' : 'GB',
        mcc: '6011',
        channel: 'atm',
        originalAmount: aed,
        originalCurrency: 'AED',
        amount: aed,
        scenario: 'approved',
        authId: `AUTH-ATM-${Date.now().toString(36).toUpperCase()}`,
        atmLocation: atm,
      },
      'ATM withdrawal authorised',
    );
  };

  const pending = w
    ? walletTransactions(state, w.id)
        .filter((t) => t.walletId === w.id)
        .map((t) => ({ t, actions: txnActions(state, t).filter((a) => !a.adminOnly) }))
        .filter((x) => x.actions.length)
        .slice(0, 8)
    : [];
  const bens = session.customer ? Object.values(state.beneficiaries).filter((b) => b.customerId === session.customer!.id && (b.screening === 'pending' || !b.coolingOffComplete)) : [];
  const customers = Object.values(state.customers).sort((a, b) => a.id.localeCompare(b.id));

  return (
    <div className="space-y-3 text-sm">
      <Box title="Customer">
        <select
          className={cx(inputCls, 'h-9 py-0 text-xs')}
          value={session.customerId ?? ''}
          data-testid="demo-persona"
          onChange={(e) => {
            session.setCustomerId(e.target.value || null);
            const c = state.customers[e.target.value];
            router.push(c?.walletId ? '/home' : e.target.value ? '/onboarding' : '/');
            onDone?.();
          }}
        >
          <option value="">— Signed out —</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.walletId ? '' : '(onboarding)'}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-ink-faint">Password: {DEMO_PASSWORD}</p>
      </Box>

      <Box title="Next result of customer actions">
        {(Object.keys(OUTCOME_OPTIONS) as Array<keyof Outcomes>).map((k) => (
          <Sel key={k} label={OUTCOME_LABEL[k]} value={outcomes[k] as string} onChange={(v) => setOutcome(k, v as never)} options={OUTCOME_OPTIONS[k] as Array<[string, string]>} testid={`outcome-${k}`} />
        ))}
      </Box>

      {w && (
        <Box title="Outside events">
          <div className="space-y-1.5 rounded-lg bg-surface-muted p-2">
            <div className="text-xs font-medium">Bank transfer in</div>
            <div className="flex gap-2">
              <input className={cx(inputCls, 'h-8 w-24 py-0 text-xs')} value={bankAmt} onChange={(e) => setBankAmt(e.target.value)} aria-label="Transfer amount" />
              <select className={cx(inputCls, 'h-8 py-0 text-xs')} value={bankSim} onChange={(e) => setBankSim(e.target.value as BankSim)} aria-label="Transfer scenario">
                <option value="normal">Matched</option>
                <option value="missing_ref">No reference</option>
                <option value="wrong_currency">Wrong currency</option>
                <option value="amount_mismatch">Amount mismatch</option>
                <option value="late">Late notification</option>
                <option value="credit_missing">Wallet credit missing</option>
                <option value="sweep_unconfirmed">Sweep unconfirmed</option>
                <option value="unmapped">Unknown VIBAN</option>
                <option value="inactive">Closed VIBAN</option>
              </select>
            </div>
            <Button size="sm" className="w-full" onClick={sendBank} data-testid="sim-bank-in">
              Send bank transfer
            </Button>
          </div>

          {card && (
            <div className="space-y-1.5 rounded-lg bg-surface-muted p-2">
              <div className="text-xs font-medium">Card payment at a merchant</div>
              <div className="flex gap-2">
                <select className={cx(inputCls, 'h-8 py-0 text-xs')} value={shop} onChange={(e) => setShop(e.target.value)} aria-label="Merchant">
                  {MERCHANTS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <input className={cx(inputCls, 'h-8 w-20 py-0 text-xs')} value={shopAmt} onChange={(e) => setShopAmt(e.target.value)} aria-label="Amount (AED)" />
              </div>
              <div className="flex items-center gap-2">
                <select className={cx(inputCls, 'h-8 py-0 text-xs')} value={shopOutcome} onChange={(e) => setShopOutcome(e.target.value as UC5AuthScenario)} aria-label="Authorization result">
                  <option value="approved">Approved</option>
                  <option value="declined">Declined by processor</option>
                  <option value="timeout">Timeout</option>
                  <option value="duplicate_notification">Duplicate message</option>
                </select>
                <label className="flex shrink-0 items-center gap-1 text-[11px]">
                  <input type="checkbox" checked={phonePay} onChange={(e) => setPhonePay(e.target.checked)} /> Phone
                </label>
              </div>
              <Button size="sm" className="w-full" onClick={pay} data-testid="sim-purchase">
                Merchant charges the card
              </Button>
            </div>
          )}

          {card && (
            <div className="space-y-1.5 rounded-lg bg-surface-muted p-2">
              <div className="text-xs font-medium">ATM (physical card)</div>
              <div className="flex gap-2">
                <select className={cx(inputCls, 'h-8 py-0 text-xs')} value={atm} onChange={(e) => setAtm(e.target.value as AtmLocation)} aria-label="ATM location">
                  {(Object.keys(ATM_LOCATION_LABEL) as AtmLocation[]).map((k) => (
                    <option key={k} value={k}>
                      {ATM_LOCATION_LABEL[k]}
                    </option>
                  ))}
                </select>
                <input className={cx(inputCls, 'h-8 w-20 py-0 text-xs')} value={atmAmt} onChange={(e) => setAtmAmt(e.target.value)} aria-label="ATM amount (AED)" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" onClick={withdraw} data-testid="sim-atm">
                  Withdraw
                </Button>
                <Button size="sm" variant="secondary" onClick={() => run({ type: 'CARD_ATM_BALANCE', cardId: card.id, location: atm }, 'Balance enquiry done')}>
                  Balance enquiry
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-1.5 rounded-lg bg-surface-muted p-2">
            <div className="text-xs font-medium">Cashback event (partner offer)</div>
            <div className="flex gap-2">
              <select className={cx(inputCls, 'h-8 py-0 text-xs')} value={cb} onChange={(e) => setCb(e.target.value as UC4EarnScenario | 'duplicate')} aria-label="Cashback result">
                <option value="normal">Eligible</option>
                <option value="not_eligible">Not eligible</option>
                <option value="calc_mismatch">Calculation mismatch</option>
                <option value="duplicate">Duplicate trigger</option>
              </select>
              <Button
                size="sm"
                onClick={() => {
                  const prev = walletTransactions(state, w.id).find((t) => t.kind === 'cashback');
                  const dup = cb === 'duplicate' && prev;
                  const ref = dup ? String(prev.meta.purchaseRef) : `POS-${Date.now().toString(36).toUpperCase()}`;
                  run(
                    {
                      type: 'UC4_EARN',
                      walletId: w.id,
                      merchant: dup ? String(prev.meta.merchant) : 'Marina Fitness Club',
                      purchaseAmount: dup ? Number(prev.meta.purchaseAmount) : 42000,
                      purchaseRef: ref,
                      scenario: cb === 'duplicate' ? 'normal' : cb,
                      idempotencyKey: dup ? String(prev.idempotencyKey) : `CB-${ref}`,
                    },
                    'Cashback event processed',
                  );
                }}
              >
                Send
              </Button>
            </div>
          </div>

          {card?.physical && ['ordered', 'dispatched'].includes(card.physical.status) && (
            <Button size="sm" variant="secondary" className="w-full" data-testid="sim-card-delivery" onClick={() => run({ type: 'CARD_PHYSICAL_STATUS', cardId: card.id, status: card.physical!.status === 'ordered' ? 'dispatched' : 'delivered' }, 'Card status updated')}>
              Physical card {card.physical.status === 'ordered' ? 'dispatched' : 'delivered'}
            </Button>
          )}

          {bens.map((b) => (
            <div key={b.id} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate">{b.name}</span>
              {b.screening === 'pending' && (
                <Button size="sm" variant="secondary" onClick={() => run({ type: 'UC3_BENEFICIARY_UPDATE', beneficiaryId: b.id, screening: 'cleared' }, 'Screening cleared')}>
                  Clear screening
                </Button>
              )}
              {!b.coolingOffComplete && (
                <Button size="sm" variant="secondary" onClick={() => run({ type: 'UC3_BENEFICIARY_UPDATE', beneficiaryId: b.id, coolingOffComplete: true }, 'Cooling-off ended')}>
                  End cooling-off
                </Button>
              )}
            </div>
          ))}
        </Box>
      )}

      {pending.length > 0 && (
        <Box title="Move time forward">
          {pending.map(({ t, actions }) => (
            <div key={t.id} className="rounded-lg bg-surface-muted p-2">
              <div className="truncate text-xs font-medium">{t.title}</div>
              {actions.slice(0, 2).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`sim-${a.id}`}
                  onClick={() => run(a.build(a.options?.[0]?.value ?? ''), 'Done')}
                  className="mt-1 flex w-full items-center gap-1.5 rounded-md bg-white px-2 py-1.5 text-left text-[11px] text-ink hover:bg-brand-soft"
                >
                  <Play size={11} className="shrink-0 text-brand" />
                  <span className="flex-1">{a.label}</span>
                  {a.tday && <span className="text-ink-faint">{a.tday}</span>}
                </button>
              ))}
            </div>
          ))}
        </Box>
      )}

      <Box title="Data">
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(exportCode());
                toast('Sync code copied — paste it in the admin panel.', 'success');
              } catch {
                toast('Clipboard unavailable.', 'error');
              }
            }}
          >
            Copy sync code
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="reset-demo"
            onClick={() => {
              if (!confirmReset) return setConfirmReset(true);
              setConfirmReset(false);
              reset();
              router.push(session.customerId && state.customers[session.customerId]?.walletId ? '/home' : '/');
              onDone?.();
            }}
          >
            {confirmReset ? 'Tap again to reset' : 'Reset demo'}
          </Button>
        </div>
        <div className="flex gap-2">
          <input className={cx(inputCls, 'h-8 py-0 font-mono text-[11px]')} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste sync code" aria-label="Paste sync code" />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const p = decodeSync(code.trim());
              if (!p) return toast('Invalid sync code', 'error');
              toast(`Imported ${importPayload(p)} event(s).`, 'success');
              setCode('');
            }}
          >
            Import
          </Button>
        </div>
      </Box>
    </div>
  );
}
