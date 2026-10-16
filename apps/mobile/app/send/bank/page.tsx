'use client';

import { Plus, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { fmtMoney, formatIban, maskIban, parseMajorInput, validateIban, validateTransfer, type Beneficiary, type UC3Scenario } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, inputCls, useToast } from '@wallet/core/ui';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { AmountInput, newIdemKey, Result, Row, Screen, Section, Sheet } from '@/components/ui';

type Step = 'beneficiary' | 'amount' | 'review' | 'result';
const BEN_KEYS = ['uc3.edge.screening', 'uc3.edge.cooling_off', 'uc3.edge.invalid_iban', 'uc3.edge.restricted'];

export default function SendToBankPage() {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const { outcomes } = useOutcomes();
  const toast = useToast();
  const [step, setStep] = useState<Step>('beneficiary');
  const [benId, setBenId] = useState<string | null>(null);
  const [amount, setAmount] = useState('500');
  const [purpose, setPurpose] = useState('Family support');
  const [idem, setIdem] = useState(() => newIdemKey('UC3'));
  const [txnId, setTxnId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const w = session.wallet;
  const c = session.customer;
  if (!w || !c) return null;
  const bens = Object.values(state.beneficiaries).filter((b) => b.customerId === c.id);
  const ben = benId ? state.beneficiaries[benId] : undefined;
  const minor = parseMajorInput(amount) ?? 0;
  const fee = state.config.transferFee;
  const now = new Date().toISOString();
  const issues = ben ? validateTransfer(state, w.id, ben.id, minor, now) : [];
  const amountIssues = issues.filter((i) => !BEN_KEYS.includes(i.toolKey));
  const txn = txnId ? state.transactions[txnId] : undefined;

  const choose = (b: Beneficiary) => {
    const blocking = validateTransfer(state, w.id, b.id, 1, now).filter((i) => BEN_KEYS.includes(i.toolKey));
    if (blocking.length) return toast(blocking[0].message, 'error');
    setBenId(b.id);
    setStep('amount');
  };

  const submit = () => {
    const dup = outcomes.uc3 === 'duplicate';
    const cmd = { type: 'UC3_TRANSFER' as const, walletId: w.id, beneficiaryId: ben!.id, amount: minor, purpose, scenario: (dup ? 'success' : outcomes.uc3) as UC3Scenario, idempotencyKey: idem };
    const r = dispatch(cmd, session.customerActor);
    if (dup) {
      const r2 = dispatch(cmd, session.customerActor);
      if (r2.duplicate) toast('Second tap ignored — sent once.', 'info');
    }
    if (!r.ok) return toast(r.message ?? 'Transfer not sent', 'error');
    setTxnId(r.txnId ?? null);
    setStep('result');
  };

  return (
    <Screen title="Send to a bank account" back={step === 'beneficiary' ? '/send' : undefined} info="send-bank">
      {step === 'beneficiary' && (
        <>
          <Section className="!py-1">
            <ul className="divide-y divide-surface-line">
              {bens.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => choose(b)} className="flex w-full items-center gap-3 py-3 text-left" data-testid={`ben-${b.id}`}>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft text-brand">
                      <UserRound size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{b.name}</span>
                      <span className="block font-mono text-[11px] text-ink-muted">{maskIban(b.iban)}</span>
                    </span>
                    {b.screening === 'pending' && <span className="text-[11px] font-medium text-amber-700">Checking</span>}
                    {b.screening === 'rejected' && <span className="text-[11px] font-medium text-rose-700">Unavailable</span>}
                    {b.screening === 'cleared' && !b.coolingOffComplete && <span className="text-[11px] font-medium text-ink-muted">Available soon</span>}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
          <Button variant="secondary" size="lg" className="w-full rounded-xl" onClick={() => setAdding(true)} data-testid="ben-add">
            <Plus size={18} /> New beneficiary
          </Button>
        </>
      )}

      {step === 'amount' && ben && (
        <>
          <Section>
            <div className="text-center text-sm text-ink-muted">
              To <span className="font-medium text-ink">{ben.name}</span>
            </div>
            <AmountInput value={amount} onChange={setAmount} autoFocus />
            <select className={inputCls} value={purpose} onChange={(e) => setPurpose(e.target.value)} aria-label="Purpose">
              {['Family support', 'Rent', 'Education', 'Savings', 'Other'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            {amountIssues.length > 0 && <p className="mt-2 text-center text-xs text-rose-700">{amountIssues[0].message}</p>}
          </Section>
          <Button size="lg" className="w-full rounded-xl" disabled={issues.length > 0 || minor <= 0} onClick={() => setStep('review')} data-testid="uc3-review">
            Continue
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('beneficiary')}>
            Back
          </Button>
        </>
      )}

      {step === 'review' && ben && (
        <>
          <Section>
            <dl className="divide-y divide-surface-line">
              <Row k="To" v={ben.name} />
              <Row k="IBAN" v={<span className="font-mono text-xs">{formatIban(ben.iban)}</span>} />
              <Row k="Bank" v={ben.bankName} />
              <Row k="Amount" v={fmtMoney(minor)} />
              <Row k="Fee" v={fmtMoney(fee)} />
              <Row k="Total" v={<span className="text-base">{fmtMoney(minor + fee)}</span>} />
            </dl>
          </Section>
          <Button size="lg" className="w-full rounded-xl" onClick={submit} data-testid="uc3-confirm">
            Send {fmtMoney(minor)}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('amount')}>
            Back
          </Button>
        </>
      )}

      {step === 'result' && txn && (
        <>
          <Result
            tone={txn.status === 'completed' ? 'good' : txn.status === 'failed' ? 'bad' : 'wait'}
            title={txn.status === 'completed' ? 'Sent' : txn.status === 'failed' ? 'Not sent' : 'Processing'}
            text={txn.status === 'completed' ? `${fmtMoney(txn.amount)} to ${txn.meta.beneficiary}` : txn.status === 'failed' ? 'The full amount is back in your wallet.' : 'Waiting for the bank to confirm. It won’t be sent twice.'}
            testid="uc3-result"
          />
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/tx/${txn.id}`}>
              <Button variant="secondary" size="lg" className="w-full">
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
              setStep('beneficiary');
              setTxnId(null);
              setIdem(newIdemKey('UC3'));
            }}
          >
            Send again
          </button>
        </>
      )}

      <AddBeneficiary
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={() => {
          setAdding(false);
          toast('Beneficiary added — available after checks', 'success');
        }}
      />
    </Screen>
  );
}

function AddBeneficiary({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (id: string) => void }) {
  const { dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  const [name, setName] = useState('');
  const [iban, setIban] = useState('');
  const chk = validateIban(iban);
  return (
    <Sheet open={open} onClose={onClose} title="New beneficiary">
      <div className="space-y-3">
        <input className={cx(inputCls, 'h-12')} value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" aria-label="Beneficiary name" data-testid="ben-name" />
        <div>
          <input className={cx(inputCls, 'h-12 font-mono')} value={iban} onChange={(e) => setIban(e.target.value.toUpperCase())} placeholder="IBAN (AE…)" aria-label="IBAN" data-testid="ben-iban" />
          {iban && !chk.valid && <p className="mt-1 text-[11px] text-rose-700">{chk.reason}</p>}
        </div>
        <Button
          size="lg"
          className="w-full"
          disabled={!name.trim() || !chk.valid}
          data-testid="ben-save"
          onClick={() => {
            const r = dispatch({ type: 'UC3_ADD_BENEFICIARY', customerId: session.customer!.id, name: name.trim(), iban, bankName: 'UAE bank (from IBAN)', screening: 'pending' }, session.customerActor);
            if (r.ok && r.entityId) {
              setName('');
              setIban('');
              onAdded(r.entityId);
            } else toast(r.message ?? 'Could not add beneficiary', 'error');
          }}
        >
          Add
        </Button>
      </div>
    </Sheet>
  );
}
