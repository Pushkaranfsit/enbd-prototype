'use client';

import { CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { fmtMoney, parseMajorInput, type UC1Scenario } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, useToast } from '@wallet/core/ui';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { AmountInput, Chips, newIdemKey, Result, Row, Screen, Section, Sheet } from '@/components/ui';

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
    <Screen title="Add money by card" back={step === 'amount' ? '/add-money' : undefined} info="add-card">
      {step === 'amount' && (
        <>
          <Section>
            <AmountInput value={amount} onChange={setAmount} autoFocus />
            <Chips values={[100, 500, 1000, 2500]} onPick={(v) => setAmount(String(v))} />
            {error && <p className="mt-2 text-center text-xs text-rose-700">{error}</p>}
          </Section>
          <Section title="From">
            <div className="space-y-2">
              {cards.map((f) => (
                <label key={f.id} className={cx('flex cursor-pointer items-center gap-3 rounded-xl border p-3', selected?.id === f.id ? 'border-brand bg-brand-soft/40' : 'border-surface-line')}>
                  <input type="radio" name="card" className="sr-only" checked={selected?.id === f.id} onChange={() => setCardId(f.id)} />
                  <CreditCard size={18} className="text-brand" />
                  <span className="flex-1 text-sm">
                    {f.scheme} •••• {f.last4}
                  </span>
                </label>
              ))}
            </div>
          </Section>
          <Button className="w-full rounded-xl" size="lg" disabled={tooLow} onClick={() => setStep('review')} data-testid="uc1-continue">
            Continue
          </Button>
        </>
      )}

      {step === 'review' && (
        <>
          <Section>
            <dl className="divide-y divide-surface-line">
              <Row k="Amount" v={fmtMoney(minor)} />
              <Row k="Fee" v={fmtMoney(0)} />
              <Row k="Card" v={`${selected?.scheme ?? 'Card'} •••• ${selected?.last4 ?? '0000'}`} />
              <Row k="Total" v={<span className="text-base">{fmtMoney(minor)}</span>} />
            </dl>
          </Section>
          <Button className="w-full rounded-xl" size="lg" onClick={() => setThreeDs(true)} data-testid="uc1-pay">
            Pay {fmtMoney(minor)}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('amount')}>
            Back
          </Button>
        </>
      )}

      {step === 'processing' && (
        <div className="flex flex-col items-center pt-20">
          <Loader2 className="animate-spin text-brand" size={40} />
        </div>
      )}

      {step === 'result' && txn && (
        <>
          <Result tone={txn.status === 'completed' ? 'good' : ['pending', 'unknown', 'needs_investigation'].includes(txn.status) ? 'wait' : 'bad'} title={titleFor(txn.status)} text={textFor(txn.status, txn.amount)} testid="uc1-result" />
          <Section>
            <dl className="divide-y divide-surface-line">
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
            className="w-full py-2 text-sm font-medium text-brand"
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
          <ShieldCheck size={36} className="text-brand" />
          <div className="mt-2 text-base font-semibold">Confirm with your card issuer</div>
          <div className="mt-1 text-sm text-ink-muted">{fmtMoney(minor)}</div>
          <div className="mt-5 grid w-full grid-cols-2 gap-2">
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
