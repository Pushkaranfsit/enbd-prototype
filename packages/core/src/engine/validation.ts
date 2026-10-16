/** IBAN helpers (ISO 13616 mod-97). Used to validate fictional demo IBANs. */

function mod97(numeric: string): number {
  let rem = 0;
  for (let i = 0; i < numeric.length; i += 7) {
    rem = Number(String(rem) + numeric.slice(i, i + 7)) % 97;
  }
  return rem;
}

function toNumeric(s: string): string {
  return s
    .toUpperCase()
    .split('')
    .map((ch) => (/[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch))
    .join('');
}

export function normalizeIban(iban: string): string {
  return iban.replace(/\s+/g, '').toUpperCase();
}

export function formatIban(iban: string): string {
  return normalizeIban(iban).replace(/(.{4})/g, '$1 ').trim();
}

export function makeIban(country: string, bankCode: string, account: string): string {
  const bban = `${bankCode}${account}`;
  const check = 98 - mod97(toNumeric(`${bban}${country}00`));
  return `${country}${String(check).padStart(2, '0')}${bban}`;
}

export interface IbanCheck {
  valid: boolean;
  reason?: string;
}

/** UAE IBANs: AE + 2 check digits + 3-digit bank code + 16-digit account (23 chars). */
export function validateIban(input: string): IbanCheck {
  const iban = normalizeIban(input);
  if (!iban) return { valid: false, reason: 'Enter an IBAN' };
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(iban)) return { valid: false, reason: 'IBAN format is not recognised' };
  if (iban.startsWith('AE') && iban.length !== 23) return { valid: false, reason: 'UAE IBANs have 23 characters' };
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  if (mod97(toNumeric(rearranged)) !== 1) return { valid: false, reason: 'IBAN check digits are invalid' };
  return { valid: true };
}

export function maskIban(iban: string): string {
  const n = normalizeIban(iban);
  return `${n.slice(0, 4)} •••• •••• ${n.slice(-4)}`;
}
