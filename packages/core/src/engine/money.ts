import { brand } from '../config/brand';
import type { Minor } from './types';

export const toMinor = (major: number): Minor => Math.round(major * 100);
export const toMajor = (minor: Minor): number => minor / 100;

/** Percentage of an amount, rounded to the nearest minor unit. */
export const pctOf = (amount: Minor, ratePct: number): Minor => Math.round((amount * ratePct) / 100);

const formatters = new Map<string, Intl.NumberFormat>();

export function fmtMoney(minor: Minor, currency: string = brand.currency.code, opts: { sign?: boolean } = {}): string {
  const key = `${currency}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(brand.currency.locale, {
        style: 'currency',
        currency,
        currencyDisplay: 'code',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      f = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    formatters.set(key, f);
  }
  const s = f.format(Math.abs(minor) / 100).replace(/ /g, ' ');
  const prefixed = /[A-Z]{3}/.test(s) ? s : `${currency} ${s}`;
  if (minor < 0) return `−${prefixed}`;
  if (opts.sign && minor > 0) return `+${prefixed}`;
  return prefixed;
}

/** Plain number without currency code, e.g. "1,000.00". */
export function fmtAmount(minor: Minor): string {
  const s = (Math.abs(minor) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return minor < 0 ? `−${s}` : s;
}

export function parseMajorInput(v: string): Minor | null {
  const cleaned = v.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return toMinor(n);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function fmtDate(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}
