'use client';

import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { fmtDateTime, fmtMoney, ROLE_LABEL, transactionMatching, USE_CASE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import {
  AwaitingTag,
  Badge,
  Button,
  Card,
  ExceptionStatusBadge,
  HoldTable,
  JournalTable,
  KV,
  MovementTable,
  PendingTable,
  SeverityBadge,
  StatusBadge,
  Timeline,
  ToolButton,
  TxnActions,
} from '@wallet/core/ui';
import { Pii, RecordGate, usePiiReveal } from '@/components/records';
import { MOBILE_URL, useAdmin } from '@/components/session';
import { PageHeader, TxLink } from '@/components/ui';

export default function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const txId = decodeURIComponent(id);
  const { state } = useDemo();
  const t = state.transactions[txId];
  if (!t) return <p className="text-sm text-ink-muted">No transaction with ID {txId} in this browser’s demo data. Use “Open in Admin Panel” from the mobile app to sync.</p>;
  return (
    <RecordGate id={t.id} kind="Transaction" related={[t.customerId, t.walletId]}>
      <TransactionRecord txId={t.id} />
    </RecordGate>
  );
}

function TransactionRecord({ txId }: { txId: string }) {
  const { state, rawState, syncUrl } = useDemo();
  const admin = useAdmin();
  const t = state.transactions[txId];
  const raw = rawState.transactions[txId];
  const pii = usePiiReveal('Transaction', txId);
  const c = t.customerId ? state.customers[t.customerId] : undefined;
  const rc = t.customerId ? rawState.customers[t.customerId] : undefined;
  const journals = state.journals.filter((j) => j.txnId === t.id);
  const holds = state.holds.filter((h) => h.txnId === t.id);
  const pending = state.pending.filter((p) => p.txnId === t.id);
  const movements = Object.values(state.movements).filter((m) => m.txnId === t.id);
  const external = state.external.filter((e) => e.txnId === t.id);
  const match = transactionMatching(state).find((r) => r.txn.id === t.id);
  const exceptions = t.exceptionIds.map((x) => state.exceptions[x]).filter(Boolean);
  const auditRows = state.audit.filter((a) => a.surface === 'admin' && (a.entityId === t.id || exceptions.some((e) => e.id === a.entityId))).reverse();
  return (
    <div>
      <PageHeader
        title={
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="truncate">
              <Pii masked={t.title} raw={raw.title} revealed={pii.revealed} />
            </span>{' '}
            <StatusBadge status={t.status} />
          </span>
        }
        parent={{ label: 'Investigate', href: '/investigate' }}
        subtitle={
          <span className="font-mono">
            {t.id} · {USE_CASE_LABEL[t.useCase]}
          </span>
        }
        info={t.useCase === 'UC5' ? 'cards' : 'investigate'}
        actions={
          <>
            {pii.button}
            <Link href="/investigate">
              <Button size="sm" variant="secondary">
                Investigate
              </Button>
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Summary">
          <dl>
            <KV k="Amount">
              <span className="font-semibold">{fmtMoney(t.amount, t.currency)}</span>
            </KV>
            {t.fee > 0 && (
              <KV k={String(t.meta.feeName ?? 'Fee')}>
                {fmtMoney(t.fee)} <AwaitingTag compact />
              </KV>
            )}
            <KV k="Customer">
              {c && rc ? (
                <span>
                  <Pii masked={c.name} raw={rc.name} revealed={pii.revealed} /> <TxLink id={c.id} />
                </span>
              ) : (
                '— (unattributed)'
              )}
            </KV>
            <KV k="Wallet">
              <span className="font-mono">{t.walletId ?? '—'}</span>
              {t.counterpartyWalletId && <span className="font-mono"> → {t.counterpartyWalletId}</span>}
            </KV>
            <KV k="Status (internal)">
              <StatusBadge status={t.status} />
            </KV>
            <KV k="Customer sees">{t.customerStatus}</KV>
            <KV k="Settlement">{t.settlement.label}</KV>
            <KV k="Reconciliation">
              <Badge tone={t.reconStatus === 'matched' ? 'green' : t.reconStatus === 'exception' ? 'red' : 'amber'}>{t.reconStatus}</Badge> {match && <span className="text-xs text-ink-muted">({match.result})</span>}
            </KV>
            <KV k="Business date (T)">{t.businessDate}</KV>
            <KV k="Created">{fmtDateTime(t.createdAt)}</KV>
            {t.idempotencyKey && (
              <KV k="Idempotency key">
                <span className="font-mono text-xs">{t.idempotencyKey}</span>
              </KV>
            )}
            {t.awaiting && (
              <KV k="Assumptions">
                <AwaitingTag compact />
              </KV>
            )}
          </dl>
          <h4 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-ink-faint">External references</h4>
          <ul className="space-y-1 text-xs">
            {t.externalRefs.map((r) => (
              <li key={r.label + r.value} className="flex justify-between gap-2">
                <span className="text-ink-muted">{r.label}</span>
                <span className="font-mono">{r.value}</span>
              </li>
            ))}
          </ul>
          {Object.keys(t.meta).length > 0 && (
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-ink-muted">Technical attributes</summary>
              <dl className="mt-1">
                {Object.entries(t.meta)
                  .filter(([, v]) => v !== undefined && v !== '')
                  .map(([k, v]) => (
                    <KV key={k} k={k}>
                      <Pii masked={String(v)} raw={String(raw.meta[k])} revealed={pii.revealed} mono />
                    </KV>
                  ))}
              </dl>
            </details>
          )}
        </Card>
        <Card title="Business flow and client timing" actions={<ToolButton k={t.steps[0]?.key ?? 'adm.dashboard'} txnId={t.id} size="xs" />}>
          <Timeline txn={t} />
        </Card>
        <Card title="Simulate next events" actions={<Badge tone="violet">Presenter / operations</Badge>}>
          <TxnActions txn={t} actor={admin.actor} surface="admin" disabled={!admin.canAct} disabledReason={!admin.canAct ? 'Read-only role — switch user to act.' : undefined} />
          {t.notes.length > 0 && (
            <ul className="mt-3 space-y-1 border-t border-surface-line pt-2 text-[11px] text-ink-muted">
              {t.notes.map((n, i) => (
                <li key={i}>• {n}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4" title="Ledger entries (wallet platform ledger)" actions={<ToolButton k="adm.ledger" txnId={t.id} size="xs" />}>
        <JournalTable journals={journals} />
        {(holds.length > 0 || pending.length > 0) && (
          <div className="mt-3 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Holds and pending records (not posted)</h4>
            <HoldTable holds={holds} />
            <PendingTable items={pending} />
          </div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Bank movements" actions={<ToolButton k="adm.bank_accounts" txnId={t.id} size="xs" />}>
          {movements.length ? <MovementTable movements={movements} /> : <p className="text-sm text-ink-muted">No external bank movement — internal ledger transaction only.</p>}
        </Card>
        <Card title="Settlement details and external records" actions={<ToolButton k="adm.settlements" txnId={t.id} size="xs" />}>
          {external.length ? (
            <ul className="space-y-2 text-xs">
              {external.map((e) => (
                <li key={e.id} className="rounded-lg border border-surface-line p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={e.status === 'processed' ? 'green' : e.status === 'ignored_duplicate' ? 'slate' : e.status === 'late' ? 'amber' : 'orange'}>{e.status.replace('_', ' ')}</Badge>
                    <span className="font-medium">{e.type.replace(/_/g, ' ')}</span>
                    <span className="ml-auto tabular-nums">{fmtMoney(e.amount, e.currency)}</span>
                  </div>
                  <div className="mt-1 text-ink-muted">
                    {e.source} · ref <span className="font-mono">{e.reference}</span>
                    {e.fileName ? ` · ${e.fileName}` : ''} · {fmtDateTime(e.receivedAt)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-faint">{Object.entries(e.details).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No external records.</p>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title={`Reconciliation result${match ? `: ${match.result}` : ''}`} actions={<ToolButton k={t.kind === 'visa_purchase' ? 'adm.recon.uc5' : 'adm.recon.transactions'} txnId={t.id} size="xs" />}>
          {match ? (
            <ul className="space-y-1.5 text-xs">
              {match.sources.map((s, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-line px-2.5 py-1.5">
                  <Badge tone={s.status === 'matched' ? 'green' : s.status === 'missing' ? 'red' : s.status === 'variance' ? 'orange' : s.status === 'timing' ? 'amber' : 'slate'}>{s.status.replace('_', ' ')}</Badge>
                  <span className="font-medium">{s.label}</span>
                  <span className="ml-auto tabular-nums">{s.amount === null ? '—' : fmtMoney(s.amount, t.currency)}</span>
                  <span className="font-mono text-ink-faint">{s.ref}</span>
                  {s.note && <span className="w-full text-ink-muted">{s.note}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">Not included in matching (declined/cancelled).</p>
          )}
        </Card>
        <Card title="Exceptions" actions={<ToolButton k="adm.exceptions" txnId={t.id} size="xs" />}>
          {exceptions.length ? (
            <ul className="space-y-2">
              {exceptions.map((e) => (
                <li key={e.id}>
                  <Link href={`/exceptions/${e.id}`} className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-line px-2.5 py-2 text-xs hover:bg-surface-muted">
                    <SeverityBadge s={e.severity} />
                    <span className="flex-1 font-medium">{e.title}</span>
                    <ExceptionStatusBadge s={e.status} />
                    <span className="font-mono text-ink-faint">{e.id}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No exceptions.</p>
          )}
        </Card>
      </div>

      {pii.modal}
      <div className="mt-2 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Status history">
          <ol className="space-y-2 text-xs">
            {t.history.map((h, i) => (
              <li key={i} className="flex flex-wrap items-start gap-2">
                <StatusBadge status={h.status} />
                <span className="flex-1">
                  <span className="font-medium">{h.customerStatus}</span> — {h.note}
                  <span className="block text-ink-faint">
                    {fmtDateTime(h.at)} · {h.actor}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Admin audit history (desktop)" actions={<ToolButton k="adm.audit" size="xs" />}>
          <ul className="max-h-80 space-y-2 overflow-y-auto text-xs">
            {auditRows.map((a) => (
              <li key={a.id}>
                <span className="font-medium">{a.action}</span> · {a.detail}
                <span className="block text-ink-faint">
                  {fmtDateTime(a.at)} · {a.actor} ({ROLE_LABEL[a.actorRole] ?? a.actorRole})
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
