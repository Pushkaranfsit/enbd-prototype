'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BANK_ACCOUNT_BY_CODE, bankMirrorRecon, endpointLabel, fmtDateTime, fmtMoney } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, KV, Mono, MovementTable, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { PageHeader, Panel, Stat, Table, Td, TxLink } from '@/components/ui';

export default function AccountDetailPage() {
  const { code } = useParams<{ code: string }>();
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const def = BANK_ACCOUNT_BY_CODE[code];
  const row = bankMirrorRecon(state).find((r) => r.code === code);
  if (!def || !row) return <p className="text-sm text-ink-muted">Unknown account.</p>;
  const records = [...row.records].reverse();
  return (
    <div>
      <PageHeader
        title={`${def.code} ${def.name}`}
        parent={{ label: 'Bank & settlement accounts', href: '/finance?tab=accounts' }}
        subtitle={`${def.heldAt} · ${def.role}`}
        info="finance"
        actions={
          <>
            <Button
              size="sm"
              disabled={!admin.can('recon.run')}
              onClick={() => {
                const r = dispatch({ type: 'RECON_RUN', kind: 'bank_mirror' }, admin.actor);
                toast(r.message ?? 'Reconciliation run', r.ok ? 'success' : 'error');
              }}
            >
              Run bank mirror reconciliation
            </Button>
            <Link href="/finance?tab=accounts">
              <Button size="sm" variant="secondary">
                All accounts
              </Button>
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Stat label="Opening balance (illustrative)" value={fmtMoney(row.opening)} />
        <Stat label="Bank-reported (closing)" value={fmtMoney(row.bankBalance)} tool="adm.recon.mirror" />
        <Stat label="Internal mirror (ledger)" value={fmtMoney(row.mirrorBalance)} tool="adm.ledger" />
        <Stat label="Variance" value={fmtMoney(row.variance)} tone={row.variance ? 'bad' : 'good'} tool="ops.mirror_mismatch" />
        <Stat label="Reconciliation status" value={<Badge tone={row.status === 'Reconciled' ? 'green' : row.status === 'Timing differences' ? 'amber' : 'red'}>{row.status}</Badge>} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Account information">
          <dl>
            <KV k="Identity">{def.identity}</KV>
            <KV k="Held at">{def.heldAt}</KV>
            <KV k="Data source">
              {def.dataSource} {!def.dataSourceConfirmed && <AwaitingTag compact />}
            </KV>
            <KV k="Mirror account">
              <Mono>{def.code}</Mono> (proposed code — not client-confirmed)
            </KV>
          </dl>
          {def.notes.length > 0 && (
            <ul className="mt-2 space-y-1 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              {def.notes.map((n) => (
                <li key={n}>• {n}</li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={`Timing differences — requested, not confirmed (${row.pending.length})`} actions={<ToolButton k="ops.bank_unconfirmed" size="xs" />} className="lg:col-span-2">
          {row.pending.length ? <MovementTable movements={row.pending} /> : <p className="text-sm text-ink-muted">None.</p>}
        </Panel>
      </div>
      {(row.unmatchedBank.length > 0 || row.ledgerWithoutBank.length > 0 || row.duplicates.length > 0 || row.foreign.length > 0) && (
        <Panel className="mt-4 h-auto" title="Unmatched, duplicates and other currencies" actions={<ToolButton k="ops.mirror_mismatch" size="xs" />}>
          {row.unmatchedBank.map((r) => (
            <div key={r.id} className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="red">Bank record without ledger entry</Badge>
              <Mono>{r.id}</Mono> {r.description} <span className="tabular-nums">{fmtMoney(r.amount, r.currency, { sign: true })}</span>
            </div>
          ))}
          {row.ledgerWithoutBank.map((j) => (
            <div key={j.id} className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="red">Ledger entry without bank record</Badge>
              <Mono>{j.id}</Mono> {j.description}
            </div>
          ))}
          {row.duplicates.map((d) => (
            <div key={d.id} className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="slate">Duplicate record ignored</Badge>
              <Mono>{d.reference}</Mono> {d.source} <span className="tabular-nums">{fmtMoney(d.amount, d.currency)}</span>
            </div>
          ))}
          {row.foreign.map((f) => (
            <div key={f.currency} className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="amber">{f.currency} balance</Badge> bank {fmtMoney(f.bank, f.currency)} · mirror {fmtMoney(f.mirror, f.currency)}
            </div>
          ))}
        </Panel>
      )}
      <h2 className="mb-2 mt-6 text-sm font-semibold">Recorded bank transactions ({records.length})</h2>
      <Table
        head={['Bank record', 'Business date', { label: 'Amount', align: 'right' }, 'Reference', 'Description', 'Source', 'Movement', 'Counterparty', 'Match']}
        minWidth={1160}
      >
        {records.map((r) => {
          const mv = r.movementId ? state.movements[r.movementId] : undefined;
          const matched = !!mv?.journalId;
          const other = mv ? (mv.from === code ? mv.to : mv.from) : undefined;
          return (
            <tr key={r.id} className="hover:bg-slate-50/80">
              <Td>
                <Mono>{r.id}</Mono>
                <div className="text-[11px] text-ink-faint">{fmtDateTime(r.at)}</div>
              </Td>
              <Td className="whitespace-nowrap">{r.businessDate}</Td>
              <Td className={`whitespace-nowrap text-right font-medium tabular-nums ${r.amount < 0 ? 'text-ink' : 'text-emerald-700'}`}>{fmtMoney(r.amount, r.currency, { sign: true })}</Td>
              <Td>{r.reference.startsWith('TXN-') ? <TxLink id={r.reference} /> : <Mono>{r.reference}</Mono>}</Td>
              <Td className="max-w-[260px]">{r.description}</Td>
              <Td className="max-w-[200px] text-[11px] text-ink-muted">{r.source}</Td>
              <Td>{mv ? <Mono>{mv.id}</Mono> : '—'}</Td>
              <Td className="text-[11px]">{other ? endpointLabel(other) : '—'}</Td>
              <Td className="whitespace-nowrap">{matched ? <Badge tone="green">Matched → {mv?.journalId}</Badge> : <Badge tone="red">Unmatched</Badge>}</Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
