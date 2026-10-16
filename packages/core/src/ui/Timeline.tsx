'use client';

import { AlertTriangle, Banknote, CheckCircle2, Circle, CircleDot, MinusCircle, XCircle } from 'lucide-react';
import { addDays, fmtDate, fmtDateTime } from '../engine/money';
import type { ReactNode } from 'react';
import type { StepStatus, Transaction } from '../engine/types';
import { AwaitingTag, Badge, cx } from './primitives';
import { ToolButton } from './ToolDrawer';

const ICON: Record<StepStatus, ReactNode> = {
  done: <CheckCircle2 size={18} className="text-emerald-600" />,
  current: <CircleDot size={18} className="text-brand-accent" />,
  upcoming: <Circle size={18} className="text-slate-300" />,
  failed: <XCircle size={18} className="text-rose-600" />,
  skipped: <MinusCircle size={18} className="text-slate-300" />,
  warning: <AlertTriangle size={18} className="text-amber-500" />,
};

/** Business flow with client T+ timeline; every step has its own tool button. */
export function Timeline({ txn, technical = true, compact }: { txn: Transaction; technical?: boolean; compact?: boolean }) {
  return (
    <ol className="relative">
      {txn.steps.map((s, i) => {
        const date = s.offset === null ? undefined : addDays(txn.businessDate, s.offset);
        return (
          <li key={s.key} className="relative flex gap-3 pb-3 last:pb-0">
            {i < txn.steps.length - 1 && <span className="absolute left-[8.5px] top-5 h-[calc(100%-12px)] w-px bg-slate-200" aria-hidden />}
            <span className="relative z-10 mt-0.5 shrink-0 bg-white">{ICON[s.status]}</span>
            <div className={cx('min-w-0 flex-1', (s.status === 'upcoming' || s.status === 'skipped') && 'opacity-60')}>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="slate" className="font-mono" title={/T\+[0125]/.test(s.tday) ? 'Client timing — Confirmed in client documentation' : undefined}>
                  {s.tday}
                </Badge>
                {date && !compact && <span className="text-[11px] text-ink-faint">{fmtDate(date)}</span>}
                {s.bank && technical && (
                  <span title="Bank account movement in the client process" className="text-emerald-700">
                    <Banknote size={14} />
                  </span>
                )}
                {s.awaiting && technical && <AwaitingTag compact />}
                <ToolButton k={s.key} txnId={txn.id} size="xs" className="ml-auto" />
              </div>
              <div className={cx('mt-0.5 text-sm', s.status === 'current' ? 'font-semibold text-ink' : 'text-ink')}>{s.label}</div>
              {s.note && <div className="mt-0.5 text-xs text-ink-muted">{s.note}</div>}
              {s.at && technical && !compact && <div className="text-[11px] text-ink-faint">Simulated at {fmtDateTime(s.at)}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
