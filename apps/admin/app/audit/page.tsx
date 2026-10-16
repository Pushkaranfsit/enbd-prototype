'use client';

import { useState } from 'react';
import { fmtDateTime, ROLE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, cx, Mono } from '@wallet/core/ui';
import { FilterInput, FilterSelect, PageHeader, Stat, Table, Td } from '@/components/ui';

const FOCUS = [
  { value: 'all', label: 'All admin actions' },
  { value: 'blocked', label: 'Blocked (permission / segregation of duties)' },
  { value: 'pii', label: 'Personal-data reveals' },
  { value: 'lookup', label: 'Record lookups' },
  { value: 'approvals', label: 'Approvals and change requests' },
  { value: 'support', label: 'Developer support requests' },
];

const isBlocked = (a: string) => /segregation|blocked/i.test(a);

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
    <div>
      <PageHeader title="Audit Trail" info="audit" />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Admin actions" value={desktop.length} />
        <Stat label="Blocked attempts" value={desktop.filter((a) => isBlocked(a.action)).length} tone={desktop.some((a) => isBlocked(a.action)) ? 'warn' : 'good'} />
        <Stat label="Personal-data reveals" value={desktop.filter((a) => a.action === 'Personal data revealed').length} />
        <Stat label="Record lookups" value={desktop.filter((a) => a.entity === 'Lookup').length} />
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <FilterInput label="Search" value={q} onChange={setQ} placeholder="User, action, ID, detail" />
        <FilterSelect label="Focus" value={focus} onChange={setFocus} options={FOCUS} />
        <FilterSelect label="User" value={user} onChange={setUser} options={[{ value: 'all', label: 'All users' }, ...users.map((u) => ({ value: u, label: u }))]} />
        <FilterSelect label="Entity" value={entity} onChange={setEntity} options={[{ value: 'all', label: 'All' }, ...entities.map((e) => ({ value: e, label: e }))]} />
      </div>
      <p className="mb-2 text-xs text-ink-muted">{list.length} entries</p>
      <Table head={['Time', 'User', 'Role', 'Action', 'Entity', 'Detail']} minWidth={1000}>
        {list.slice(0, 500).map((a) => (
          <tr key={a.id} className={cx(isBlocked(a.action) && 'bg-rose-50/60', a.action === 'Personal data revealed' && 'bg-amber-50/60')}>
            <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(a.at)}</Td>
            <Td>{a.actor}</Td>
            <Td>
              <Badge tone="slate">{ROLE_LABEL[a.actorRole] ?? a.actorRole}</Badge>
            </Td>
            <Td className="font-medium">{a.action}</Td>
            <Td>
              {a.entity} <Mono className="text-ink-faint">{a.entityId}</Mono>
            </Td>
            <Td className="max-w-[460px]">{a.detail}</Td>
          </tr>
        ))}
      </Table>
      {!list.length && <p className="mt-3 text-sm text-ink-muted">No admin actions match the filters.</p>}
    </div>
  );
}
