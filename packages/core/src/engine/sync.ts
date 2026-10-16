import LZString from 'lz-string';
import type { DemoEvent } from './commands';
import { byTime } from './seed';

/**
 * Cross-app demo sync. Each app stores its simulated events in the browser.
 * "Open in Admin Panel" / "Open in Mobile App" links carry the event log in the
 * URL hash (never sent to a server). Logs merge by event ID; the newest reset
 * epoch wins so "Reset demo data" propagates.
 */
export interface SyncPayload {
  v: 1;
  epoch: string;
  events: DemoEvent[];
}

export function encodeSync(p: SyncPayload): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(p));
}

export function decodeSync(s: string): SyncPayload | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(s);
    if (!json) return null;
    const p = JSON.parse(json) as SyncPayload;
    if (p?.v !== 1 || !Array.isArray(p.events) || typeof p.epoch !== 'string') return null;
    return p;
  } catch {
    return null;
  }
}

/** Epochs are ISO-timestamp prefixed, so string order = time order. */
export function newerEpoch(a: string, b: string): string {
  return a >= b ? a : b;
}

export function mergeEvents(
  local: { epoch: string; events: DemoEvent[] },
  incoming: { epoch: string; events: DemoEvent[] },
): { epoch: string; events: DemoEvent[]; added: number } {
  const epoch = newerEpoch(local.epoch, incoming.epoch);
  const pool = new Map<string, DemoEvent>();
  for (const e of [...local.events, ...incoming.events]) {
    if (e.epoch === epoch) pool.set(e.id, e);
  }
  const before = new Set(local.epoch === epoch ? local.events.map((e) => e.id) : []);
  const events = [...pool.values()].sort(byTime);
  const added = events.filter((e) => !before.has(e.id)).length;
  return { epoch, events, added };
}

export function newEventId(surface: 'mobile' | 'admin'): string {
  const t = Date.now().toString(36).toUpperCase().slice(-6);
  const r = Math.floor(Math.random() * 36 * 36)
    .toString(36)
    .toUpperCase()
    .padStart(2, '0');
  return `${surface === 'mobile' ? 'M' : 'A'}${t}${r}`;
}

export function newEpoch(): string {
  return `${new Date().toISOString()}#${Math.random().toString(36).slice(2, 6)}`;
}
