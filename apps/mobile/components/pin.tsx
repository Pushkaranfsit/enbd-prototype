'use client';

import { useEffect, useState } from 'react';
import { useDemo } from '@wallet/core/store';
import { cx, useToast } from '@wallet/core/ui';
import { DEMO_PASSWORD, useSession } from './session';
import { Button, fieldCls, Sheet } from './ui';

/** Set / change card PIN: new PIN twice, then the app password. The PIN goes to the issuer processor — never stored. */
export function PinSheet({ open, onClose, cardId, onDone, change }: { open: boolean; onClose: () => void; cardId: string; onDone?: () => void; change?: boolean }) {
  const { dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) {
      setStep(0);
      setA('');
      setB('');
      setPw('');
      setErr('');
    }
  }, [open]);
  const weak = /^(\d)\1{3}$/.test(a) || ['1234', '4321', '0000'].includes(a);
  const titles = [change ? 'Enter new PIN' : 'Create a 4-digit PIN', 'Confirm PIN', 'Enter your password'];
  return (
    <Sheet open={open} onClose={onClose} title={titles[step]}>
      {step < 2 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (step === 0) {
              if (!/^\d{4}$/.test(a)) return setErr('4 digits');
              if (weak) return setErr('Too easy to guess');
              setErr('');
              setStep(1);
            } else {
              if (b !== a) return setErr('PINs don’t match');
              setErr('');
              setStep(2);
            }
          }}
        >
          <PinDots value={step === 0 ? a : b} />
          <input
            autoFocus
            key={step}
            inputMode="numeric"
            maxLength={4}
            className="sr-only"
            aria-label={titles[step]}
            value={step === 0 ? a : b}
            onChange={(e) => (step === 0 ? setA : setB)(e.target.value.replace(/\D/g, '').slice(0, 4))}
            data-testid={step === 0 ? 'pin-new' : 'pin-confirm'}
          />
          <Keypad value={step === 0 ? a : b} onChange={step === 0 ? setA : setB} />
          {err && <p className="mt-2 text-center text-xs font-medium text-rose-700">{err}</p>}
          <Button type="submit" size="lg" className="mt-3 w-full" data-testid="pin-next">
            Next
          </Button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pw !== DEMO_PASSWORD) return setErr('Incorrect password');
            const r = dispatch({ type: 'CARD_PIN_SET', cardId }, session.customerActor);
            if (!r.ok) return setErr(r.message ?? 'Not possible');
            toast(change ? 'PIN updated' : 'PIN set', 'success');
            onClose();
            onDone?.();
          }}
        >
          <input type="password" autoFocus className={cx(fieldCls, 'text-center')} placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" data-testid="pin-password" />
          {err && <p className="mt-2 text-center text-xs font-medium text-rose-700">{err}</p>}
          <Button type="submit" size="lg" className="mt-3 w-full" data-testid="pin-save">
            {change ? 'Change PIN' : 'Set PIN'}
          </Button>
        </form>
      )}
    </Sheet>
  );
}

function PinDots({ value }: { value: string }) {
  return (
    <div className="flex justify-center gap-5 pb-5 pt-2">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={cx('h-3.5 w-3.5 rounded-full transition-all duration-200', i < value.length ? 'scale-110 bg-brand shadow-[0_0_0_4px_rgb(var(--brand-primary)/0.12)]' : 'bg-slate-200')} />
      ))}
    </div>
  );
}

function Keypad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <div className="mx-auto grid max-w-[280px] grid-cols-3 gap-2.5">
      {keys.map((k, i) =>
        k ? (
          <button
            key={i}
            type="button"
            onClick={() => onChange(k === '⌫' ? value.slice(0, -1) : (value + k).slice(0, 4))}
            className="btn-soft h-14 rounded-2xl border border-slate-200/70 bg-white text-xl font-semibold tabular-nums text-ink transition active:scale-95 active:bg-brand-soft"
            aria-label={k === '⌫' ? 'Delete' : k}
          >
            {k}
          </button>
        ) : (
          <span key={i} />
        ),
      )}
    </div>
  );
}
