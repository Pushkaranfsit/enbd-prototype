'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { fmtDateTime, ROLE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx } from '@wallet/core/ui';
import { FilterInput, FilterSelect, PageHeader, Stat } from '@/components/ui';

const FOCUS = [
  { value: 'all', label: 'All admin actions' },
  { value: 'blocked', label: 'Blocked (permission / segregation of duties)' },
  { value: 'pii', label: 'Personal-data reveals' },
  { value: 'lookup', label: 'Record lookups' },
  { value: 'approvals', label: 'Approvals and change requests' },
  { value: 'support', label: 'Developer support requests' },
];

const isBlocked = (a: string) => /segregation|blocked/i.test(a);

function actionTone(action: string): {
  row: string;
  accent: string;
  dot: string;
  text: string;
} {
  if (isBlocked(action) || /reject/i.test(action)) {
    return {
      row: 'bg-rose-50/40 hover:bg-rose-50/70',
      accent: 'border-l-[3px] border-l-rose-500',
      dot: 'bg-rose-500',
      text: 'font-semibold text-rose-800',
    };
  }
  if (action === 'Personal data revealed') {
    return {
      row: 'bg-amber-50/45 hover:bg-amber-50/75',
      accent: 'border-l-[3px] border-l-amber-500',
      dot: 'bg-amber-500',
      text: 'font-semibold text-amber-900',
    };
  }
  if (/approv|deploy|resolved/i.test(action)) {
    return {
      row: 'bg-white hover:bg-slate-50/90',
      accent: 'border-l-[3px] border-l-transparent',
      dot: 'bg-emerald-600',
      text: 'font-medium text-ink',
    };
  }
  if (/request|updat|submit|propos/i.test(action)) {
    return {
      row: 'bg-white hover:bg-slate-50/90',
      accent: 'border-l-[3px] border-l-transparent',
      dot: 'bg-brand-accent',
      text: 'font-medium text-ink',
    };
  }
  return {
    row: 'bg-white hover:bg-slate-50/90',
    accent: 'border-l-[3px] border-l-transparent',
    dot: 'bg-slate-400',
    text: 'font-medium text-slate-700',
  };
}

