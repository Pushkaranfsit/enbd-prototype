'use client';

import { Fingerprint, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { cardForWallet } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, inputCls } from '@wallet/core/ui';
import { CardFace } from '@/components/card';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { PinSheet } from '@/components/pin';
import { Result, Screen, Sheet, StepDots } from '@/components/ui';

const MOBILE_RE = /^(\+971|00971|0)\s?5\d(\s?\d){7}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UAEPASS = { id: 'UAEPASS', name: 'UAE Pass (simulated)', role: 'external' as const, surface: 'system' as const };
const AML = { id: 'AML', name: 'Screening provider (simulated)', role: 'external' as const, surface: 'system' as const };

export default function OnboardingPage() {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const { outcomes } = useOutcomes();
  const router = useRouter();
  const c = session.customer;
  const [passSheet, setPassSheet] = useState(false);
  const [pin, setPin] = useState(false);
  const screened = useRef(false);

  const view: 'register' | 'identity' | 'checking' | 'review' | 'rejected' | 'ready' = !c
    ? 'register'
    : c.walletId
      ? 'ready'
      : c.uaePass.status !== 'verified'
        ? 'identity'
        : c.aml.status === 'rejected' || c.approval.status === 'rejected'
          ? 'rejected'
          : c.aml.status === 'cleared' && c.approval.status === 'approved'
            ? 'checking'
            : c.aml.status === 'not_started'
              ? 'checking'
              : 'review';

  // Screening runs by itself after identity; the wallet (with its IBAN and card) is created when cleared.
  useEffect(() => {
    if (!c || c.walletId) return;
    if (c.uaePass.status === 'verified' && c.aml.status === 'not_started' && !screened.current) {
      screened.current = true;
      const t = setTimeout(() => dispatch({ type: 'AML_RESULT', customerId: c.id, outcome: outcomes.aml }, AML), 900);
      return () => clearTimeout(t);
    }
    if (c.aml.status === 'cleared' && c.approval.status === 'approved') {
      const t = setTimeout(() => dispatch({ type: 'WALLET_CREATE', customerId: c.id }, session.customerActor), 700);
      return () => clearTimeout(t);
    }
  }, [c, dispatch, outcomes.aml, session.customerActor]);

  const step = { register: 0, identity: 1, checking: 2, review: 2, rejected: 2, ready: 3 }[view];
  const card = session.wallet ? cardForWallet(state, session.wallet.id) : undefined;

  return (
    <Screen title={view === 'ready' ? '' : 'Open your wallet'} back={view === 'register' ? '/' : undefined} info="start">
      <StepDots total={4} current={step} />

      {view === 'register' && (
        <RegisterForm
          onSubmit={(v) => {
            const r = dispatch({ type: 'CUSTOMER_REGISTER', ...v }, { id: 'NEW-CUSTOMER', name: v.name, role: 'customer', surface: 'mobile' });
            if (r.ok && r.entityId) session.setCustomerId(r.entityId);
          }}
        />
      )}

      {view === 'identity' && c && (
        <div className="flex flex-col items-center pt-10 text-center">
          <span className="rounded-full bg-brand-soft p-5 text-brand">
            <Fingerprint size={44} />
          </span>
          <h2 className="mt-4 text-xl font-semibold">Verify with UAE Pass</h2>
          {(c.uaePass.status === 'failed' || c.uaePass.status === 'cancelled') && (
            <p className="mt-2 text-sm text-rose-700" data-testid="uaepass-error">
              {c.uaePass.status === 'failed' ? 'Verification failed. Try again.' : 'Verification cancelled.'}
            </p>
          )}
          <Button
            size="lg"
            className="mt-8 w-full rounded-xl bg-slate-900 hover:bg-slate-800"
            data-testid="start-uaepass"
            onClick={() => {
              dispatch({ type: 'UAEPASS_START', customerId: c.id }, session.customerActor);
              setPassSheet(true);
            }}
          >
            Continue with UAE Pass
          </Button>
        </div>
      )}

      {(view === 'checking' || view === 'review' || view === 'rejected') && c && (
        <>
          {view === 'checking' && (
            <div className="flex flex-col items-center pt-16 text-center" data-testid="onb-checking">
              <Loader2 className="animate-spin text-brand" size={44} />
              <h2 className="mt-4 text-lg font-semibold">Setting up your wallet</h2>
            </div>
          )}
          {view === 'review' && <Result tone="wait" title="We’re reviewing your details" text="We’ll notify you when your wallet is ready." testid="onb-review" />}
          {view === 'rejected' && <Result tone="bad" title="We can’t open a wallet right now" text="Contact us for more information." testid="onb-rejected" />}
        </>
      )}

      {view === 'ready' && (
        <div className="flex flex-col items-center pt-4 text-center" data-testid="onb-ready">
          <h2 className="text-2xl font-semibold">Your wallet is ready</h2>
          <p className="mt-1 text-sm text-ink-muted">Your account number and virtual Visa card are set up.</p>
          {card && <CardFace card={card} className="mt-6 w-full" />}
          <Button size="lg" className="mt-8 w-full rounded-xl" onClick={() => setPin(true)} data-testid="onb-set-pin">
            Set card PIN
          </Button>
          <button type="button" className="mt-3 py-2 text-sm font-medium text-brand" onClick={() => router.push('/home')} data-testid="onb-home">
            Later
          </button>
          {card && <PinSheet open={pin} onClose={() => setPin(false)} cardId={card.id} onDone={() => router.push('/home')} />}
        </div>
      )}

      {c && (
        <Sheet open={passSheet} onClose={() => setPassSheet(false)}>
          <div className="flex flex-col items-center pb-2 pt-2 text-center">
            <span className="rounded-2xl bg-slate-900 px-3 py-2 text-sm font-bold tracking-wide text-white">UAE PASS</span>
            <p className="mt-4 text-sm text-ink">Approve the request in the UAE Pass app.</p>
            <div className="mt-6 grid w-full grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="lg"
                data-testid="uaepass-cancel"
                onClick={() => {
                  dispatch({ type: 'UAEPASS_RESULT', customerId: c.id, outcome: 'cancelled' }, UAEPASS);
                  setPassSheet(false);
                }}
              >
                Cancel
              </Button>
              <Button
                size="lg"
                data-testid="uaepass-approve"
                onClick={() => {
                  screened.current = false;
                  dispatch({ type: 'UAEPASS_RESULT', customerId: c.id, outcome: outcomes.uaepass }, UAEPASS);
                  setPassSheet(false);
                }}
              >
                Approve
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}

function RegisterForm({ onSubmit }: { onSubmit: (v: { name: string; mobile: string; email: string }) => void }) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('+971 5');
  const [email, setEmail] = useState('');
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState(false);
  const errs = {
    name: name.trim().length < 3 || !/^[A-Za-z؀-ۿ' .-]+$/.test(name.trim()) ? 'Full name as on your Emirates ID' : '',
    mobile: !MOBILE_RE.test(mobile.trim()) ? 'Valid UAE mobile, e.g. +971 50 123 4567' : '',
    email: !EMAIL_RE.test(email.trim()) ? 'Valid email address' : '',
    agree: !agree ? 'Required' : '',
  };
  const valid = !Object.values(errs).some(Boolean);
  const field = (label: string, err: string, input: React.ReactNode) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {input}
      {touched && err && <span className="mt-1 block text-[11px] text-rose-700">{err}</span>}
    </label>
  );
  return (
    <form
      className="space-y-3 pt-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (valid) onSubmit({ name: name.trim(), mobile: mobile.trim(), email: email.trim() });
      }}
    >
      {field('Full name', errs.name, <input className={cx(inputCls, 'h-12')} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" data-testid="reg-name" />)}
      {field('Mobile number', errs.mobile, <input className={cx(inputCls, 'h-12')} value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="tel" autoComplete="tel" data-testid="reg-mobile" />)}
      {field('Email', errs.email, <input className={cx(inputCls, 'h-12')} value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" autoComplete="email" data-testid="reg-email" />)}
      <label className="flex items-start gap-2 pt-1 text-xs text-ink">
        <input type="checkbox" className="mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="reg-terms" />
        <span>
          I accept the <span className="font-medium text-brand">terms</span> and <span className="font-medium text-brand">privacy notice</span>
        </span>
      </label>
      {touched && errs.agree && <p className="text-[11px] text-rose-700">Please accept to continue</p>}
      <Button type="submit" size="lg" className="mt-2 w-full rounded-xl" data-testid="reg-submit">
        Continue
      </Button>
    </form>
  );
}
