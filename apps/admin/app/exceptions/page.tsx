'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { EXCEPTION_DEFS, fmtDateTime, fmtMoney, isChangeKind, USE_CASE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, ExceptionStatusBadge, SeverityBadge, Tabs, ToolButton } from '@wallet/core/ui';
import { ProposalCard } from '@/components/ProposalCard';
import { useAdmin } from '@/components/session';
import { FilterInput, FilterSelect, PageHeader, Table, Td, TxLink, UcChips } from '@/components/ui';

const SEV = ['critical', 'high', 'medium', 'low'];
type View = 'queue' | 'approvals' | 'decided';

function ExceptionsInner() {
  const sp = useSearchParams();
  const { state } = useDemo();
  const admin = useAdmin();
  const [view, setView] = useState<View>((sp.get('view') as View) || 'queue');
  const [status, setStatus] = useState('active');
  const [sev, setSev] = useState('all');
  const [type, setType] = useState('all');
  const [uc, setUc] = useState(sp.get('uc') || 'all');
  const [q, setQ] = useState(sp.get('q') || '');
  const query = q.trim().toUpperCase();
  const all = Object.values(state.exceptions);
  const base = all
    .filter((e) => (status === 'active' ? e.status !== 'resolved' : status === 'all' ? true : e.status === status))
    .filter((e) => (sev === 'all' ? true : e.severity === sev))
    .filter((e) => (type === 'all' ? true : e.type === type))
    .filter((e) => (!query ? true : [e.id, e.txnId ?? '', e.reference].some((x) => x.toUpperCase().includes(query))));
  const list = base.filter((e) => (uc === 'all' ? true : e.useCase === uc)).sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || b.createdAt.localeCompare(a.createdAt));
  const counts = Object.fromEntries(['all', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6', 'ONB', 'OPS'].map((u) => [u, base.filter((e) => u === 'all' || e.useCase === u).length]));

  const proposals = Object.values(state.proposals)
    .filter((p) => !isChangeKind(p.kind))
    .filter((p) => uc === 'all' || (p.exceptionId && state.exceptions[p.exceptionId]?.useCase === uc))
    .filter((p) => (!query ? true : [p.id, p.exceptionId ?? '', ...(p.refs ?? [])].some((x) => x.toUpperCase().includes(query))))
    .sort((a, b) => (b.submittedAt ?? b.createdAt).localeCompare(a.submittedAt ?? a.createdAt));
  const pending = proposals.filter((p) => p.status === 'pending_checker' || p.status === 'resubmitted' || p.status === 'draft');
  const decided = proposals.filter((p) => p.status === 'approved' || p.status === 'rejected');
  const reviews = state.safeguardingReviews.filter((r) => r.status === 'pending_checker');

  return (
    <div>
      <PageHeader
        title="Exception Queue"
        info="exceptions"
      />
      <Tabs
        className="mb-4"
        value={view}
        onChange={setView}
        tabs={[
          { id: 'queue', label: `Exceptions (${all.filter((e) => e.status !== 'resolved').length} open)` },
          { id: 'approvals', label: `Awaiting approval (${pending.filter((p) => p.status !== 'draft').length})` },
          { id: 'decided', label: `Decided (${decided.length})` },
        ]}
      />
      <div className="mb-3 space-y-3">
        <UcChips value={uc} onChange={setUc} counts={view === 'queue' ? counts : undefined} />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <FilterInput label="Transaction / exception / proposal ID" value={q} onChange={setQ} placeholder="e.g. TXN-S064" />
          {view === 'queue' && (
            <>
              <FilterSelect
                label="Status"
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'active', label: 'All unresolved' },
                  { value: 'open', label: 'Open' },
                  { value: 'investigating', label: 'Investigating' },
                  { value: 'escalated', label: 'Escalated' },
                  { value: 'pending_approval', label: 'Pending approval' },
                  { value: 'resolved', label: 'Resolved' },
                  { value: 'all', label: 'All' },
                ]}
              />
              <FilterSelect label="Severity" value={sev} onChange={setSev} options={[{ value: 'all', label: 'All' }, ...SEV.map((s) => ({ value: s, label: s }))]} />
              <FilterSelect label="Type" value={type} onChange={setType} options={[{ value: 'all', label: 'All types' }, ...Object.values(EXCEPTION_DEFS).map((d) => ({ value: d.type, label: d.title }))]} />
            </>
          )}
        </div>
      </div>

      {view === 'queue' && (
        <>
          <Table head={['Exception', 'Severity', 'Amount', 'Raised', 'Transaction ID', 'Owner', 'Status', '']} minWidth={1000}>
            {list.map((e) => (
              <tr key={e.id} className="hover:bg-surface-muted/60">
                <Td>
                  <Link href={`/exceptions/${e.id}`} className="font-medium text-brand-accent hover:underline" data-testid={`exc-${e.type}`}>
                    {e.title}
                  </Link>
                  <div className="flex flex-wrap items-center gap-1 text-[11px] text-ink-faint">
                    <span className="font-mono">{e.id}</span> · {USE_CASE_LABEL[e.useCase]} {e.moneyImpact && <Badge tone="slate">money impact</Badge>} {e.awaiting && <AwaitingTag compact />}
                  </div>
                </Td>
                <Td>
                  <SeverityBadge s={e.severity} />
                </Td>
                <Td className="whitespace-nowrap tabular-nums">{fmtMoney(e.amount, e.currency)}</Td>
                <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(e.createdAt)}</Td>
                <Td>
                  <TxLink id={e.txnId} />
                </Td>
                <Td>{e.owner ?? '—'}</Td>
                <Td>
                  <ExceptionStatusBadge s={e.status} />
                </Td>
                <Td>
                  <ToolButton k={e.toolKey} txnId={e.txnId} size="xs" />
                </Td>
              </tr>
            ))}
          </Table>
          {!list.length && <p className="mt-3 text-sm text-ink-muted">No exceptions match the filters.</p>}
        </>
      )}

      {view === 'approvals' && (
        <div className="space-y-3">
          {reviews.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              {reviews.length} safeguarding sign-off(s) awaiting a checker —{' '}
              <Link href="/finance?tab=safeguarding" className="font-medium underline">
                review in Finance & Recon › Safeguarding
              </Link>
            </div>
          )}
          {pending.map((p) => (
            <ProposalCard key={p.id} p={p} showException />
          ))}
          {!pending.length && <p className="text-sm text-ink-muted">Nothing awaiting approval for this filter.</p>}
        </div>
      )}

      {view === 'decided' && (
        <div className="space-y-3">
          {decided.map((p) => (
            <ProposalCard key={p.id} p={p} showException />
          ))}
          {!decided.length && <p className="text-sm text-ink-muted">No decided proposals for this filter.</p>}
        </div>
      )}
    </div>
  );
}

export default function ExceptionsPage() {
  return (
    <Suspense fallback={null}>
      <ExceptionsInner />
    </Suspense>
  );
}
