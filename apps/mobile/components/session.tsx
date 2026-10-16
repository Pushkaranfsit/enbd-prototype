'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { customerActor, presenterActor, type Actor, type Customer, type Wallet } from '@wallet/core';
import { useDemo } from '@wallet/core/store';

const KEY = 'wallet-platform-demo:mobile-session';

interface Session {
  customerId: string | null;
  presenter: boolean;
}

interface SessionValue extends Session {
  loaded: boolean;
  setCustomerId: (id: string | null) => void;
  setPresenter: (v: boolean) => void;
  customer?: Customer;
  wallet?: Wallet;
  customerActor: Actor;
  presenterActor: Actor;
  /** Balances are hidden until the customer re-enters their password; they hide again after 60 s or when the app is left. */
  balancesVisible: boolean;
  unlockBalances: (password: string) => boolean;
  lockBalances: () => void;
}

/** Simulated app password for every demo customer (no real authentication in the prototype). */
export const DEMO_PASSWORD = 'demo1234';
const UNLOCK_MS = 60_000;

const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { state } = useDemo();
  const [s, setS] = useState<Session>({ customerId: null, presenter: true });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let next: Session = { customerId: null, presenter: true };
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) next = JSON.parse(raw) as Session;
    } catch {
      /* ignore */
    }
    // Presenter deep links (e.g. from the admin panel's “Open in Mobile App”) can carry ?as=<customerId>.
    const as = new URLSearchParams(window.location.search).get('as');
    if (as) {
      next = { ...next, customerId: as };
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    }
    setS(next);
    setLoaded(true);
  }, []);
  const persist = useCallback((next: Session) => {
    setS(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);
  const [balancesVisible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockBalances = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setVisible(false);
  }, []);
  const unlockBalances = useCallback(
    (password: string) => {
      if (password !== DEMO_PASSWORD) return false;
      setVisible(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setVisible(false), UNLOCK_MS);
      return true;
    },
    [],
  );
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') lockBalances();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [lockBalances]);
  useEffect(() => lockBalances(), [s.customerId, lockBalances]);
  const customer = s.customerId ? state.customers[s.customerId] : undefined;
  const wallet = customer?.walletId ? state.wallets[customer.walletId] : undefined;
  const value = useMemo<SessionValue>(
    () => ({
      ...s,
      loaded,
      setCustomerId: (id) => persist({ ...s, customerId: id }),
      setPresenter: (v) => persist({ ...s, presenter: v }),
      customer,
      wallet,
      customerActor: customer ? customerActor(customer.id, customer.name) : presenterActor('mobile'),
      presenterActor: presenterActor('mobile'),
      balancesVisible,
      unlockBalances,
      lockBalances,
    }),
    [s, loaded, persist, customer, wallet, balancesVisible, unlockBalances, lockBalances],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside provider');
  return v;
}

