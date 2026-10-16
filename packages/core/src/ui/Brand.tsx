'use client';

import { FlaskConical } from 'lucide-react';
import { useEffect } from 'react';
import { brand, defaultTheme, fontOption, themeCssVariables } from '../config/brand';
import type { BrandTheme, DemoState } from '../engine/types';
import { useDemoOptional } from '../store/DemoStore';
import { cx } from './primitives';

/** Logo from the branding configuration (placeholder until the official file is supplied). */
export function BrandLogo({ size = 32, className, withName = true, nameClass, subtitle }: { size?: number; className?: string; withName?: boolean; nameClass?: string; subtitle?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={brand.logo.src} alt={brand.logo.alt} width={size} height={size} className="shrink-0 rounded-lg" />
      {withName && (
        <span className="leading-tight">
          <span className={cx('block text-sm font-semibold text-ink', nameClass)}>{brand.clientName}</span>
          {subtitle && <span className="block text-[11px] text-ink-muted">{subtitle}</span>}
        </span>
      )}
    </span>
  );
}

export function PrototypeBanner({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div role="note" className={cx('flex items-center gap-2 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900', className)}>
      <FlaskConical size={13} className="shrink-0" />
      <span>{compact ? 'Prototype — simulated data. Not an official production application.' : brand.disclaimer}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ runtime theme */

/** The theme live on a surface: the admin panel uses the approved version; the mobile app uses the deployed version. */
export function activeTheme(S: DemoState | undefined, target: 'admin' | 'mobile'): BrandTheme {
  if (!S) return defaultTheme() as BrandTheme;
  const id = target === 'admin' ? S.branding.adminVersionId : S.branding.mobileVersionId;
  return (S.branding.versions.find((v) => v.id === id)?.theme ?? defaultTheme()) as BrandTheme;
}

export function useBrandTheme(target: 'admin' | 'mobile'): BrandTheme {
  const demo = useDemoOptional();
  return activeTheme(demo?.rawState, target);
}

export function loadFont(fontKey: string): void {
  if (typeof document === 'undefined') return;
  const f = fontOption(fontKey);
  if (!f.google) return;
  const id = `brand-font-${f.key}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.appendChild(link);
}

/** Applies the live theme (colours as CSS variables, font) to the document at runtime. */
export function BrandRuntime({ target, override }: { target: 'admin' | 'mobile'; override?: BrandTheme | null }) {
  const live = useBrandTheme(target);
  const theme = override ?? live;
  const key = JSON.stringify(theme);
  useEffect(() => {
    const vars = themeCssVariables(theme);
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    loadFont(theme.fontKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
