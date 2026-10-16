'use client';

import { Play } from 'lucide-react';
import { useState } from 'react';
import { txnActions, type SimAction } from '../engine/actions';
import type { Actor, Transaction } from '../engine/types';
import { useDemo } from '../store/DemoStore';
import { Badge, Button, cx, inputCls, SimTag } from './primitives';
import { useToast } from './toast';
import { ToolButton } from './ToolDrawer';

/**
 * Presenter simulation controls for the next steps of a transaction (T+1, T+2,
 * status queries, edge cases). Every action and every outcome has its own tool button.
 */
export function TxnActions({ txn, actor, surface, disabled, disabledReason }: { txn: Transaction; actor: Actor; surface: 'mobile' | 'admin'; disabled?: boolean; disabledReason?: string }) {
  const { state } = useDemo();
  const actions = txnActions(state, txn).filter((a) => surface === 'admin' || !a.adminOnly);
  if (!actions.length) return <p className="text-xs text-ink-muted">No further simulation steps for this transaction.</p>;
  return (
    <div className="space-y-2">
      {disabled && disabledReason && <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">{disabledReason}</p>}
      {actions.map((a) => (
        <ActionRow key={a.id} a={a} txn={txn} actor={actor} disabled={disabled} />
      ))}
    </div>
  );
}

function ActionRow({ a, txn, actor, disabled }: { a: SimAction; txn: Transaction; actor: Actor; disabled?: boolean }) {
  const { dispatch } = useDemo();
  const toast = useToast();
  const [opt, setOpt] = useState(a.options?.[0]?.value ?? '');
  const optTool = a.options?.find((o) => o.value === opt)?.toolKey ?? a.toolKey;
  const run = () => {
    const r = dispatch(a.build(opt), actor);
    if (r.ok) toast(r.message ?? (r.duplicate ? 'Duplicate ignored — no posting created.' : `${a.label}: done`), r.duplicate ? 'info' : 'success');
    else toast(r.message ?? 'Action not allowed', 'error');
  };
  return (
    <div className={cx('rounded-lg border p-2.5', a.danger ? 'border-rose-200 bg-rose-50/40' : 'border-surface-line bg-surface-muted/40')}>
      <div className="flex flex-wrap items-center gap-1.5">
        {a.tday && (
          <Badge tone="slate" className="font-mono">
            {a.tday}
          </Badge>
        )}
        <span className="min-w-0 flex-1 text-sm font-medium text-ink">{a.label}</span>
        <span className="flex shrink-0 items-center gap-1">
          <SimTag>Simulate</SimTag>
          <ToolButton k={a.toolKey} txnId={txn.id} size="xs" />
        </span>
      </div>
      {a.hint && <p className="mt-1 text-[11px] text-ink-muted">{a.hint}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {a.options && (
          <>
            <select aria-label={`${a.label} outcome`} className={cx(inputCls, 'h-9 flex-1 py-1 text-xs')} value={opt} onChange={(e) => setOpt(e.target.value)}>
              {a.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ToolButton k={optTool} txnId={txn.id} size="xs" />
          </>
        )}
        <Button size="sm" variant={a.danger ? 'danger' : 'primary'} onClick={run} disabled={disabled} className="ml-auto" data-action={a.id}>
          <Play size={12} /> Run
        </Button>
      </div>
    </div>
  );
}
