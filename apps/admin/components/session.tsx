'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { adminActor, MODULES, type Actor, type CapId, type ModuleId, type RoleDef, type StaffUser } from '@wallet/core';
import { useDemo } from '@wallet/core/store';

const KEY = 'wallet-platform-demo:admin-user';
const DEFAULT_USER = 'U-SAMIR';

interface AdminSession {
  user: StaffUser;
  role: RoleDef | undefined;
  actor: Actor;
  users: StaffUser[];
  setUserId: (id: string) => void;
  /** Task permission from the live role definition (the engine enforces the same rule). */
  can: (cap: CapId) => boolean;
  /** Tab visibility from the live role definition. */
  sees: (m: ModuleId) => boolean;
  /** True when the role may perform any operational task (not read-only). */
  canAct: boolean;
  /** Record IDs opened by exact-ID lookup in this browser tab. */
  isUnlocked: (id: string) => boolean;
  unlock: (ids: string[]) => void;
}

const Ctx = createContext<AdminSession | null>(null);

export function AdminSessionProvider({ children }: { children: ReactNode }) {
  const { rawState } = useDemo();
  const [userId, setUserIdState] = useState(DEFAULT_USER);
  const [unlocked, setUnlocked] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(KEY);
      if (v) setUserIdState(v);
      const u = window.sessionStorage.getItem(`${KEY}:unlocked`);
      if (u) setUnlocked(JSON.parse(u) as string[]);
    } catch {
      /* ignore */
    }
  }, []);
  const unlock = useCallback((ids: string[]) => {
    setUnlocked((cur) => {
      const next = [...new Set([...cur, ...ids])].slice(-200);
      try {
        window.sessionStorage.setItem(`${KEY}:unlocked`, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);
  const value = useMemo<AdminSession>(() => {
    const users = Object.values(rawState.rbac.users);
    const user = rawState.rbac.users[userId] ?? rawState.rbac.users[DEFAULT_USER] ?? users[0];
    const role = user.active ? rawState.rbac.roles[user.roleId] : undefined;
    const caps = new Set(role?.caps ?? []);
    const mods = new Set(role?.modules ?? []);
    return {
      user,
      role,
      actor: adminActor(user),
      users,
      setUserId: (id: string) => {
        setUserIdState(id);
        try {
          window.localStorage.setItem(KEY, id);
        } catch {
          /* ignore */
        }
      },
      can: (cap) => caps.has(cap),
      sees: (m) => mods.has(m),
      canAct: [...caps].some((c) => c !== 'support.contact'),
      isUnlocked: (id) => unlocked.includes(id),
      unlock,
    };
  }, [rawState.rbac, userId, unlocked, unlock]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdmin(): AdminSession {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdmin outside provider');
  return v;
}

/** Module that owns a route (for the access guard). Presenter tools return null. */
export function moduleForPath(pathname: string): ModuleId | null {
  if (pathname === '/') return 'dashboard';
  if (pathname.startsWith('/simulator')) return null;
  const map: Array<[string, ModuleId]> = [
    ['/exceptions', 'exceptions'],
    ['/approvals', 'exceptions'],
    ['/work', 'work'],
    ['/investigate', 'investigate'],
    ['/transactions', 'investigate'],
    ['/customers', 'investigate'],
    ['/wallets', 'investigate'],
    ['/cards', 'investigate'],
    ['/finance', 'finance'],
    ['/accounts', 'finance'],
    ['/ledger', 'finance'],
    ['/reconciliation', 'finance'],
    ['/settlements', 'finance'],
    ['/audit', 'audit'],
    ['/access', 'access'],
    ['/branding', 'branding'],
    ['/configuration', 'branding'],
    ['/integrations', 'integrations'],
  ];
  return map.find(([p]) => pathname.startsWith(p))?.[1] ?? null;
}

export function moduleLabel(m: ModuleId): string {
  return MODULES.find((x) => x.id === m)?.label ?? m;
}

/** Classifies an entered ID and returns its detail route, or undefined when no record exists. */
export function resolveRecordId(state: { transactions: Record<string, unknown>; wallets: Record<string, { customerId: string }>; customers: Record<string, unknown>; exceptions: Record<string, unknown>; cards: Record<string, unknown> }, raw: string): { id: string; kind: 'Transaction' | 'Wallet' | 'Customer' | 'Exception' | 'Card'; href: string } | undefined {
  const q = raw.trim().toUpperCase();
  if (!q) return undefined;
  const find = (rec: Record<string, unknown>) => Object.keys(rec).find((k) => k.toUpperCase() === q);
  let id = find(state.transactions);
  if (id) return { id, kind: 'Transaction', href: `/transactions/${encodeURIComponent(id)}` };
  id = find(state.wallets);
  if (id) return { id, kind: 'Wallet', href: `/wallets/${encodeURIComponent(id)}` };
  id = find(state.customers);
  if (id) return { id, kind: 'Customer', href: `/customers/${encodeURIComponent(id)}` };
  id = find(state.exceptions);
  if (id) return { id, kind: 'Exception', href: `/exceptions/${encodeURIComponent(id)}` };
  id = find(state.cards);
  if (id) return { id, kind: 'Card', href: `/cards/${encodeURIComponent(id)}` };
  return undefined;
}

export const MOBILE_URL = process.env.NEXT_PUBLIC_MOBILE_URL || 'http://localhost:3000';
