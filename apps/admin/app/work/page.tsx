'use client';

import { Bot, CalendarClock, ChevronDown, ChevronRight, ClipboardCheck, Play, UserCog } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type ReactNode } from 'react';
import { CAP_META, fmtDateTime, fmtMoney, jobCommands, ROLE_LABEL, USE_CASE_LABEL, WORK_DEFS, WORK_TYPE_HELP, WORK_TYPE_LABEL, type WorkDef, type WorkType } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, cx, Tabs, ToolButton, useToast } from '@wallet/core/ui';
import { ProposalCard } from '@/components/ProposalCard';
import { useAdmin } from '@/components/session';
import { PageHeader, UcChips } from '@/components/ui';

const TYPE_ICON: Record<WorkType, ReactNode> = {
  manual_approval: <ClipboardCheck size={16} />,
  manual_task: <UserCog size={16} />,
  automated_approval: <Bot size={16} />,
  scheduled_job: <CalendarClock size={16} />,
};
const TYPE_TONE: Record<WorkType, 'indigo' | 'amber' | 'teal' | 'violet'> = {
  manual_approval: 'indigo',
  manual_task: 'amber',
  automated_approval: 'teal',
  scheduled_job: 'violet',
};
const ORDER = ['ONB', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6', 'OPS'];

function WorkInner() {
  const sp = useSearchParams();
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const focus = sp.get('item') ?? (sp.get('approve') ? WORK_DEFS.find((d) => d.live(state).some((x) => x.id === sp.get('approve')))?.id : undefined);
  const [type, setType] = useState<'all' | WorkType>('all');
  const [uc, setUc] = useState('all');
  const [mine, setMine] = useState(sp.get('mine') === '1');
  const [open, setOpen] = useState<string[]>(focus ? [focus] : []);
  const live = Object.fromEntries(WORK_DEFS.map((d) => [d.id, d.live(state)]));
  const canAct = (d: WorkDef) => Boolean(d.cap && admin.can(d.cap));
  const defs = WORK_DEFS.filter((d) => (type === 'all' || d.type === type) && (uc === 'all' || d.useCase === uc) && (!mine || canAct(d)));
  const total = (t: WorkType) => WORK_DEFS.filter((d) => d.type === t).reduce((n, d) => n + live[d.id].length, 0);
  const runJob = (d: WorkDef) => {
    if (!d.job) return;
    const cmds = jobCommands(state, d.job);
    let ok = 0;
    let fail = 0;
    for (const c of cmds) {
      const r = dispatch(c, admin.actor);
      if (r.ok) ok += 1;
      else fail += 1;
    }
    toast(cmds.length ? `${d.title}: ${ok} processed${fail ? `, ${fail} not possible` : ''}` : 'Nothing due for this job.', cmds.length && !fail ? 'success' : 'info');
  };
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  return (
    <div>
      <PageHeader
        title="Work Queue"
        info="work"
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(['manual_approval', 'manual_task', 'automated_approval', 'scheduled_job'] as WorkType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(type === t ? 'all' : t)}
            className={cx('rounded-xl border bg-white p-4 text-left shadow-card transition hover:border-brand-accent/50', type === t ? 'border-brand ring-2 ring-brand/20' : 'border-surface-line')}
            data-work-type={t}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
              <span className="text-brand">{TYPE_ICON[t]}</span> {WORK_TYPE_LABEL[t]}s
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{t === 'automated_approval' ? WORK_DEFS.filter((d) => d.type === t).length : total(t)}</div>
            <div className="mt-0.5 text-[11px] text-ink-faint">{t === 'automated_approval' ? 'rules / vendor decisions' : t === 'scheduled_job' ? 'items due' : 'items waiting'}</div>
          </button>
        ))}
      </div>

      <div className="my-4 flex flex-wrap items-center gap-3">
        <UcChips value={uc} onChange={setUc} />
        <label className="ml-auto flex items-center gap-2 text-xs">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} data-testid="work-mine" /> Only what {admin.role?.name ?? 'my role'} can act on
        </label>
      </div>
      <Tabs
        className="mb-3"
        value={type}
        onChange={setType}
        tabs={[
          { id: 'all', label: 'All' },
          { id: 'manual_approval', label: 'Manual approvals' },
          { id: 'manual_task', label: 'Manual tasks' },
          { id: 'automated_approval', label: 'Automated approvals' },
          { id: 'scheduled_job', label: 'Scheduled jobs' },
        ]}
      />

      <div className="space-y-5">
        {ORDER.filter((u) => defs.some((d) => d.useCase === u)).map((u) => (
          <section key={u}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">{u === 'OPS' ? 'Operations, finance and governance' : USE_CASE_LABEL[u as keyof typeof USE_CASE_LABEL]}</h2>
            <div className="space-y-2">
              {defs
                .filter((d) => d.useCase === u)
                .map((d) => {
                  const items = live[d.id];
                  const isOpen = open.includes(d.id);
                  const proposals = items.map((i) => state.proposals[i.id]).filter(Boolean);
                  return (
                    <div key={d.id} id={d.id} className={cx('rounded-xl border bg-white shadow-card', canAct(d) && items.length ? 'border-amber-300' : 'border-surface-line', focus === d.id && 'ring-2 ring-brand/30')} data-work={d.id}>
                      <div className="flex flex-wrap items-center gap-2 p-3">
                        <button type="button" onClick={() => toggle(d.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={isOpen}>
                          {isOpen ? <ChevronDown size={15} className="shrink-0 text-ink-faint" /> : <ChevronRight size={15} className="shrink-0 text-ink-faint" />}
                          <Badge tone={TYPE_TONE[d.type]}>{WORK_TYPE_LABEL[d.type]}</Badge>
                          <span className="min-w-0 truncate text-sm font-medium">{d.title}</span>
                        </button>
                        {d.timing && (
                          <Badge tone="slate" className="font-mono">
                            {d.timing}
                          </Badge>
                        )}
                        {d.awaiting && <AwaitingTag compact />}
                        <span className={cx('min-w-[32px] rounded-full px-2 py-0.5 text-center text-xs font-semibold', items.length ? 'bg-amber-100 text-amber-900' : 'bg-surface-muted text-ink-muted')}>{items.length}</span>
                        {d.job && (
                          <Button size="sm" variant="secondary" disabled={!canAct(d) || (!items.length && d.job !== 'recon_daily')} onClick={() => runJob(d)} data-testid={`run-job-${d.id}`} title={canAct(d) ? 'Run now (simulated)' : `Needs “${CAP_META[d.cap!].label}”`}>
                            <Play size={12} /> Run now
                          </Button>
                        )}
                        <ToolButton k={d.toolKey} size="xs" />
                      </div>
                      {isOpen && (
                        <div className="border-t border-surface-line p-3 text-xs">
                          <p className="text-ink">{d.description}</p>
                          <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-ink-muted md:grid-cols-3">
                            <div>
                              <dt className="font-medium text-ink-faint">Owner</dt>
                              <dd>{d.owner}</dd>
                            </div>
                            <div>
                              <dt className="font-medium text-ink-faint">Trigger</dt>
                              <dd>{d.trigger}</dd>
                            </div>
                            <div>
                              <dt className="font-medium text-ink-faint">Who can act</dt>
                              <dd>{d.roles.length ? d.roles.map((r) => ROLE_LABEL[r]).join(', ') : 'Automated — no manual step'}</dd>
                            </div>
                          </dl>
                          {d.cap && !canAct(d) && <p className="mt-2 rounded-md bg-slate-100 px-2 py-1">Your role cannot act here (needs “{CAP_META[d.cap].label}”).</p>}
                          {proposals.length > 0 ? (
                            <div className="mt-3 space-y-3">
                              {proposals.map((p) => (
                                <ProposalCard key={p.id} p={p} showException />
                              ))}
                            </div>
                          ) : items.length ? (
                            <ul className="mt-3 divide-y divide-surface-line rounded-lg border border-surface-line">
                              {items.map((i) => (
                                <li key={i.id} className="flex flex-wrap items-center gap-2 px-2.5 py-2">
                                  <Link href={i.href} className="min-w-0 flex-1 truncate text-brand-accent hover:underline">
                                    {i.label}
                                  </Link>
                                  {i.amount !== undefined && <span className="tabular-nums">{fmtMoney(i.amount)}</span>}
                                  {i.since && <span className="text-ink-faint">{fmtDateTime(i.since)}</span>}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-3 text-ink-faint">{d.type === 'automated_approval' ? 'Decided automatically — exceptions appear in the Exception Queue.' : 'Nothing waiting.'}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        ))}
        {!defs.length && <p className="text-sm text-ink-muted">Nothing matches these filters.</p>}
      </div>
    </div>
  );
}

export default function WorkPage() {
  return (
    <Suspense fallback={null}>
      <WorkInner />
    </Suspense>
  );
}
