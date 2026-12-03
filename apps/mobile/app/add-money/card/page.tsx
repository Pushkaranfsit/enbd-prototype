'use client';

import { Check, ChevronDown, CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { fmtMoney, parseMajorInput, type FundingCard, type UC1Scenario } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx, useToast } from '@wallet/core/ui';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { AmountInput, Button, Chips, IconTile, newIdemKey, Result, Row, Screen, Section, Sheet } from '@/components/ui';

type Step = 'amount' | 'review' | 'processing' | 'result';

export default function CardTopUpPage() {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const { outcomes } = useOutcomes();
  const toast = useToast();
  const [step, setStep] = useState<Step>('amount');
  const [amount, setAmount] = useState('500');
  const [cardId, setCardId] = useState('');
  const [threeDs, setThreeDs] = useState(false);
  const [idem, setIdem] = useState(() => newIdemKey('UC1'));
  const [txnId, setTxnId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const c = session.customer;
  const w = session.wallet;
  if (!c || !w) return null;
  const cards = Object.values(state.fundingCards).filter((f) => f.customerId === c.id);
  const selected = cards.find((f) => f.id === cardId) ?? cards[0];
  const minor = parseMajorInput(amount) ?? 0;
  const txn = txnId ? state.transactions[txnId] : undefined;
  const tooLow = minor < state.config.topupMin;

  const submit = (scenario: UC1Scenario) => {
    setThreeDs(false);
    setStep('processing');
    setTimeout(() => {
      const dup = outcomes.uc1 === 'duplicate';
      const cmd = { type: 'UC1_TOPUP' as const, walletId: w.id, amount: minor, fundingCardId: selected?.id ?? '', scenario: dup ? 'success' : scenario, idempotencyKey: idem };
      const r = dispatch(cmd, session.customerActor);
      if (dup) {
        const r2 = dispatch(cmd, session.customerActor);
        if (r2.duplicate) toast('Second tap ignored — charged once.', 'info');
      }
      if (!r.ok) {
        setError(r.message ?? 'Top-up failed');
        setStep('amount');
        return;
      }
      setTxnId(r.txnId ?? null);
      setStep('result');
    }, 800);
  };

  return (
    <Screen title="Add money by card" back={step === 'amount' ? '/add-money' : undefined} info="add-card" fill={step === 'amount' || step === 'review'}>
      {step === 'amount' && (
        <>
          {/* top: funding card + hero amount */}
          <div className="flex flex-1 flex-col items-center pt-2">
            <CardPill card={selected} onClick={() => setPicker(true)} />
            <AmountInput value={amount} onChange={setAmount} autoFocus />
            <Chips values={[100, 500, 1000]} current={amount} add onPick={(v) => setAmount(String(v))} />
            {tooLow && <p className="mt-3 text-xs text-ink-muted tabular-nums">Minimum {fmtMoney(state.config.topupMin)}</p>}
            {error && <p className="mt-3 w-full rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-600/15">{error}</p>}
          </div>
          {/* bottom: charges + actions */}
          <div className="space-y-3 pt-6">
            <Charges amount={minor} />
            <Button className="w-full active:!scale-[0.99]" size="lg" disabled={tooLow} onClick={() => setStep('review')} data-testid="uc1-continue">
              Continue
            </Button>
          </div>
        </>
      )}

      {step === 'review' && (
        <>
          <div className="flex flex-1 flex-col items-center pt-4 text-center">
            <span className="eyebrow">You’re adding</span>
            <div className="mt-2 flex items-center gap-2 tabular-nums">
              <span className="text-base font-semibold leading-none text-ink-faint">AED</span>
              <span className="text-[44px] font-bold leading-none tracking-tight text-ink">{fmtMoney(minor).replace(/^AED\s*/, '')}</span>
            </div>
            <div className="mt-2 text-xs text-ink-muted">to your wallet</div>
            <div className="mt-5">
              <CardPill card={selected} onClick={() => setPicker(true)} />
            </div>
          </div>
          <div className="space-y-3 pt-6">
            <Charges amount={minor} />
            <Button className="w-full active:!scale-[0.99]" size="lg" onClick={() => setThreeDs(true)} data-testid="uc1-pay">
              Pay {fmtMoney(minor)}
            </Button>
            <Button variant="secondary" size="lg" className="w-full" onClick={() => setStep('amount')}>
              Back
            </Button>
          </div>
        </>
      )}

      <Sheet open={picker} onClose={() => setPicker(false)} title="Pay from">
        <div className="space-y-2">
          {cards.map((f) => (
            <label key={f.id} className={cx('flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-accent', selected?.id === f.id ? 'border-brand/40 bg-brand-soft/50 shadow-[0_0_0_3px_rgb(var(--brand-primary)/0.08)]' : 'border-slate-200/80 hover:bg-slate-50')}>
              <input
                type="radio"
                name="card"
                className="sr-only"
                checked={selected?.id === f.id}
                onChange={() => {
                  setCardId(f.id);
                  setPicker(false);
                }}
              />
              <IconTile>
                <CreditCard size={18} />
              </IconTile>
              <span className="flex-1 text-[15px] font-medium tabular-nums">
                {f.scheme} •••• {f.last4}
              </span>
              <span className={cx('flex h-5 w-5 items-center justify-center rounded-full border-2 transition', selected?.id === f.id ? 'border-brand bg-brand text-white' : 'border-slate-300')} aria-hidden>
                {selected?.id === f.id && <Check size={12} strokeWidth={3} />}
              </span>
            </label>
          ))}
        </div>
      </Sheet>

      {step === 'processing' && (
        <div className="flex flex-col items-center pt-20" role="status" aria-label="Processing">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-[0_8px_30px_rgb(15,23,42,0.06)] ring-1 ring-slate-200/70">
            <Loader2 className="animate-spin text-brand" size={36} />
          </span>
        </div>
      )}

      {step === 'result' && txn && (
        <>
          <Result tone={txn.status === 'completed' ? 'good' : ['pending', 'unknown', 'needs_investigation'].includes(txn.status) ? 'wait' : 'bad'} title={titleFor(txn.status)} text={textFor(txn.status, txn.amount)} testid="uc1-result" />
          <Section title="Receipt">
            <dl className="divide-y divide-slate-100">
              <Row k="Amount" v={fmtMoney(txn.amount)} />
              <Row k="Card" v={String(txn.meta.fundingCard ?? '')} />
              <Row k="Reference" v={<span className="font-mono text-xs">{txn.id}</span>} />
            </dl>
          </Section>
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/tx/${txn.id}`}>
              <Button variant="secondary" size="lg" className="w-full" data-testid="uc1-details">
                Details
              </Button>
            </Link>
            <Link href="/home">
              <Button size="lg" className="w-full">
                Done
              </Button>
            </Link>
          </div>
          <button
            type="button"
            className="w-full rounded-full py-2.5 text-sm font-semibold text-brand transition hover:bg-brand-soft"
            onClick={() => {
              setStep('amount');
              setTxnId(null);
              setIdem(newIdemKey('UC1'));
            }}
          >
            Add more
          </button>
        </>
      )}

      <Sheet open={threeDs} onClose={() => setThreeDs(false)}>
        <div className="flex flex-col items-center text-center">
          <IconTile size={52}>
            <ShieldCheck size={26} />
          </IconTile>
          <div className="mt-3 text-[17px] font-semibold tracking-tight">Confirm with your card issuer</div>
          <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-ink">{fmtMoney(minor)}</div>
          <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
            <Button variant="secondary" size="lg" onClick={() => submit('3ds_cancelled')} data-testid="uc1-3ds-cancel">
              Cancel
            </Button>
            <Button size="lg" onClick={() => submit((outcomes.uc1 === 'duplicate' ? 'success' : outcomes.uc1) as UC1Scenario)} data-testid="uc1-3ds-approve">
              Approve
            </Button>
          </div>
        </div>
      </Sheet>
    </Screen>
  );
}

function titleFor(status: string): string {
  return ({ completed: 'Money added', pending: 'Processing', unknown: 'Checking payment', needs_investigation: 'We’re on it', declined: 'Card declined', cancelled: 'Cancelled' } as Record<string, string>)[status] ?? 'Top-up failed';
}

function textFor(status: string, amount: number): string {
  switch (status) {
    case 'completed':
      return `${fmtMoney(amount)} is in your wallet.`;
    case 'pending':
      return 'Waiting for your card issuer to confirm.';
    case 'unknown':
      return 'You won’t be charged twice.';
    case 'needs_investigation':
      return 'Your card was charged. We’re updating your wallet.';
    default:
      return 'No money was taken.';
  }
}

/** Selected funding card as a compact pill; opens the card picker. */
function CardPill({ card, onClick }: { card?: FundingCard; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white py-1.5 pl-1.5 pr-3 text-sm shadow-[0_1px_2px_rgb(15,23,42,0.05)] transition hover:border-brand/30 active:scale-[0.98]" data-testid="uc1-card-pill">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-brand">
        <CreditCard size={14} />
      </span>
      <span className="text-ink-muted">From</span>
      <span className="font-semibold tabular-nums text-ink">{card ? `${card.scheme} •••• ${card.last4}` : 'Choose a card'}</span>
      <ChevronDown size={15} className="text-ink-faint" />
    </button>
  );
}

/**
 * Charges breakdown. The platform applies no customer top-up fee (engine UC1 review step:
 * “No top-up fee applied (fee schedule to be confirmed)”). MDR is an acquirer cost, not a customer charge.
 */
function Charges({ amount }: { amount: number }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm" aria-label="Charges">
      <dl className="space-y-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">Top-up amount</dt>
          <dd className="text-right font-medium tabular-nums text-ink">{fmtMoney(amount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">Card fee</dt>
          <dd className="text-right font-medium tabular-nums text-emerald-600">Free</dd>
        </div>
      </dl>
      <div className="my-2 border-t border-slate-100" />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-ink">Total to pay</span>
        <span className="text-right text-lg font-bold tracking-tight tabular-nums text-ink" data-testid="uc1-total">
          {fmtMoney(amount)}
        </span>
      </div>
    </section>
  );
}
