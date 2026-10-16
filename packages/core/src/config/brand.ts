/**
 * WHITE-LABEL BRANDING CONFIGURATION
 * ----------------------------------
 * This is the only place the client brand is defined. The wallet engine, ledger,
 * reconciliation and business rules never read from this file except for display.
 *
 * To rebrand for another client:
 *   1. Change the values below (names, colours, font, disclaimer).
 *   2. Replace /public/brand/logo.svg and /public/brand/favicon.svg in BOTH apps
 *      (or point `logo.src` / `favicon` at new files).
 * No other code changes are required.
 */
export interface BrandConfig {
  key: string;
  /** Client (bank) brand name as shown in the UI. */
  clientName: string;
  clientShortName: string;
  mobileAppName: string;
  adminAppName: string;
  tagline: string;
  logo: {
    /** Path inside each app's /public folder. Replace with the supplied official logo file. */
    src: string;
    alt: string;
    /** When true the logo file is a neutral placeholder and a "logo placeholder" hint is shown in Configuration. */
    isPlaceholder: boolean;
  };
  favicon: string;
  colors: {
    primary: string;
    accent: string;
    teal: string;
    navy: string;
    soft: string;
  };
  font: string;
  /** Shown permanently in both apps. Never remove: the prototypes must not imply an approved production app. */
  disclaimer: string;
  currency: { code: string; locale: string };
}

export const brand: BrandConfig = {
  key: 'enbd',
  clientName: 'Emirates NBD',
  clientShortName: 'ENBD',
  mobileAppName: 'Emirates NBD Wallet',
  adminAppName: 'Wallet Operations Console',
  tagline: 'Your everyday digital wallet',
  logo: {
    src: '/brand/logo.svg',
    alt: 'Client logo',
    isPlaceholder: true,
  },
  favicon: '/brand/favicon.svg',
  colors: {
    primary: '#0B3D91',
    accent: '#1F6FEB',
    teal: '#0F9D8F',
    navy: '#0B1F3A',
    soft: '#EEF3FB',
  },
  font: "'Inter', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  disclaimer:
    'Prototype for client presentation. All customers, balances and money movements are simulated. This is not an official or approved production application.',
  currency: { code: 'AED', locale: 'en-AE' },
};

/** Converts "#RRGGBB" to "R G B" for Tailwind's rgb(var(--x) / alpha) pattern. */
export function hexToRgbTriplet(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function brandCssVariables(b: BrandConfig = brand): Record<string, string> {
  return {
    '--brand-primary': hexToRgbTriplet(b.colors.primary),
    '--brand-accent': hexToRgbTriplet(b.colors.accent),
    '--brand-teal': hexToRgbTriplet(b.colors.teal),
    '--brand-navy': hexToRgbTriplet(b.colors.navy),
    '--brand-soft': hexToRgbTriplet(b.colors.soft),
    '--brand-font': b.font,
  };
}

/* ------------------------------------------------------------------------
 * Runtime theming (editable from the admin panel, approved by a checker).
 * Font options are system stacks or Google Fonts loaded on demand; in
 * production the client's licensed brand font would be self-hosted.
 * ---------------------------------------------------------------------- */

export interface FontOption {
  key: string;
  label: string;
  stack: string;
  /** Google Fonts family to load at runtime (omitted for system stacks). */
  google?: string;
  note?: string;
}

export const FONT_OPTIONS: FontOption[] = [
  { key: 'inter', label: 'Inter / system (default)', stack: "'Inter', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" },
  { key: 'inter-web', label: 'Inter (web font)', stack: "'Inter', 'Segoe UI', Roboto, Arial, sans-serif", google: 'Inter:wght@400;500;600;700' },
  { key: 'system', label: 'System UI (device font)', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, sans-serif" },
  { key: 'cairo', label: 'Cairo (Latin + Arabic)', stack: "'Cairo', 'Segoe UI', Tahoma, sans-serif", google: 'Cairo:wght@400;500;600;700', note: 'Supports Arabic script.' },
  { key: 'noto', label: 'Noto Sans', stack: "'Noto Sans', 'Segoe UI', Arial, sans-serif", google: 'Noto+Sans:wght@400;500;600;700' },
  { key: 'roboto', label: 'Roboto', stack: "'Roboto', 'Segoe UI', Arial, sans-serif", google: 'Roboto:wght@400;500;700' },
  { key: 'open-sans', label: 'Open Sans', stack: "'Open Sans', 'Segoe UI', Arial, sans-serif", google: 'Open+Sans:wght@400;500;600;700' },
  { key: 'poppins', label: 'Poppins', stack: "'Poppins', 'Segoe UI', Arial, sans-serif", google: 'Poppins:wght@400;500;600;700' },
  { key: 'montserrat', label: 'Montserrat', stack: "'Montserrat', 'Segoe UI', Arial, sans-serif", google: 'Montserrat:wght@400;500;600;700' },
  { key: 'helvetica', label: 'Helvetica / Arial', stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { key: 'verdana', label: 'Verdana (wide, high legibility)', stack: 'Verdana, Geneva, Tahoma, sans-serif' },
  { key: 'georgia', label: 'Georgia (serif)', stack: "Georgia, Cambria, 'Times New Roman', serif" },
];

export function fontOption(key: string): FontOption {
  return FONT_OPTIONS.find((f) => f.key === key) ?? FONT_OPTIONS[0];
}

export interface ThemeLike {
  mobileAppName: string;
  adminAppName: string;
  colors: BrandConfig['colors'];
  fontKey: string;
}

export function defaultTheme(b: BrandConfig = brand): ThemeLike {
  return { mobileAppName: b.mobileAppName, adminAppName: b.adminAppName, colors: { ...b.colors }, fontKey: 'inter' };
}

export function themeCssVariables(t: ThemeLike): Record<string, string> {
  return {
    '--brand-primary': hexToRgbTriplet(t.colors.primary),
    '--brand-accent': hexToRgbTriplet(t.colors.accent),
    '--brand-teal': hexToRgbTriplet(t.colors.teal),
    '--brand-navy': hexToRgbTriplet(t.colors.navy),
    '--brand-soft': hexToRgbTriplet(t.colors.soft),
    '--brand-font': fontOption(t.fontKey).stack,
  };
}

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function luminance(hex: string): number {
  const [r, g, b] = hexToRgbTriplet(hex)
    .split(' ')
    .map((x) => Number(x) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}
