'use client';

import Link from 'next/link';
import { allTransactions, dashboard, fmtMoney, WORK_DEFS, WORK_TYPE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Card, cx, ExceptionStatusBadge, SeverityBadge, ToolButton } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { PageHeader, Stat, UcChips } from '@/components/ui';

const PROBLEM = ['failed', 'declined', 'unknown', 'needs_investigation', 'in_suspense'];

export default function DashboardPage() {
  const { state } = useDemo();
  const admin = useAdmin();
  const d = dashboard(state);
  const txns = allTransactions(state).filter((t) => t.kind !== 'visa_fee');
  const exc = Object.values(state.exceptions).filter((e) => e.status !== 'resolved');
  const props = Object.values(state.proposals).filter((p) => p.status === 'pending_checker' || p.status === 'resubmitted');
  const fExc = exc.sort((a, b) => ['critical', 'high', 'medium', 'low'].indexOf(a.severity) - ['critical', 'high', 'medium', 'low'].indexOf(b.severity));
  const shortfall = d.safeguardingDifference < 0;

  const failedCount = txns.filter((t) => PROBLEM.includes(t.status)).length;
  const excCount = exc.length;
  const propsCount = props.length;

  const mine = WORK_DEFS.filter((w) => w.cap && admin.can(w.cap) && (w.type === 'manual_approval' || w.type === 'manual_task'))
    .map((w) => ({ w, n: w.live(state).length }))
    .filter((x) => x.n > 0);

  return (
    <div>
      <PageHeader title="Dashboard" info="dashboard" />

      {/* Waiting for you — full width */}
      <Card className="lg:col-span-3" title={`Waiting for you — ${admin.role?.name ?? 'no active role'}`} actions={admin.sees('work') ? <Link href="/work?mine=1" className="text-xs font-medium text-brand-accent">Work queue</Link> : undefined}>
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

      {/* Alerting stats — only show items that need attention */}
      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {failedCount > 0 && (
          <Stat label="Failed or unknown status" value={failedCount} tone="warn" />
        )}
        {excCount > 0 && (
          <Stat label="Open exceptions" value={excCount} href={admin.sees('exceptions') ? '/exceptions' : undefined} tone="warn" tool="adm.exceptions" />
        )}
        {propsCount > 0 && (
          <Stat label="Awaiting checker approval" value={propsCount} href={admin.sees('exceptions') ? '/exceptions?view=approvals' : undefined} tone="warn" tool="adm.mc.approve" />
        )}
        <div className={cx(failedCount === 0 && excCount === 0 && propsCount === 0 ? 'col-span-2 xl:col-span-1' : '')}>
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

      {/* Open exceptions + Settlements side by side */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Open exceptions" actions={admin.sees('exceptions') ? <Link href="/exceptions" className="text-xs font-medium text-brand-accent">Exception queue</Link> : undefined}>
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
            <PendingLine show href="/work?item=uc1.settle" label="UC1 · acquirer settlements due (T+1)" n={d.pendingAcquirer.length} tool="uc1.settle" />
            <PendingLine show href="/work?item=uc3.refill" label="UC3 · Pre-fund refills due (T+1)" n={d.pendingRefills.length} tool="uc3.refill" />
            <PendingLine show href="/work?item=uc5.t2" label="UC5 · purchases before T+2 / routing" n={d.pendingVisa.length} tool="uc5.file" />
            <PendingLine show href="/work?item=uc5.refunds" label="UC5 · refunds in progress" n={d.pendingRefunds.length} tool="uc5r.file" />
            <PendingLine show href="/finance?tab=recon" label="Unreconciled items (transactions + accounts)" n={d.unreconciled} tool="adm.recon.mirror" />
          </ul>
        </Card>
      </div>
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
