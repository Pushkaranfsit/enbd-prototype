'use client';

import { Ban, Snowflake } from 'lucide-react';
import type { Card } from '@wallet/core';
import { cx, useBrandTheme } from '@wallet/core/ui';

/** Contactless (EMVCo-style) wave mark. */
function Contactless({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      <path d="M8.5 8.5a5 5 0 0 1 0 7" />
      <path d="M12 6a8.5 8.5 0 0 1 0 12" />
      <path d="M15.5 3.5a12 12 0 0 1 0 17" />
    </svg>
  );
}

/** EMV chip. */
function Chip() {
  return (
    <span className="relative block h-7 w-9 overflow-hidden rounded-md bg-gradient-to-br from-amber-100 via-amber-300 to-amber-500 shadow-[inset_0_1px_0_rgb(255,255,255,0.6)]" aria-hidden>
      <span className="absolute inset-x-0 top-1/2 h-px bg-amber-700/30" />
      <span className="absolute inset-y-0 left-1/3 w-px bg-amber-700/30" />
      <span className="absolute inset-y-0 right-1/3 w-px bg-amber-700/30" />
      <span className="absolute left-1/3 right-1/3 top-1.5 bottom-1.5 rounded-sm border border-amber-700/30" />
    </span>
  );
}

/** Card visual. Shows only the last 4 digits — full details come from the issuer processor’s secure view. */
export function CardFace({ card, className, revealed }: { card: Card; className?: string; revealed?: { pan: string; cvv: string } }) {
  const theme = useBrandTheme('mobile');
  const off = card.status !== 'active';
  return (
    <div className={cx('hero-surface noise sheen relative aspect-[1.586] rounded-[22px] p-5 text-left', className)} data-testid="card-face">
      {/* soft orbital highlights */}
      <span className="pointer-events-none absolute -right-16 -top-20 -z-10 h-56 w-56 rounded-full border border-white/10" aria-hidden />
      <span className="pointer-events-none absolute -right-8 -top-12 -z-10 h-40 w-40 rounded-full border border-white/10" aria-hidden />

      <div className="flex items-start justify-between">
        <span className="text-sm font-semibold tracking-tight">{theme.mobileAppName}</span>
        <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/85 backdrop-blur-md">
          {card.physical?.status === 'activated' ? 'Physical + virtual' : 'Virtual'}
        </span>
      </div>

      <div className="mt-[7%] flex items-center gap-3">
        <Chip />
        <Contactless className="h-6 w-6 text-white/80" />
      </div>

      <div className="mt-[6%] font-mono text-[17px] tracking-[0.16em] tabular-nums [text-shadow:0_1px_1px_rgb(0,0,0,0.25)]" data-testid="card-number">
        {revealed ? revealed.pan : `•••• •••• •••• ${card.last4}`}
      </div>

      <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-3 text-[11px]">
        <div className="min-w-0">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-white/55">Card holder</div>
          <div className="truncate font-medium uppercase tracking-wide">{card.holder}</div>
        </div>
        <div className="shrink-0">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-white/55">Expires{revealed ? ' · CVV' : ''}</div>
          <div className="font-medium tabular-nums">
            {card.expiry}
            {revealed ? ` · ${revealed.cvv}` : ''}
          </div>
        </div>
        <div className="ml-auto shrink-0 text-[22px] font-black italic leading-none tracking-tight">Visa</div>
      </div>

      {off && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px]">
          <span className="flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-lg">
            {card.status === 'frozen' ? <Snowflake size={14} className="text-sky-600" /> : <Ban size={14} className="text-rose-600" />}
            {card.status === 'frozen' ? 'Frozen' : 'Blocked'}
          </span>
        </div>
      )}
    </div>
  );
}
