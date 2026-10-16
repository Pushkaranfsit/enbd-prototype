'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useDemo } from '@wallet/core/store';
import { Button, cx, inputCls } from '@wallet/core/ui';
import { DEMO_PASSWORD, useSession } from '@/components/session';
import { ListItem, Screen, Sheet } from '@/components/ui';

const digits = (s: string) => s.replace(/\D/g, '').slice(-9);

export default function SignInPage() {
  const { state } = useDemo();
  const session = useSession();
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [pick, setPick] = useState(false);
  const people = Object.values(state.customers).sort((a, b) => a.id.localeCompare(b.id));
  const go = (id: string) => {
    session.setCustomerId(id);
    router.push(state.customers[id]?.walletId ? '/home' : '/onboarding');
  };
  return (
    <Screen title="Sign in" back="/" info="security">
      <form
        className="space-y-3 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const c = people.find((p) => digits(p.mobile) === digits(mobile));
          if (!c || pw !== DEMO_PASSWORD) return setErr('Mobile number or password is incorrect');
          go(c.id);
        }}
      >
        <input className={cx(inputCls, 'h-12')} inputMode="tel" placeholder="Mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-label="Mobile number" data-testid="signin-mobile" />
        <input className={cx(inputCls, 'h-12')} type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" data-testid="signin-password" autoComplete="current-password" />
        {err && <p className="text-xs text-rose-700">{err}</p>}
        <Button type="submit" size="lg" className="w-full rounded-xl" data-testid="signin-submit">
          Sign in
        </Button>
        <button type="button" onClick={() => setPick(true)} className="w-full py-2 text-center text-sm font-medium text-brand" data-testid="signin-demo">
          Use a demo account
        </button>
      </form>
      <Sheet open={pick} onClose={() => setPick(false)} title="Demo accounts">
        <div className="divide-y divide-surface-line">
          {people.map((c) => (
            <ListItem
              key={c.id}
              testid={`signin-${c.id}`}
              onClick={() => go(c.id)}
              icon={
                <span className="text-xs font-semibold">
                  {c.name
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')}
                </span>
              }
              label={c.name}
              sub={c.walletId ? c.mobile : 'Onboarding not finished'}
            />
          ))}
        </div>
      </Sheet>
    </Screen>
  );
}
