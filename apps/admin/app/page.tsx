'use client';

import { ArrowRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { allTransactions, BANK_ACCOUNT_BY_CODE, dashboard, fmtMoney, USE_CASE_LABEL, WORK_DEFS, WORK_TYPE_LABEL, type UseCase } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, Card, cx, ExceptionStatusBadge, inputCls, SeverityBadge, ToolButton } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { PageHeader, Stat, UcChips } from '@/components/ui';

const UCS: UseCase[] = ['UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6'];
const PROBLEM = ['failed', 'declined', 'unknown', 'needs_investigation', 'in_suspense'];
const IN_PROGRESS = ['initiated', 'pending', 'authorized', 'on_hold', 'refund_processing', 'settled'];

export default function DashboardPage() {
  const { state } = useDemo();
  const admin = useAdmin();
  const router = useRouter();
  const [uc, setUc] = useState('all');
  const [id, setId] = useState('');
  const d = dashboard(state);
  const txns = allTransactions(state).filter((t) => t.kind !== 'visa_fee');
  const exc = Object.values(state.exceptions).filter((e) => e.status !== 'resolved');
  const props = Object.values(state.proposals).filter((p) => p.status === 'pending_checker' || p.status === 'resubmitted');
  const ucOf = (excId?: string) => (excId ? state.exceptions[excId]?.useCase : undefined);
  const inUc = (u?: string) => uc === 'all' || u === uc;
  const fTx = txns.filter((t) => inUc(t.useCase));
  const fExc = exc.filter((e) => inUc(e.useCase)).sort((a, b) => ['critical', 'high', 'medium', 'low'].indexOf(a.severity) - ['critical', 'high', 'medium', 'low'].indexOf(b.severity));
  const fProps = props.filter((p) => uc === 'all' || ucOf(p.exceptionId) === uc);
  const shortfall = d.safeguardingDifference < 0;
  const row = (u: UseCase) => {
    const list = txns.filter((t) => t.useCase === u);
    return {
      u,
      count: list.length,
      volume: list.reduce((s, t) => s + t.amount, 0),
      done: list.filter((t) => ['completed', 'settled'].includes(t.status) && t.customerStatus !== 'Pending').length,
      progress: list.filter((t) => IN_PROGRESS.includes(t.status)).length,
      problem: list.filter((t) => PROBLEM.includes(t.status)).length,
      exceptions: exc.filter((e) => e.useCase === u).length,
      approvals: props.filter((p) => ucOf(p.exceptionId) === u).length,
    };
  };
  const rows = UCS.map(row);
  const counts = Object.fromEntries([['all', txns.length], ...UCS.map((u) => [u, txns.filter((t) => t.useCase === u).length])]);
  const mine = WORK_DEFS.filter((w) => w.cap && admin.can(w.cap) && (w.type === 'manual_approval' || w.type === 'manual_task'))
    .map((w) => ({ w, n: w.live(state).length }))
    .filter((x) => x.n > 0);

  return (
    <div>
      <PageHeader title="Dashboard" info="dashboard" />
      <div className="mb-4">
        <UcChips value={uc} onChange={setUc} include={['all', ...UCS]} counts={counts} />
      </div>

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-3">
        {admin.sees('investigate') && (
          <Card title="Open a record by exact ID">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (id.trim()) router.push(`/investigate?id=${encodeURIComponent(id.trim())}`);
              }}
            >
              <input className={cx(inputCls, 'h-10')} placeholder="TXN-…, WAL-…, CUS-…, CRD-…" value={id} onChange={(e) => setId(e.target.value)} aria-label="Record ID" data-testid="dash-lookup" />
              <Button type="submit">
                <Search size={14} /> Open
              </Button>
            </form>
          </Card>
        )}
        <Card className={admin.sees('investigate') ? 'lg:col-span-2' : 'lg:col-span-3'} title={`Waiting for you — ${admin.role?.name ?? 'no active role'}`} actions={admin.sees('work') ? <Link href="/work?mine=1" className="text-xs font-medium text-brand-accent">Work queue</Link> : undefined}>
          {mine.length ? (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {mine.map(({ w, n }) => (
                <li key={w.id}>
                  <Link href={admin.sees('work') ? `/work?item=${w.id}` : '/exceptions'} className="flex items-center gap-2 rounded-lg border border-surface-line px-3 py-2 text-sm hover:border-brand-accent/50">
                    <Badge tone={w.type === 'manual_approval' ? 'indigo' : 'amber'}>{WORK_TYPE_LABEL[w.type]}</Badge>
                    <span className="min-w-0 flex-1 truncate">{w.title}</span>
                    <span className="rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-900">{n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">Nothing is waiting for your role right now.</p>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-6">
        <Stat label={uc === 'all' ? 'Transactions' : `${uc} transactions`} value={fTx.length} hint={fmtMoney(fTx.reduce((s, t) => s + t.amount, 0))} />
        <Stat label="In progress / awaiting settlement" value={fTx.filter((t) => IN_PROGRESS.includes(t.status)).length} tone="default" href={admin.sees('finance') ? '/finance?tab=settlements' : undefined} />
        <Stat label="Failed or unknown status" value={fTx.filter((t) => PROBLEM.includes(t.status)).length} tone={fTx.some((t) => PROBLEM.includes(t.status)) ? 'warn' : 'good'} />
        <Stat label="Open exceptions" value={fExc.length} href={admin.sees('exceptions') ? `/exceptions${uc !== 'all' ? `?uc=${uc}` : ''}` : undefined} tone={fExc.length ? 'warn' : 'good'} tool="adm.exceptions" />
        <Stat label="Awaiting checker approval" value={fProps.length} href={admin.sees('exceptions') ? '/exceptions?view=approvals' : undefined} tone={fProps.length ? 'warn' : 'good'} tool="adm.mc.approve" />
        <div className="col-span-2 xl:col-span-1">
        <Stat
          label={
            <span className="flex flex-wrap items-center gap-1">
              Safeguarding {shortfall ? 'shortfall' : 'surplus'} <AwaitingTag compact />
            </span>
          }
          value={fmtMoney(d.safeguardingDifference)}
          href={admin.sees('finance') ? '/finance?tab=safeguarding' : undefined}
          tone={shortfall ? 'bad' : 'good'}
          hint={`Liabilities ${fmtMoney(d.liabilities)}`}
          tool="adm.recon.safeguarding"
        />
        </div>
      </div>

      <Card className="mt-4" title="Use cases at a glance" actions={<ToolButton k="adm.recon.transactions" size="xs" />}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="text-[11px] uppercase tracking-wide text-ink-faint">
              <tr>
                {['Use case', 'Transactions', 'Volume', 'Completed', 'In progress', 'Failed / unknown', 'Open exceptions', 'Awaiting approval', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap py-2 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-line">
              {rows.map((r) => (
                <tr key={r.u} className={cx('cursor-pointer hover:bg-surface-muted/60', uc === r.u && 'bg-brand-soft/60')} onClick={() => setUc(uc === r.u ? 'all' : r.u)} data-uc-row={r.u}>
                  <td className="py-2 pr-3 font-medium">{USE_CASE_LABEL[r.u]}</td>
                  <td className="py-2 pr-3 tabular-nums">{r.count}</td>
                  <td className="whitespace-nowrap py-2 pr-3 tabular-nums">{fmtMoney(r.volume)}</td>
                  <td className="py-2 pr-3 tabular-nums">{r.done}</td>
                  <td className="py-2 pr-3 tabular-nums">{r.progress}</td>
                  <td className={cx('py-2 pr-3 tabular-nums', r.problem && 'font-semibold text-amber-700')}>{r.problem}</td>
                  <td className={cx('py-2 pr-3 tabular-nums', r.exceptions && 'font-semibold text-rose-700')}>{r.exceptions}</td>
                  <td className="py-2 pr-3 tabular-nums">{r.approvals}</td>
                  <td className="py-2 text-right">
                    {admin.sees('exceptions') && r.exceptions > 0 && (
                      <Link href={`/exceptions?uc=${r.u}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-brand-accent hover:underline">
                        Exceptions <ArrowRight size={12} />
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title={`Open exceptions${uc !== 'all' ? ` · ${uc}` : ''}`} actions={admin.sees('exceptions') ? <Link href={`/exceptions${uc !== 'all' ? `?uc=${uc}` : ''}`} className="text-xs font-medium text-brand-accent">Exception queue</Link> : undefined}>
          <ul className="space-y-1">
            {fExc.slice(0, 8).map((e) => (
              <li key={e.id}>
                <Link href={admin.sees('exceptions') ? `/exceptions/${e.id}` : '#'} className="flex items-center gap-2 rounded-lg px-1 py-1.5 text-xs hover:bg-surface-muted">
                  <SeverityBadge s={e.severity} />
                  <Badge tone="slate">{e.useCase}</Badge>
                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                  <span className="tabular-nums">{fmtMoney(e.amount, e.currency)}</span>
                  <ExceptionStatusBadge s={e.status} />
                </Link>
              </li>
            ))}
            {!fExc.length && <li className="text-xs text-ink-muted">No open exceptions.</li>}
          </ul>
        </Card>
        <Card title="Settlements and jobs due" actions={<ToolButton k="adm.settlements" size="xs" />}>
          <ul className="space-y-1.5 text-sm">
            <PendingLine show={inUc('UC1')} href="/work?item=uc1.settle" label="UC1 · acquirer settlements due (T+1)" n={d.pendingAcquirer.length} tool="uc1.settle" />
            <PendingLine show={inUc('UC3')} href="/work?item=uc3.refill" label="UC3 · Pre-fund refills due (T+1)" n={d.pendingRefills.length} tool="uc3.refill" />
            <PendingLine show={inUc('UC5')} href="/work?item=uc5.t2" label="UC5 · purchases before T+2 / routing" n={d.pendingVisa.length} tool="uc5.file" />
            <PendingLine show={inUc('UC5')} href="/work?item=uc5.refunds" label="UC5 · refunds in progress" n={d.pendingRefunds.length} tool="uc5r.file" />
            <PendingLine show={uc === 'all'} href="/finance?tab=recon" label="Unreconciled items (transactions + accounts)" n={d.unreconciled} tool="adm.recon.mirror" />
          </ul>
        </Card>
      </div>

      {admin.sees('finance') && uc === 'all' && (
        <>
          <h2 className="mb-2 mt-6 flex items-center gap-2 text-sm font-semibold text-ink">
            Bank and settlement accounts <ToolButton k="adm.bank_accounts" size="xs" />
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {d.balances.map((b) => {
              const def = BANK_ACCOUNT_BY_CODE[b.code];
              const variance = b.bank - b.mirror;
              return (
                <Stat
                  key={b.code}
                  label={
                    <span>
                      {def.name} <span className="text-ink-faint">· {def.heldAt}</span>
                    </span>
                  }
                  value={fmtMoney(b.bank)}
                  href={`/accounts/${b.code}`}
                  tone={variance !== 0 ? 'bad' : 'default'}
                  hint={variance !== 0 ? `Mirror ${fmtMoney(b.mirror)} · variance ${fmtMoney(variance)}` : `Mirror ${fmtMoney(b.mirror)} · matched`}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function PendingLine({ href, label, n, tool, show }: { href: string; label: string; n: number; tool: string; show: boolean }) {
  if (!show) return null;
  return (
    <li className="flex items-center gap-2">
      <Link href={href} className="flex flex-1 items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-muted">
        <span className="flex-1">{label}</span>
        <span className={`min-w-[28px] rounded-full px-2 py-0.5 text-center text-xs font-semibold ${n ? 'bg-amber-100 text-amber-900' : 'bg-surface-muted text-ink-muted'}`}>{n}</span>
      </Link>
      <ToolButton k={tool} size="xs" />
    </li>
  );
}
