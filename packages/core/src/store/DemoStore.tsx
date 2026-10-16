'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Command, DemoEvent } from '../engine/commands';
import { redactor, redactState } from '../engine/pii';
import { buildState } from '../engine/reducer';
import { seedEvents } from '../engine/seed';
import { decodeSync, encodeSync, mergeEvents, newEpoch, newEventId, type SyncPayload } from '../engine/sync';
import type { Actor, CommandResult, DemoState } from '../engine/types';

/**
 * Shared local demo service. Both apps use this store with the same storage key,
 * the same seeded dataset and the same deterministic engine. All money movement
 * is simulated in the browser — nothing is sent to any bank or vendor.
 */
const STORAGE_KEY = 'wallet-platform-demo:v3';
export const INITIAL_EPOCH = '0000-initial';

interface Persisted {
  epoch: string;
  events: DemoEvent[];
}

export interface DispatchResult extends CommandResult {
  eventId: string;
}

export interface DemoStoreValue {
  ready: boolean;
  surface: 'mobile' | 'admin';
  /** In the admin panel this is a copy with personal data masked. */
  state: DemoState;
  /** Unmasked state — only for audited reveals and simulation controls. */
  rawState: DemoState;
  events: DemoEvent[];
  epoch: string;
  dispatch: (cmd: Command, actor: Actor) => DispatchResult;
  reset: () => void;
  importPayload: (p: SyncPayload) => number;
  exportCode: () => string;
  syncUrl: (base: string, path?: string) => string;
  notice: string | null;
  clearNotice: () => void;
}

const Ctx = createContext<DemoStoreValue | null>(null);

function load(): Persisted {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Persisted;
      if (Array.isArray(p.events) && typeof p.epoch === 'string') return p;
    }
  } catch {
    /* storage unavailable — fall back to seed only */
  }
  return { epoch: INITIAL_EPOCH, events: [] };
}

function save(p: Persisted): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore — demo still works in memory */
  }
}

function build(events: DemoEvent[]): DemoState {
  return buildState([...seedEvents(), ...events]);
}

export function DemoStoreProvider({ surface, children }: { surface: 'mobile' | 'admin'; children: ReactNode }) {
  const [data, setData] = useState<Persisted>({ epoch: INITIAL_EPOCH, events: [] });
  const [state, setState] = useState<DemoState>(() => build([]));
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const apply = useCallback((next: Persisted, persist = true) => {
    dataRef.current = next;
    setData(next);
    setState(build(next.events));
    if (persist) save(next);
  }, []);

  useEffect(() => {
    let current = load();
    const m = window.location.hash.match(/sync=([^&]+)/);
    if (m) {
      const payload = decodeSync(m[1]);
      if (payload) {
        const merged = mergeEvents(current, payload);
        current = { epoch: merged.epoch, events: merged.events };
        setNotice(
          merged.added > 0
            ? `Synced ${merged.added} simulated event${merged.added === 1 ? '' : 's'} from the other app — both apps now show the same state.`
            : 'Already in sync with the other app.',
        );
      }
      const clean = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', clean);
    }
    apply(current);
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const p = JSON.parse(e.newValue) as Persisted;
        apply(p, false);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [apply]);

  const dispatch = useCallback(
    (cmd: Command, actor: Actor): DispatchResult => {
      const cur = dataRef.current;
      const last = cur.events[cur.events.length - 1]?.at;
      let at = new Date().toISOString();
      if (last && at <= last) at = new Date(new Date(last).getTime() + 1).toISOString();
      const ev: DemoEvent = { id: newEventId(surface), at, epoch: cur.epoch, actor, cmd };
      const next: Persisted = { epoch: cur.epoch, events: [...cur.events, ev] };
      const S = build(next.events);
      dataRef.current = next;
      setData(next);
      setState(S);
      save(next);
      const r = S.results[ev.id] ?? { ok: false, message: 'No result' };
      const msg = surface === 'admin' && r.message ? redactor(S)(r.message) : r.message;
      return { ...r, message: msg, eventId: ev.id };
    },
    [surface],
  );

  const reset = useCallback(() => {
    apply({ epoch: newEpoch(), events: [] });
    setNotice('Demo data reset to the seeded scenarios. Use "Open in …" to carry the reset to the other app.');
  }, [apply]);

  const importPayload = useCallback(
    (p: SyncPayload) => {
      const merged = mergeEvents(dataRef.current, p);
      apply({ epoch: merged.epoch, events: merged.events });
      return merged.added;
    },
    [apply],
  );

  const exportCode = useCallback(() => encodeSync({ v: 1, epoch: dataRef.current.epoch, events: dataRef.current.events }), []);

  const syncUrl = useCallback(
    (base: string, path = '/') => `${base.replace(/\/$/, '')}${path}#sync=${encodeSync({ v: 1, epoch: dataRef.current.epoch, events: dataRef.current.events })}`,
    [],
  );

  const view = useMemo(() => (surface === 'admin' ? redactState(state) : state), [surface, state]);

  const value = useMemo<DemoStoreValue>(
    () => ({
      ready,
      surface,
      state: view,
      rawState: state,
      events: data.events,
      epoch: data.epoch,
      dispatch,
      reset,
      importPayload,
      exportCode,
      syncUrl,
      notice,
      clearNotice: () => setNotice(null),
    }),
    [ready, surface, view, state, data, dispatch, reset, importPayload, exportCode, syncUrl, notice],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Returns null outside a provider (used by shared UI that can work without live data). */
export function useDemoOptional(): DemoStoreValue | null {
  return useContext(Ctx);
}

export function useDemo(): DemoStoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDemo must be used inside <DemoStoreProvider>');
  return v;
}
