'use client';

import { Check, Fingerprint, ScanSearch, ShieldCheck, Smartphone, Wallet as WalletIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cardForWallet, type Customer } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx } from '@wallet/core/ui';
import { CardFace } from '@/components/card';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { PinSheet } from '@/components/pin';
import { Button, fieldCls, IconTile, Result, Screen, Sheet, StatusPill, StepDots, type Tone } from '@/components/ui';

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
        <div className="flex flex-col items-center pt-6 text-center">
          <span className="animate-pop-in relative flex h-24 w-24 items-center justify-center rounded-[30px] border border-brand/15 bg-gradient-to-b from-brand-soft to-white text-brand shadow-[inset_0_1px_0_rgb(255,255,255,0.9),0_14px_30px_-14px_rgb(var(--brand-primary)/0.5)]">
            <Fingerprint size={46} strokeWidth={1.7} />
            {c.uaePass.status === 'in_progress' && <span className="absolute inset-[-6px] animate-spin rounded-[34px] border-2 border-transparent border-t-brand-accent [animation-duration:1.4s]" aria-hidden />}
          </span>
          <h2 className="mt-5 text-[22px] font-bold tracking-tight">Verify with UAE Pass</h2>
          {(c.uaePass.status === 'failed' || c.uaePass.status === 'cancelled') && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/15" data-testid="uaepass-error">
              {c.uaePass.status === 'failed' ? 'Verification failed. Try again.' : 'Verification cancelled.'}
            </p>
          )}
          <Checks c={c} className="mt-6 w-full text-left" />
          <Button
            size="lg"
            className="mt-6 w-full !bg-slate-900 hover:!bg-slate-800"
            data-testid="start-uaepass"
            onClick={() => {
              dispatch({ type: 'UAEPASS_START', customerId: c.id }, session.customerActor);
              setPassSheet(true);
            }}
          >
            <Fingerprint size={18} /> Continue with UAE Pass
          </Button>
        </div>
      )}

      {(view === 'checking' || view === 'review' || view === 'rejected') && c && (
        <>
          {view === 'checking' && (
            <div className="flex flex-col items-center pt-8 text-center" data-testid="onb-checking">
              <span className="relative flex h-24 w-24 items-center justify-center" aria-hidden>
                <svg viewBox="0 0 48 48" className="absolute inset-0 h-full w-full -rotate-90">
                  <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" className="stroke-brand/10" />
                  <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray="40 132" className="origin-center animate-spin stroke-brand [animation-duration:1.2s]" />
                </svg>
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <ShieldCheck size={28} />
                </span>
              </span>
              <h2 className="mt-5 text-lg font-bold tracking-tight">Setting up your wallet</h2>
            </div>
          )}
          {view === 'review' && <Result tone="wait" title="We’re reviewing your details" text="We’ll notify you when your wallet is ready." testid="onb-review" />}
          {view === 'rejected' && <Result tone="bad" title="We can’t open a wallet right now" text="Contact us for more information." testid="onb-rejected" />}
          <Checks c={c} className="mt-2" />
        </>
      )}

      {view === 'ready' && (
        <div className="flex flex-col items-center pt-2 text-center" data-testid="onb-ready">
          <span className="animate-pop-in flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_10px_24px_-10px_rgb(16,185,129,0.8)]" aria-hidden>
            <Check size={24} strokeWidth={3} />
          </span>
          <h2 className="mt-4 text-[26px] font-bold tracking-tight">Your wallet is ready</h2>
          <p className="mt-1 text-sm text-ink-muted">Your account number and virtual Visa card are set up.</p>
          {card && <CardFace card={card} className="animate-rise-in mt-6 w-full" />}
          <Button size="lg" className="mt-8 w-full" onClick={() => setPin(true)} data-testid="onb-set-pin">
            Set card PIN
          </Button>
          <button type="button" className="mt-3 rounded-full px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand-soft" onClick={() => router.push('/home')} data-testid="onb-home">
            Later
          </button>
          {card && <PinSheet open={pin} onClose={() => setPin(false)} cardId={card.id} onDone={() => router.push('/home')} />}
        </div>
      )}

      {c && (
        <Sheet open={passSheet} onClose={() => setPassSheet(false)}>
          <div className="flex flex-col items-center pb-2 pt-2 text-center">
            <span className="rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-bold tracking-[0.18em] text-white shadow-[0_10px_24px_-12px_rgb(15,23,42,0.8)]">UAE PASS</span>
            <span className="mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-700">
              <Smartphone size={26} />
            </span>
            <p className="mt-3 text-sm text-ink">Approve the request in the UAE Pass app.</p>
            <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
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

/* ------------------------------------------------------------ verification status cards */

type VState = 'upcoming' | 'active' | 'cleared' | 'pending' | 'review' | 'restricted' | 'failed' | 'cancelled';
const VSTATE: Record<VState, [string, Tone]> = {
  upcoming: ['Not started', 'slate'],
  active: ['In progress', 'brand'],
  cleared: ['Cleared', 'green'],
  pending: ['Pending', 'amber'],
  review: ['Manual review', 'amber'],
  restricted: ['Restricted', 'red'],
  failed: ['Failed', 'red'],
  cancelled: ['Cancelled', 'red'],
};

/** Presentation of the customer's existing onboarding statuses — no new rules. */
function Checks({ c, className }: { c: Customer; className?: string }) {
  const id: VState = { not_started: 'upcoming', in_progress: 'active', verified: 'cleared', failed: 'failed', cancelled: 'cancelled' }[c.uaePass.status] as VState;
  const aml: VState = c.aml.status === 'not_started' ? (c.uaePass.status === 'verified' ? 'active' : 'upcoming') : ({ pending: 'pending', cleared: 'cleared', manual_review: 'review', rejected: 'restricted' }[c.aml.status] as VState);
  const wallet: VState = c.walletId
    ? 'cleared'
    : c.approval.status === 'rejected' || c.aml.status === 'rejected'
      ? 'restricted'
      : c.aml.status === 'cleared' && c.approval.status === 'approved'
        ? 'active'
        : c.aml.status === 'cleared' && (c.approval.status === 'pending' || c.approval.status === 'under_review')
          ? 'review'
          : 'upcoming';
  return (
    <div className={cx('space-y-2.5', className)}>
      <CheckCard icon={<Fingerprint size={20} />} title="Identity verification" sub="UAE Pass" state={id} />
      <CheckCard icon={<ScanSearch size={20} />} title="AML & sanctions screening" sub="Screening provider" state={aml} />
      <CheckCard icon={<WalletIcon size={20} />} title="Wallet creation" sub="Account number and virtual card" state={wallet} />
    </div>
  );
}

function CheckCard({ icon, title, sub, state }: { icon: ReactNode; title: string; sub: string; state: VState }) {
  const [label, tone] = VSTATE[state];
  return (
    <div className={cx('surface flex items-center gap-3 !rounded-2xl p-3.5 transition', state === 'upcoming' && 'opacity-70')} data-check-state={state}>
      <span className="relative">
        <IconTile tone={tone === 'slate' ? 'slate' : tone}>{state === 'cleared' ? <Check size={20} strokeWidth={2.6} className="animate-pop-in" /> : icon}</IconTile>
        {state === 'active' && <span className="absolute inset-[-4px] animate-spin rounded-[20px] border-2 border-transparent border-t-brand-accent [animation-duration:1.2s]" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block truncate text-xs text-ink-muted">{sub}</span>
      </span>
      <StatusPill tone={tone}>{label}</StatusPill>
    </div>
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
      <span className="eyebrow mb-1.5 block">{label}</span>
      {input}
      {touched && err && <span className="mt-1.5 block text-[11px] font-medium text-rose-700">{err}</span>}
    </label>
  );
  return (
    <form
      className="space-y-4 pt-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (valid) onSubmit({ name: name.trim(), mobile: mobile.trim(), email: email.trim() });
      }}
    >
      {field('Full name', errs.name, <input className={cx(fieldCls, touched && errs.name && '!border-rose-300')} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" data-testid="reg-name" />)}
      {field('Mobile number', errs.mobile, <input className={cx(fieldCls, 'tabular-nums', touched && errs.mobile && '!border-rose-300')} value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="tel" autoComplete="tel" data-testid="reg-mobile" />)}
      {field('Email', errs.email, <input className={cx(fieldCls, touched && errs.email && '!border-rose-300')} value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" autoComplete="email" data-testid="reg-email" />)}
      <label className="surface-flat flex cursor-pointer items-start gap-3 p-3.5 text-xs leading-relaxed text-ink">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="reg-terms" />
        <span>
          I accept the <span className="font-medium text-brand">terms</span> and <span className="font-medium text-brand">privacy notice</span>
        </span>
      </label>
      {touched && errs.agree && <p className="text-[11px] font-medium text-rose-700">Please accept to continue</p>}
      <Button type="submit" size="lg" className="mt-2 w-full" data-testid="reg-submit">
        Continue
      </Button>
    </form>
  );
}
