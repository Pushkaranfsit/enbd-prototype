'use client';

import { Ban, Snowflake } from 'lucide-react';
import type { Card } from '@wallet/core';
import { cx, useBrandTheme } from '@wallet/core/ui';

/** Card visual. Shows only the last 4 digits — full details come from the issuer processor’s secure view. */
export function CardFace({ card, className, revealed }: { card: Card; className?: string; revealed?: { pan: string; cvv: string } }) {
  const theme = useBrandTheme('mobile');
  const off = card.status !== 'active';
  return (
    <div className={cx('relative aspect-[1.586] overflow-hidden rounded-2xl bg-gradient-to-br from-brand-navy via-brand to-brand-accent p-5 text-left text-white shadow-lift', className)} data-testid="card-face">
      <div className="flex items-start justify-between">
        <span className="text-sm font-semibold">{theme.mobileAppName}</span>
        <span className="text-xs font-medium text-white/80">{card.physical?.status === 'activated' ? 'Physical + virtual' : 'Virtual'}</span>
      </div>
      <div className="mt-[14%] font-mono text-lg tracking-[0.18em]" data-testid="card-number">
        {revealed ? revealed.pan : `•••• •••• •••• ${card.last4}`}
      </div>
      <div className="absolute inset-x-5 bottom-4 flex items-end justify-between text-[11px]">
        <div>
          <div className="text-white/60">Card holder</div>
          <div className="font-medium tracking-wide">{card.holder}</div>
        </div>
        <div className="text-right">
          <div className="text-white/60">Expires{revealed ? ' · CVV' : ''}</div>
          <div className="font-medium">
            {card.expiry}
            {revealed ? ` · ${revealed.cvv}` : ''}
          </div>
        </div>
        <div className="text-right text-sm font-semibold">Visa</div>
      </div>
      <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" aria-hidden />
      {off && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px]">
          <span className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink">
            {card.status === 'frozen' ? <Snowflake size={14} /> : <Ban size={14} />}
            {card.status === 'frozen' ? 'Frozen' : 'Blocked'}
          </span>
        </div>
      )}
    </div>
  );
}
