'use client';

import { useMemo, useState } from 'react';
import { accountName, ADJUSTABLE_ACCOUNTS, fmtAmount, fmtMoney, parseMajorInput, recommendedProposals, toMajor, type ExceptionItem, type JournalLine, type Proposal, type ProposalKind } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, Field, inputCls, Mono, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from './session';

const dr = (account: string, amount: number, sub?: string): JournalLine => ({ account, sub, debit: amount, credit: 0 });
const cr = (account: string, amount: number, sub?: string): JournalLine => ({ account, sub, debit: 0, credit: amount });

export function ProposalForm({ exc, existing, onDone }: { exc?: ExceptionItem; existing?: Proposal; onDone?: () => void }) {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const templates = useMemo(() => (exc ? recommendedProposals(state, exc) : []), [state, exc]);
  const initialKey = existing ? (templates.find((t) => t.title === existing.title)?.key ?? 'custom') : (templates[0]?.key ?? 'custom');
  const [key, setKey] = useState(initialKey);
  const tpl = templates.find((t) => t.key === key);
  const [amount, setAmount] = useState(String(toMajor(existing?.amount ?? tpl?.defaultAmount ?? exc?.amount ?? 0)));
  const [reason, setReason] = useState(existing?.reason ?? '');
  const [evidence, setEvidence] = useState(existing?.evidence ?? (exc ? exc.evidence.join('; ') : ''));
  const [walletId, setWalletId] = useState<string>(existing?.target.walletId ?? tpl?.target.walletId ?? '');
  const [kind, setKind] = useState<ProposalKind>(existing?.kind ?? tpl?.kind ?? 'adjustment');
  const [drAcct, setDrAcct] = useState(existing?.lines[0]?.account ?? '2300');
  const [crAcct, setCrAcct] = useState(existing?.lines.find((l) => l.credit > 0)?.account ?? '2100');
  const minor = parseMajorInput(amount) ?? 0;
  const wallets = Object.values(state.wallets);
  const target = { ...(tpl?.target ?? {}), walletId: walletId || tpl?.target.walletId };
  const lines: JournalLine[] =
    key === 'custom'
      ? [dr(drAcct, minor, drAcct === '2100' ? walletId : undefined), cr(crAcct, minor, crAcct === '2100' ? walletId : undefined)]
      : tpl
        ? tpl.build(minor, target)
        : [];
  const needsWallet = key === 'custom' ? drAcct === '2100' || crAcct === '2100' : !!tpl && lines.some((l) => l.account === '2100' || l.account === '2130' || l.account === '2400');
  const missingWallet = needsWallet && !target.walletId;
  const canSubmit = admin.can('proposal.create') && minor > 0 && reason.trim().length > 3 && !missingWallet;

  const save = (submit: boolean) => {
    const r = dispatch(
      {
        type: 'PROPOSAL_SAVE',
        proposalId: existing?.id,
        exceptionId: exc?.id ?? existing?.exceptionId,
        kind: key === 'custom' ? kind : (tpl?.kind ?? kind),
        title: key === 'custom' ? 'Custom adjustment' : (tpl?.title ?? 'Adjustment'),
        amount: minor,
        reason,
        evidence,
        refs: [exc?.txnId, exc?.reference].filter(Boolean) as string[],
        lines,
        followUp: key === 'custom' ? 'none' : tpl?.followUp,
        target,
        submit,
      },
      admin.actor,
    );
    toast(r.ok ? (submit ? 'Submitted — Pending Checker Approval' : 'Saved as Draft') : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
    if (r.ok) onDone?.();
  };

  return (
    <div className="space-y-3">
      {!admin.can('proposal.create') && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Your role ({admin.role?.name ?? 'inactive'}) cannot propose adjustments. Switch to an Operations Maker, Finance analyst or Head of Operations in the header.</p>}
      <div className="flex items-center gap-2">
        <Field label="Proposed action" className="flex-1">
          <select className={inputCls} value={key} onChange={(e) => setKey(e.target.value)} data-testid="proposal-template">
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.title} ({t.kind.replace('_', ' ')})
              </option>
            ))}
            <option value="custom">Custom adjustment</option>
          </select>
        </Field>
        <ToolButton k="adm.mc.propose" size="xs" className="mt-5" />
      </div>
      {tpl && key !== 'custom' && <p className="text-xs text-ink-muted">{tpl.description}</p>}
      {key === 'custom' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Field label="Type">
            <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as ProposalKind)}>
              <option value="adjustment">Adjustment</option>
              <option value="suspense_release">Suspense release</option>
              <option value="write_off">Write-off</option>
            </select>
          </Field>
          <Field label="Debit account">
            <select className={inputCls} value={drAcct} onChange={(e) => setDrAcct(e.target.value)}>
              {ADJUSTABLE_ACCOUNTS.map((a) => (
                <option key={a} value={a}>
                  {a} {accountName(a)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Credit account">
            <select className={inputCls} value={crAcct} onChange={(e) => setCrAcct(e.target.value)}>
              {ADJUSTABLE_ACCOUNTS.map((a) => (
                <option key={a} value={a}>
                  {a} {accountName(a)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label={`Amount (${exc?.currency ?? state.config.currency})`}>
          <input className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" data-testid="proposal-amount" />
        </Field>
        {needsWallet && (
          <Field label="Customer wallet" error={missingWallet ? 'Select the wallet' : undefined}>
            <select className={inputCls} value={target.walletId ?? ''} onChange={(e) => setWalletId(e.target.value)} data-testid="proposal-wallet">
              <option value="">— select —</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.id} · {state.customers[w.customerId]?.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <Field label="Reason" error={reason && reason.trim().length <= 3 ? 'Add a short reason' : undefined}>
        <textarea className={cx(inputCls, 'h-16')} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this action is needed" data-testid="proposal-reason" />
      </Field>
      <Field label="Supporting evidence">
        <textarea className={cx(inputCls, 'h-16')} value={evidence} onChange={(e) => setEvidence(e.target.value)} />
      </Field>
      <div className="rounded-lg border border-surface-line bg-surface-muted/50 p-3">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Journal preview — posts only after checker approval (simulated ledger only)</div>
        <table className="w-full text-xs">
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td className="py-0.5">{l.debit ? 'Dr' : 'Cr'}</td>
                <td className="py-0.5">
                  <Mono>{l.account}</Mono> {accountName(l.account)}
                  {l.sub ? ` · ${l.sub}` : ''}
                </td>
                <td className="py-0.5 text-right tabular-nums">{fmtAmount(l.debit || l.credit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-1 text-[11px] text-ink-muted">
          Balanced: {fmtMoney(lines.reduce((s, l) => s + l.debit, 0))} debit = {fmtMoney(lines.reduce((s, l) => s + l.credit, 0))} credit
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={!canSubmit} onClick={() => save(false)}>
          Save draft
        </Button>
        <Button disabled={!canSubmit} onClick={() => save(true)} data-testid="proposal-submit">
          {existing?.status === 'rejected' ? 'Resubmit for approval' : 'Submit for approval'}
        </Button>
      </div>
    </div>
  );
}