export default function AuditPage() {
  const { state } = useDemo();
  const [q, setQ] = useState('');
  const [user, setUser] = useState('all');
  const [entity, setEntity] = useState('all');
  const [focus, setFocus] = useState('all');
  // Desktop (admin panel) only — customer actions in the mobile app are not listed here.
  const desktop = state.audit.filter((a) => a.surface === 'admin');
  const entities = [...new Set(desktop.map((a) => a.entity))].sort();
  const users = [...new Set(desktop.map((a) => a.actor))].sort();
  const blockedCount = desktop.filter((a) => isBlocked(a.action)).length;
  const piiCount = desktop.filter((a) => a.action === 'Personal data revealed').length;
  const lookupCount = desktop.filter((a) => a.entity === 'Lookup').length;

  const list = [...desktop]
    .reverse()
    .filter((a) => (user === 'all' ? true : a.actor === user))
    .filter((a) => (entity === 'all' ? true : a.entity === entity))
    .filter((a) => {
      if (focus === 'blocked') return isBlocked(a.action);
      if (focus === 'pii') return a.action === 'Personal data revealed';
      if (focus === 'lookup') return a.entity === 'Lookup';
      if (focus === 'approvals') return /approv|reject|request|proposal/i.test(a.action);
      if (focus === 'support') return a.entity === 'SupportRequest';
      return true;
    })
    .filter((a) => (q ? `${a.actor} ${a.action} ${a.entityId} ${a.detail}`.toLowerCase().includes(q.toLowerCase()) : true));

  return (
    <div className="w-full space-y-3">
      <PageHeader title="Audit Trail" info="audit" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat compact label="Admin actions" value={desktop.length} />
        <Stat
          compact
          label="Blocked attempts"
          value={blockedCount}
          tone={blockedCount > 0 ? 'bad' : 'good'}
        />
        <Stat
          compact
          label="Personal-data reveals"
          value={piiCount}
          tone={piiCount > 0 ? 'warn' : 'default'}
        />
        <Stat compact label="Record lookups" value={lookupCount} />
      </div>

      <div className="rounded-xl border border-slate-200/85 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1.4fr)_minmax(180px,1.2fr)_minmax(140px,0.9fr)_minmax(140px,0.9fr)_auto] lg:items-end">
          <FilterInput
            label="Search"
            value={q}
            onChange={setQ}
            placeholder="User, action, ID, detail"
            icon={<Search size={13} />}
          />
          <FilterSelect label="Focus" value={focus} onChange={setFocus} options={FOCUS} />
          <FilterSelect
            label="User"
            value={user}
            onChange={setUser}
            options={[{ value: 'all', label: 'All users' }, ...users.map((u) => ({ value: u, label: u }))]}
          />
          <FilterSelect
            label="Entity"
            value={entity}
            onChange={setEntity}
            options={[{ value: 'all', label: 'All' }, ...entities.map((e) => ({ value: e, label: e }))]}
          />
          <div className="flex h-9 items-center justify-start sm:col-span-2 lg:col-span-1 lg:justify-end">
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-ink-muted whitespace-nowrap">
              {list.length} entries
            </span>
          </div>
        </div>
      </div>

      <div className="relative max-h-[calc(100vh-280px)] min-h-[380px] overflow-auto rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] scrollbar-thin">
        <table className="w-full min-w-[880px] border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr>
              <th className="sticky top-0 z-10 w-[144px] border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Time
              </th>
              <th className="sticky top-0 z-10 w-[132px] border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                User
              </th>
              <th className="sticky top-0 z-10 w-[176px] border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Role
              </th>
              <th className="sticky top-0 z-10 w-[212px] border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Action
              </th>
              <th className="sticky top-0 z-10 w-[148px] border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Entity
              </th>
              <th className="sticky top-0 z-10 min-w-[240px] border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Detail
              </th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, 500).map((a) => {
              const tone = actionTone(a.action);
              return (
                <tr key={a.id} className={cx('transition-colors', tone.row)}>
                  <td className={cx('border-b border-slate-100 px-3.5 py-2.5 align-top whitespace-nowrap font-mono text-[11.5px] tabular-nums text-ink-muted', tone.accent)}>
                    {fmtDateTime(a.at)}
                  </td>
                  <td className="border-b border-slate-100 px-3.5 py-2.5 align-top font-medium text-ink">
                    {a.actor}
                  </td>
                  <td className="border-b border-slate-100 px-3.5 py-2.5 align-top">
                    <span className="inline-flex max-w-full items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium leading-snug text-slate-700 ring-1 ring-inset ring-slate-200/70">
                      {ROLE_LABEL[a.actorRole] ?? a.actorRole}
                    </span>
                  </td>
                  <td className="border-b border-slate-100 px-3.5 py-2.5 align-top">
                    <span className="inline-flex items-start gap-2">
                      <span aria-hidden className={cx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', tone.dot)} />
                      <span className={cx('leading-snug', tone.text)}>{a.action}</span>
                    </span>
                  </td>
                  <td className="border-b border-slate-100 px-3.5 py-2.5 align-top">
                    <div className="font-medium text-ink">{a.entity}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-muted">
                      {a.entityId && a.entityId !== '-' ? a.entityId : '—'}
                    </div>
                  </td>
                  <td className="border-b border-slate-100 px-3.5 py-2.5 align-top text-xs leading-relaxed text-slate-700 break-words">
                    {a.detail}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length && (
          <p className="px-4 py-8 text-center text-sm text-ink-muted">No admin actions match the filters.</p>
        )}
      </div>
    </div>
  );
}
