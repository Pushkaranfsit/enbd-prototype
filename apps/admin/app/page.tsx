'use client';

import {
  AlertOctagon,
  AlertTriangle,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import Link from 'next/link';
import { allTransactions, dashboard, fmtMoney, WORK_DEFS, WORK_TYPE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, cx, ExceptionStatusBadge, SeverityBadge, ToolButton } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { PageHeader, Panel, Stat } from '@/components/ui';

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
  const approvals = mine.filter((x) => x.w.type === 'manual_approval');
  const tasks = mine.filter((x) => x.w.type === 'manual_task');
  const hasBothGroups = approvals.length > 0 && tasks.length > 0;
  const acquirerOverdue = d.pendingAcquirer.some((t) => t.settlement.code === 'overdue');
  const statCount = [failedCount > 0, excCount > 0, propsCount > 0, true].filter(Boolean).length;
  const kpiGridCls =
    statCount === 4
      ? 'grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'
      : statCount === 3
        ? 'grid w-full grid-cols-1 gap-4 sm:grid-cols-3'
        : statCount === 2
          ? 'grid w-full grid-cols-1 gap-4 sm:grid-cols-2'
          : 'grid w-full grid-cols-1 gap-4';

  return (
    <div className="w-full space-y-4">
      <PageHeader title="Dashboard" info="dashboard" />

      {/* Waiting for you — Work Queue */}
      <Panel
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span>Waiting for you</span>
            <span className="font-normal text-slate-300" aria-hidden>
              —
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-ink-muted">
              {admin.role?.name ?? 'no active role'}
            </span>
          </span>
        }
        actions={
          admin.sees('work') ? (
            <Link
              href="/work?mine=1"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-brand-accent transition-colors hover:bg-brand-soft/60"
            >
              Work queue <ChevronRight size={14} />
            </Link>
          ) : undefined
        }
      >
        {mine.length ? (
          <div className={cx('grid grid-cols-1 gap-6', hasBothGroups && 'lg:grid-cols-2')}>
            {approvals.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-indigo-50 text-indigo-700">
                      <ClipboardCheck size={14} />
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      {WORK_TYPE_LABEL.manual_approval}
                    </span>
                  </div>
                  <span className="text-xs font-medium tabular-nums text-ink-faint">
                    {approvals.reduce((sum, item) => sum + item.n, 0)} waiting
                  </span>
                </div>
                <ul className={hasBothGroups ? 'divide-y divide-slate-100' : 'grid grid-cols-1 gap-x-6 sm:grid-cols-2'}>
                  {approvals.map(({ w, n }) => (
                    <li key={w.id} className={hasBothGroups ? undefined : 'border-b border-slate-100'}>
                      <Link
                        href={admin.sees('work') ? `/work?item=${w.id}` : '/exceptions'}
                        className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-[13px] transition-colors hover:bg-slate-50"
                      >
                        <span className="inline-flex w-10 shrink-0 justify-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {w.useCase}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-ink transition-colors group-hover:text-brand-accent">
                          {w.title}
                        </span>
                        <span className="inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md bg-indigo-50 px-2 text-xs font-semibold tabular-nums text-indigo-700 ring-1 ring-inset ring-indigo-200/70">
                          {n}
                        </span>
                        <ChevronRight size={14} className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tasks.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-amber-50 text-amber-700">
                      <UserCog size={14} />
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      {WORK_TYPE_LABEL.manual_task}
                    </span>
                  </div>
                  <span className="text-xs font-medium tabular-nums text-ink-faint">
                    {tasks.reduce((sum, item) => sum + item.n, 0)} waiting
                  </span>
                </div>
                <ul className={hasBothGroups ? 'divide-y divide-slate-100' : 'grid grid-cols-1 gap-x-6 sm:grid-cols-2'}>
                  {tasks.map(({ w, n }) => (
                    <li key={w.id} className={hasBothGroups ? undefined : 'border-b border-slate-100'}>
                      <Link
                        href={admin.sees('work') ? `/work?item=${w.id}` : '/exceptions'}
                        className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-[13px] transition-colors hover:bg-slate-50"
                      >
                        <span className="inline-flex w-10 shrink-0 justify-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {w.useCase}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-ink transition-colors group-hover:text-brand-accent">
                          {w.title}
                        </span>
                        <span className="inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md bg-amber-50 px-2 text-xs font-semibold tabular-nums text-amber-800 ring-1 ring-inset ring-amber-200/70">
                          {n}
                        </span>
                        <ChevronRight size={14} className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <p className="py-2 text-sm text-ink-muted">Nothing is waiting for your role right now.</p>
        )}
      </Panel>

      {/* Alerting stats — equal-width full-row KPI cards */}
      <div className={kpiGridCls}>
        {failedCount > 0 && (
          <Stat
            label="Failed or unknown status"
            value={failedCount}
            tone="warn"
            icon={<AlertTriangle size={13} />}
          />
        )}
        {excCount > 0 && (
          <Stat
            label="Open exceptions"
            value={excCount}
            href={admin.sees('exceptions') ? '/exceptions' : undefined}
            tone="warn"
            icon={<AlertOctagon size={13} />}
            tool="adm.exceptions"
          />
        )}
        {propsCount > 0 && (
          <Stat
            label="Awaiting checker approval"
            value={propsCount}
            href={admin.sees('exceptions') ? '/exceptions?view=approvals' : undefined}
            tone="warn"
            icon={<CheckSquare size={13} />}
            tool="adm.mc.approve"
          />
        )}
        <Stat
          label={`Safeguarding ${shortfall ? 'shortfall' : 'surplus'}`}
          value={fmtMoney(d.safeguardingDifference)}
          href={admin.sees('finance') ? '/finance?tab=safeguarding' : undefined}
          tone={shortfall ? 'bad' : 'good'}
          icon={shortfall ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
          hint={`Liabilities ${fmtMoney(d.liabilities)}`}
          badge={<AwaitingTag compact />}
          tool="adm.recon.safeguarding"
        />
      </div>

      {/* Open exceptions + Settlements side by side (50% / 50%) */}
      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <span>Open exceptions</span>
              {excCount > 0 && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-ink">
                  {excCount}
                </span>
              )}
            </span>
          }
          actions={
            admin.sees('exceptions') ? (
              <Link
                href="/exceptions"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-brand-accent transition-colors hover:bg-brand-soft/60"
              >
                Exception queue <ChevronRight size={14} />
              </Link>
            ) : undefined
          }
          bodyClassName="p-0"
        >
          {fExc.length > 0 ? (
            <div>
              <div className="hidden border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-ink-faint sm:grid sm:grid-cols-[68px_minmax(0,1fr)_96px_112px] sm:items-center sm:gap-3">
                <span>Severity</span>
                <span>Exception</span>
                <span className="text-right">Amount</span>
                <span className="text-right">Status</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {fExc.slice(0, 8).map((e) => (
                  <li key={e.id}>
                    <Link
                      href={admin.sees('exceptions') ? `/exceptions/${e.id}` : '#'}
                      className={cx(
                        'group flex flex-col gap-2 border-l-[3px] px-4 py-2.5 transition-colors sm:grid sm:grid-cols-[68px_minmax(0,1fr)_96px_112px] sm:items-center sm:gap-3',
                        e.severity === 'critical'
                          ? 'border-l-rose-500 bg-rose-50/35 hover:bg-rose-50/60'
                          : 'border-l-transparent hover:bg-slate-50/90',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 sm:block">
                        <SeverityBadge s={e.severity} />
                        <span className="text-xs font-semibold tabular-nums text-ink sm:hidden">{fmtMoney(e.amount, e.currency)}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-ink transition-colors group-hover:text-brand-accent">
                          {e.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                          <span className="font-mono font-medium text-slate-500">{e.id}</span>
                          <span aria-hidden className="text-slate-300">
                            ·
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-px font-medium text-slate-600">{e.useCase}</span>
                        </div>
                      </div>
                      <div className="hidden text-right text-[13px] font-semibold tabular-nums text-ink sm:block">
                        {fmtMoney(e.amount, e.currency)}
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:justify-end">
                        <span className="text-[11px] text-ink-faint sm:hidden">Status</span>
                        <ExceptionStatusBadge s={e.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">No open exceptions.</p>
          )}
        </Panel>

        <Panel
          title="Settlements and jobs due"
          actions={<ToolButton k="adm.settlements" size="xs" />}
          bodyClassName="p-0"
        >
          <div className="hidden items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-ink-faint sm:flex">
            <span>Job / Settlement item</span>
            <span>Status &amp; count</span>
          </div>
          <ul className="divide-y divide-slate-100 text-sm">
            <PendingLine show href="/work?item=uc1.settle" label="UC1 · acquirer settlements due (T+1)" n={d.pendingAcquirer.length} overdue={acquirerOverdue} tool="uc1.settle" />
            <PendingLine show href="/work?item=uc3.refill" label="UC3 · Pre-fund refills due (T+1)" n={d.pendingRefills.length} tool="uc3.refill" />
            <PendingLine show href="/work?item=uc5.t2" label="UC5 · purchases before T+2 / routing" n={d.pendingVisa.length} tool="uc5.file" />
            <PendingLine show href="/work?item=uc5.refunds" label="UC5 · refunds in progress" n={d.pendingRefunds.length} tool="uc5r.file" />
            <PendingLine show href="/finance?tab=recon" label="Unreconciled items (transactions + accounts)" n={d.unreconciled} tool="adm.recon.mirror" />
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function PendingLine({
  href,
  label,
  n,
  tool,
  show,
  overdue = false,
}: {
  href: string;
  label: string;
  n: number;
  tool: string;
  show: boolean;
  overdue?: boolean;
}) {
  if (!show) return null;
  const dotCls = overdue ? 'bg-rose-500' : n > 0 ? 'bg-amber-500' : 'bg-emerald-500/70';
  return (
    <li className="flex items-center gap-2 px-4 py-2.5 transition-colors hover:bg-slate-50/90">
      <Link href={href} className="group flex min-w-0 flex-1 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className={cx('h-2 w-2 shrink-0 rounded-full', dotCls)} />
          <span className="min-w-0 truncate text-[13px] font-medium text-ink transition-colors group-hover:text-brand-accent">
            {label}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {overdue ? (
            <span className="hidden rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200 sm:inline-flex">
              Overdue
            </span>
          ) : n > 0 ? (
            <span className="hidden rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200 sm:inline-flex">
              Pending
            </span>
          ) : (
            <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 sm:inline-flex">
              Clear
            </span>
          )}
          <span
            className={cx(
              'inline-flex h-6 min-w-[32px] items-center justify-center rounded-md px-2 text-xs font-semibold tabular-nums',
              overdue ? 'bg-rose-100/90 text-rose-800' : n > 0 ? 'bg-amber-100/90 text-amber-900' : 'bg-slate-100 text-ink-muted',
            )}
          >
            {n}
          </span>
          <ChevronRight size={14} className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </span>
      </Link>
      <ToolButton k={tool} size="xs" />
    </li>
  );
}
