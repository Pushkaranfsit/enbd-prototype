'use client';

import { BadgeCheck, Fingerprint, ShieldCheck, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { fmtDateTime, fmtMoney, formatIban, ROLE_LABEL, USE_CASE_LABEL, walletSummary, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, KV, StatusBadge, ToolButton, useToast } from '@wallet/core/ui';
import { kycTone } from '@/components/format';
import { Pii, RecordGate, usePiiReveal } from '@/components/records';
import { useAdmin } from '@/components/session';
import { PageHeader, Table, Td, UcChips } from '@/components/ui';

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useDemo();
  const c = state.customers[decodeURIComponent(id)];
  if (!c) return <p className="text-sm text-ink-muted">No customer with that ID.</p>;
  return (
    <RecordGate id={c.id} kind="Customer">
      <CustomerRecord customerId={c.id} />
    </RecordGate>
  );
}

function CustomerRecord({ customerId }: { customerId: string }) {
  const { state, rawState, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const pii = usePiiReveal('Customer', customerId);
  const [uc, setUc] = useState('all');
  const c = state.customers[customerId];
  const rc = rawState.customers[customerId];
  const w = c.walletId ? state.wallets[c.walletId] : undefined;
  const rw = c.walletId ? rawState.wallets[c.walletId] : undefined;
  const sum = w ? walletSummary(state, w.id) : undefined;
  const allTx = w ? walletTransactions(state, w.id) : [];
  const txns = allTx.filter((t) => uc === 'all' || t.useCase === uc);
  const bens = Object.values(state.beneficiaries).filter((b) => b.customerId === c.id);
  const history = state.audit.filter((a) => a.surface === 'admin' && (a.entityId === c.id || (w && a.entityId === w.id) || bens.some((b) => b.id === a.entityId))).reverse();
  const act = (fn: () => { ok: boolean; message?: string }, okMsg: string) => {
    const r = fn();
    toast(r.ok ? okMsg : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
  };
  const kyc = admin.can('kyc.decide');
  const restrict = admin.can('account.restrict');
  return (
    <div>
      <PageHeader
        title={<Pii masked={c.name} raw={rc.name} revealed={pii.revealed} />}
        parent={{ label: 'Investigate', href: '/investigate' }}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2">
            <span className="font-mono">{c.id}</span> · <Pii masked={c.email} raw={rc.email} revealed={pii.revealed} /> · <Pii masked={c.mobile} raw={rc.mobile} revealed={pii.revealed} /> · {c.segment}
          </span>
        }
        info="investigate"
        actions={
          <>
            {pii.button}
            <Link href="/investigate">
              <Button variant="secondary" size="sm">
                Investigate
              </Button>
            </Link>
          </>
        }
      />
      {pii.modal}
      {!kyc && !restrict && <p className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs">{admin.role?.name ?? 'Your role'} can view this record but cannot change KYC or restrictions.</p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Control icon={<Fingerprint size={18} />} title="1 · Identity verification (UAE Pass)" tool="onb.uaepass" status={c.uaePass.status}>
          <KV k="Reference">{c.uaePass.ref ?? '—'}</KV>
          <KV k="Updated">{c.uaePass.at ? fmtDateTime(c.uaePass.at) : '—'}</KV>
        </Control>
        <Control icon={<ShieldCheck size={18} />} title="2 · AML / sanctions screening" tool="onb.aml" status={c.aml.status}>
          <KV k="Provider">To be confirmed</KV>
          <KV k="Case reference">{c.aml.ref ?? '—'}</KV>
          <KV k="Note">{c.aml.note ?? '—'}</KV>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(['cleared', 'manual_review', 'rejected'] as const).map((o) => (
              <Button
                key={o}
                size="sm"
                variant={o === 'cleared' ? 'success' : o === 'rejected' ? 'danger' : 'secondary'}
                disabled={!kyc || c.uaePass.status !== 'verified' || c.aml.status === o}
                onClick={() => act(() => dispatch({ type: 'AML_RESULT', customerId: c.id, outcome: o, note: `Outcome recorded by ${admin.user.name} (simulated provider result)` }, admin.actor), `Screening: ${o}`)}
              >
                {o === 'cleared' ? 'Record cleared' : o === 'rejected' ? 'Record rejected' : 'Manual review'}
              </Button>
            ))}
            <ToolButton k="onb.edge.aml_review" size="xs" />
          </div>
        </Control>
        <Control icon={<UserCheck size={18} />} title="3 · Internal approval" tool="onb.approval" status={c.approval.status}>
          <KV k="Decided by">{c.approval.by ?? '—'}</KV>
          <KV k="Note">{c.approval.note ?? '—'}</KV>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" variant="success" disabled={!kyc} onClick={() => act(() => dispatch({ type: 'KYC_DECISION', customerId: c.id, decision: 'approve', note: 'Approved after review (simulated)' }, admin.actor), 'Approved')} data-testid="kyc-approve">
              Approve
            </Button>
            <Button size="sm" variant="secondary" disabled={!kyc} onClick={() => act(() => dispatch({ type: 'KYC_DECISION', customerId: c.id, decision: 'review', note: 'Kept under review' }, admin.actor), 'Kept under review')}>
              Review
            </Button>
            <Button size="sm" variant="danger" disabled={!kyc} onClick={() => act(() => dispatch({ type: 'KYC_DECISION', customerId: c.id, decision: 'reject', note: 'Rejected (simulated)' }, admin.actor), 'Rejected')}>
              Reject
            </Button>
          </div>
        </Control>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Wallet and VIBAN" actions={<ToolButton k="onb.wallet" size="xs" />}>
          {w && rw ? (
            <dl>
              <KV k="Wallet">
                <Link href={`/wallets/${w.id}`} className="font-mono text-brand-accent hover:underline">
                  {w.id}
                </Link>{' '}
                <Badge tone={kycTone(w.status)}>{w.status}</Badge>
              </KV>
              <KV k="VIBAN">
                <Pii masked={formatIban(w.viban)} raw={formatIban(rw.viban)} revealed={pii.revealed} mono /> <Badge tone={kycTone(w.vibanStatus)}>{w.vibanStatus}</Badge>
              </KV>
              <KV k="Can receive">{w.canReceive ? 'Yes' : 'No'}</KV>
              <KV k="Ledger balance">{fmtMoney(sum!.ledger)}</KV>
              <KV k="Available">{fmtMoney(sum!.available)}</KV>
              <KV k="Holds">{fmtMoney(sum!.holds)}</KV>
              <KV k="Pending incoming">{fmtMoney(sum!.pendingIn)}</KV>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(['active', 'restricted', 'inactive'] as const).map((s) => (
                  <Button key={s} size="sm" variant="secondary" disabled={!restrict || w.status === s} onClick={() => act(() => dispatch({ type: 'WALLET_UPDATE', walletId: w.id, status: s }, admin.actor), `Wallet ${s}`)}>
                    Set {s}
                  </Button>
                ))}
                <Button size="sm" variant="secondary" disabled={!restrict} onClick={() => act(() => dispatch({ type: 'WALLET_UPDATE', walletId: w.id, canReceive: !w.canReceive }, admin.actor), 'Updated')}>
                  {w.canReceive ? 'Block receiving' : 'Allow receiving'}
                </Button>
                <Button size="sm" variant="secondary" disabled={!restrict} onClick={() => act(() => dispatch({ type: 'WALLET_UPDATE', walletId: w.id, vibanStatus: w.vibanStatus === 'active' ? 'inactive' : 'active' }, admin.actor), 'VIBAN updated')}>
                  {w.vibanStatus === 'active' ? 'Deactivate VIBAN' : 'Activate VIBAN'}
                </Button>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-ink-muted">No wallet yet — onboarding not complete.</p>
          )}
        </Card>
        <Card title="Beneficiaries (UC3)" actions={<ToolButton k="uc3.screening" size="xs" />}>
          {bens.length ? (
            <ul className="space-y-2 text-xs">
              {bens.map((b) => {
                const rb = rawState.beneficiaries[b.id];
                return (
                  <li key={b.id} className="rounded-lg border border-surface-line p-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-ink-faint">{b.id}</span>
                      <Pii masked={b.name} raw={rb.name} revealed={pii.revealed} />
                      <Badge tone={b.screening === 'cleared' ? 'green' : b.screening === 'rejected' ? 'red' : 'amber'}>screening {b.screening}</Badge>
                      {!b.coolingOffComplete && <Badge tone="amber">cooling-off</Badge>}
                    </div>
                    <div className="mt-0.5">
                      <Pii masked={b.iban} raw={formatIban(rb.iban)} revealed={pii.revealed} mono />
                    </div>
                    {b.screening === 'pending' && (
                      <div className="mt-1.5 flex gap-1.5">
                        <Button size="sm" variant="success" disabled={!kyc} onClick={() => act(() => dispatch({ type: 'UC3_BENEFICIARY_UPDATE', beneficiaryId: b.id, screening: 'cleared' }, admin.actor), 'Beneficiary cleared')}>
                          Clear
                        </Button>
                        <Button size="sm" variant="danger" disabled={!kyc} onClick={() => act(() => dispatch({ type: 'UC3_BENEFICIARY_UPDATE', beneficiaryId: b.id, screening: 'rejected' }, admin.actor), 'Beneficiary rejected')}>
                          Reject
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">None.</p>
          )}
          {c.restrictions.length > 0 && (
            <>
              <h4 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-ink-faint">Restrictions</h4>
              <ul className="space-y-1 text-xs text-amber-900">
                {c.restrictions.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card title="Admin audit history (desktop)">
          <ul className="max-h-64 space-y-2 overflow-y-auto text-xs">
            {history.map((a) => (
              <li key={a.id}>
                <div className="font-medium">{a.action}</div>
                <div className="text-ink-muted">
                  {fmtDateTime(a.at)} · {a.actor} ({ROLE_LABEL[a.actorRole] ?? a.actorRole}) · {a.detail}
                </div>
              </li>
            ))}
            {!history.length && <li className="text-ink-muted">No admin actions yet.</li>}
          </ul>
        </Card>
      </div>

      {w && (
        <>
          <div className="mb-2 mt-6 flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold">Transactions</h2>
            <UcChips value={uc} onChange={setUc} include={['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6']} counts={Object.fromEntries(['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6'].map((u) => [u, allTx.filter((t) => u === 'all' || t.useCase === u).length]))} />
          </div>
          <Table head={['Transaction ID', 'Use case', 'Amount', 'Status', 'Customer sees', 'Created']} minWidth={760}>
            {txns.map((t) => (
              <tr key={t.id}>
                <Td>
                  <Link href={`/transactions/${t.id}`} className="font-mono text-[12px] text-brand-accent hover:underline">
                    {t.id}
                  </Link>
                </Td>
                <Td>{USE_CASE_LABEL[t.useCase]}</Td>
                <Td className="whitespace-nowrap tabular-nums">{fmtMoney(t.amount, t.currency)}</Td>
                <Td>
                  <StatusBadge status={t.status} />
                </Td>
                <Td>{t.customerStatus}</Td>
                <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(t.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </div>
  );
}

function Control({ icon, title, tool, status, children }: { icon: ReactNode; title: string; tool: string; status: string; children: ReactNode }) {
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {icon} {title}
        </span>
      }
      actions={
        <>
          <Badge tone={kycTone(status)}>
            <BadgeCheck size={11} /> {status.replace('_', ' ')}
          </Badge>
          <ToolButton k={tool} size="xs" />
        </>
      }
    >
      <dl>{children}</dl>
    </Card>
  );
}
