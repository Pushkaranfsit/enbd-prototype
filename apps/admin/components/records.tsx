'use client';

import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useDemo } from '@wallet/core/store';
import { Button, cx, Field, inputCls, Modal, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from './session';

/**
 * Record gate: a transaction, wallet or customer record opens only after its exact ID has
 * been entered (here or in Investigate). Opening a customer also opens that customer's
 * wallet and transactions for this browser tab. Every lookup is audited.
 */
export function RecordGate({ id, kind, related = [], children }: { id: string; kind: 'Transaction' | 'Wallet' | 'Customer' | 'Card'; related?: Array<string | undefined>; children: ReactNode }) {
  const admin = useAdmin();
  const { dispatch } = useDemo();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const open = admin.isUnlocked(id) || related.some((r) => r && admin.isUnlocked(r));
  if (open) return <>{children}</>;
  return (
    <div className="mx-auto max-w-md rounded-xl border border-surface-line bg-white p-6 shadow-card" data-testid="record-gate">
      <Lock className="text-ink-faint" size={24} />
      <h1 className="mt-2 text-lg font-semibold">Enter the {kind.toLowerCase()} ID to open this record</h1>
      <form
        className="mt-4 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim().toUpperCase() !== id.toUpperCase()) {
            dispatch({ type: 'RECORD_LOOKUP', query: value.trim() }, admin.actor);
            setError('That ID does not match this record.');
            return;
          }
          dispatch({ type: 'RECORD_LOOKUP', query: value.trim(), found: id }, admin.actor);
          admin.unlock([id]);
        }}
      >
        <input className={inputCls} autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={`${kind} ID`} aria-label={`${kind} ID`} data-testid="gate-input" />
        {error && <p className="text-xs text-rose-700">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" data-testid="gate-open">
            <KeyRound size={14} /> Open record
          </Button>
          <Link href="/investigate">
            <Button type="button" variant="secondary">
              Investigate
            </Button>
          </Link>
        </div>
      </form>
    </div>
  );
}

/** Audited, permission-checked reveal of personal data for one record. Hidden again after 2 minutes or on leaving the page. */
export function usePiiReveal(entity: 'Customer' | 'Wallet' | 'Transaction', entityId: string) {
  const admin = useAdmin();
  const { dispatch } = useDemo();
  const toast = useToast();
  const [revealed, setRevealed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => {
    setRevealed(false);
  }, [entityId, admin.user.id]);
  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(false), 120_000);
    return () => clearTimeout(t);
  }, [revealed]);
  const allowed = admin.can('pii.reveal');
  const button = (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => (revealed ? setRevealed(false) : setAsking(true))}
      disabled={!allowed && !revealed}
      title={allowed ? 'Reveal personal data (reason required, audited)' : 'Your role cannot reveal personal data'}
      data-testid="pii-reveal"
    >
      {revealed ? <EyeOff size={13} /> : <Eye size={13} />} {revealed ? 'Mask again' : 'Reveal personal data'}
    </Button>
  );
  const modal = (
    <Modal
      open={asking}
      onClose={() => setAsking(false)}
      title="Reveal personal data"
      footer={
        <>
          <Button variant="secondary" onClick={() => setAsking(false)}>
            Cancel
          </Button>
          <Button
            disabled={reason.trim().length < 5}
            data-testid="pii-confirm"
            onClick={() => {
              const r = dispatch({ type: 'PII_REVEAL', entity, entityId, reason }, admin.actor);
              if (r.ok) {
                setRevealed(true);
                setAsking(false);
                setReason('');
                toast('Revealed for 2 minutes — recorded in the audit trail.', 'info');
              } else toast(r.message ?? 'Not permitted', 'error');
            }}
          >
            Reveal
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-muted">
        You are about to see unmasked personal data for <span className="font-mono">{entityId}</span>. Your name, role, the time and this reason are written to the audit trail.
      </p>
      <Field label="Reason (e.g. customer call reference)">
        <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus data-testid="pii-reason" />
      </Field>
    </Modal>
  );
  return { revealed, button, modal, allowed };
}

/** A value that is masked unless revealed. */
export function Pii({ masked, raw, revealed, mono }: { masked: ReactNode; raw: ReactNode; revealed: boolean; mono?: boolean }) {
  return (
    <span className={cx(mono && 'font-mono text-xs', revealed ? 'rounded bg-amber-50 px-1 text-amber-950' : 'text-ink')} title={revealed ? 'Revealed — audited' : 'Masked personal data'}>
      {revealed ? raw : masked}
    </span>
  );
}

export function DataProtectionNote({ className }: { className?: string }) {
  return (
    <p className={cx('flex items-center gap-1.5 text-[11px] text-ink-faint', className)}>
      <Lock size={11} /> Personal data is masked. Reveal is limited to permitted roles, needs a reason and is audited. <ToolButton k="adm.investigate" size="xs" />
    </p>
  );
}
