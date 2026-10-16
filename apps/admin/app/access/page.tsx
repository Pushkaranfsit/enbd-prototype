'use client';

import { Check, Minus, RotateCcw, Send } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CAPABILITIES, describeAccessChange, MODULES, type AccessChange, type AdminRoleId, type CapId, type ModuleId, type RoleDef, type StaffUser } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, cx, Field, inputCls, Modal, Tabs, useToast } from '@wallet/core/ui';
import { ProposalCard } from '@/components/ProposalCard';
import { useAdmin } from '@/components/session';
import { PageHeader, Table, Td } from '@/components/ui';

type Tab = 'matrix' | 'roles' | 'users' | 'requests';

export default function AccessPage() {
  const { rawState, state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('matrix');
  const rbac = rawState.rbac;
  const roleIds = Object.keys(rbac.roles) as AdminRoleId[];
  const [roles, setRoles] = useState<Record<string, RoleDef>>(() => structuredClone(rbac.roles));
  const [users, setUsers] = useState<Record<string, StaffUser>>(() => structuredClone(rbac.users));
  const [submitOpen, setSubmitOpen] = useState(false);
  const [reason, setReason] = useState('');
  const editable = admin.can('rbac.manage');
  const rbacKey = JSON.stringify(rbac);
  useEffect(() => {
    setRoles(structuredClone(rbac.roles));
    setUsers(structuredClone(rbac.users));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rbacKey]);

  const changes = useMemo<AccessChange[]>(() => {
    const out: AccessChange[] = [];
    for (const id of roleIds) {
      const a = rbac.roles[id];
      const b = roles[id];
      if (JSON.stringify([...a.modules].sort()) !== JSON.stringify([...b.modules].sort()) || JSON.stringify([...a.caps].sort()) !== JSON.stringify([...b.caps].sort())) out.push({ type: 'role', role: b });
    }
    for (const u of Object.values(users)) {
      const o = rbac.users[u.id];
      if (o && (o.roleId !== u.roleId || o.active !== u.active)) out.push({ type: 'user', userId: u.id, roleId: u.roleId !== o.roleId ? u.roleId : undefined, active: u.active !== o.active ? u.active : undefined });
    }
    return out;
  }, [roles, users, rbac, roleIds]);

  const reset = () => {
    setRoles(structuredClone(rbac.roles));
    setUsers(structuredClone(rbac.users));
  };
  const toggleModule = (r: AdminRoleId, m: ModuleId) =>
    setRoles((cur) => {
      const role = cur[r];
      const modules = role.modules.includes(m) ? role.modules.filter((x) => x !== m) : [...role.modules, m];
      return { ...cur, [r]: { ...role, modules } };
    });
  const toggleCap = (r: AdminRoleId, c: CapId) =>
    setRoles((cur) => {
      const role = cur[r];
      const caps = role.caps.includes(c) ? role.caps.filter((x) => x !== c) : [...role.caps, c];
      return { ...cur, [r]: { ...role, caps } };
    });
  const pending = Object.values(state.proposals).filter((p) => p.kind === 'access_change').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pendingCount = pending.filter((p) => p.status === 'pending_checker').length;

  const draftBar = changes.length > 0 && (
    <div className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-brand/30 bg-white p-3 shadow-lift">
      <span className="text-sm font-medium">{changes.length} unsaved change(s)</span>
      <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{changes.map((c) => describeAccessChange(rbac, c)).join(' · ')}</span>
      <Button size="sm" variant="secondary" onClick={reset}>
        <RotateCcw size={13} /> Discard
      </Button>
      <Button size="sm" onClick={() => setSubmitOpen(true)} disabled={!editable} data-testid="access-submit">
        <Send size={13} /> Submit for approval
      </Button>
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Access Control"
        info="access"
        actions={<Badge tone={editable ? 'teal' : 'slate'}>{editable ? 'You can request changes' : 'Read-only for your role'}</Badge>}
      />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'matrix', label: 'Permissions matrix' },
          { id: 'roles', label: 'Roles and tasks' },
          { id: 'users', label: `Users (${Object.keys(rbac.users).length})` },
          { id: 'requests', label: `Change requests${pendingCount ? ` (${pendingCount} pending)` : ''}` },
        ]}
      />

      {tab === 'matrix' && (
        <>
          <div className="overflow-x-auto rounded-xl border border-surface-line bg-white shadow-card">
            <table className="w-full min-w-[1100px] text-left text-xs">
              <thead className="bg-surface-muted text-[11px] text-ink-faint">
                <tr>
                  <th className="sticky left-0 z-10 bg-surface-muted px-3 py-2.5 font-medium">Tab / task</th>
                  {roleIds.map((r) => (
                    <th key={r} className="px-2 py-2.5 text-center font-medium leading-tight">
                      {roles[r].name}
                      <div className="font-normal text-ink-faint">{Object.values(rbac.users).filter((u) => u.roleId === r && u.active).length} user(s)</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-line">
                <GroupRow label="Tabs (what the role can see)" span={roleIds.length + 1} />
                {MODULES.map((m) => (
                  <tr key={m.id}>
                    <td className="sticky left-0 z-10 bg-white px-3 py-2" title={m.justification}>
                      {m.label}
                      {m.pii === 'masked' && <span className="ml-1 text-[10px] text-ink-faint">(masked PII)</span>}
                    </td>
                    {roleIds.map((r) => (
                      <Cell key={r} on={roles[r].modules.includes(m.id)} changed={roles[r].modules.includes(m.id) !== rbac.roles[r].modules.includes(m.id)} disabled={!editable} onClick={() => toggleModule(r, m.id)} label={`${roles[r].name} sees ${m.label}`} />
                    ))}
                  </tr>
                ))}
                {(['Operations', 'Compliance', 'Finance', 'Approvals', 'Platform'] as const).map((g) => (
                  <FragmentGroup key={g} title={`Tasks — ${g}`} span={roleIds.length + 1}>
                    {CAPABILITIES.filter((c) => c.group === g).map((c) => (
                      <tr key={c.id}>
                        <td className="sticky left-0 z-10 bg-white px-3 py-2">
                          {c.label} {c.sensitive && <Badge tone="amber">sensitive</Badge>}
                        </td>
                        {roleIds.map((r) => (
                          <Cell key={r} on={roles[r].caps.includes(c.id)} changed={roles[r].caps.includes(c.id) !== rbac.roles[r].caps.includes(c.id)} disabled={!editable} onClick={() => toggleCap(r, c.id)} label={`${roles[r].name}: ${c.label}`} />
                        ))}
                      </tr>
                    ))}
                  </FragmentGroup>
                ))}
              </tbody>
            </table>
          </div>
          {draftBar}
        </>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {roleIds.map((r) => {
            const role = rbac.roles[r];
            return (
              <Card key={r} title={role.name}>
                <p className="text-xs text-ink-muted">{role.description}</p>
                <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Tabs</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {MODULES.filter((m) => role.modules.includes(m.id)).map((m) => (
                    <Badge key={m.id} tone="slate">
                      {m.label}
                    </Badge>
                  ))}
                </div>
                <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Tasks</div>
                <ul className="mt-1 space-y-0.5 text-xs">
                  {role.caps.length ? CAPABILITIES.filter((c) => role.caps.includes(c.id)).map((c) => <li key={c.id}>• {c.label}</li>) : <li className="text-ink-faint">Read-only</li>}
                </ul>
                <div className="mt-2 text-[11px] text-ink-faint">Users: {Object.values(rbac.users).filter((u) => u.roleId === r).map((u) => u.name).join(', ') || '—'}</div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'users' && (
        <>
          <Table head={['User', 'Title', 'Role', 'Status', 'Tabs visible']} minWidth={900}>
            {Object.values(users).map((u) => {
              const o = rbac.users[u.id];
              return (
                <tr key={u.id} className={cx((o.roleId !== u.roleId || o.active !== u.active) && 'bg-brand-soft/50')}>
                  <Td>
                    <div className="font-medium">{u.name}</div>
                    <div className="font-mono text-[11px] text-ink-faint">{u.id}</div>
                  </Td>
                  <Td>{u.title}</Td>
                  <Td>
                    <select className={cx(inputCls, 'h-9 py-1 text-xs')} value={u.roleId} disabled={!editable} onChange={(e) => setUsers((cur) => ({ ...cur, [u.id]: { ...u, roleId: e.target.value as AdminRoleId } }))} aria-label={`Role of ${u.name}`} data-testid={`user-role-${u.id}`}>
                      {roleIds.map((r) => (
                        <option key={r} value={r}>
                          {rbac.roles[r].name}
                        </option>
                      ))}
                    </select>
                  </Td>
                  <Td>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={u.active} disabled={!editable} onChange={(e) => setUsers((cur) => ({ ...cur, [u.id]: { ...u, active: e.target.checked } }))} /> {u.active ? 'Active' : 'Inactive'}
                    </label>
                  </Td>
                  <Td className="text-ink-muted">{MODULES.filter((m) => rbac.roles[u.roleId]?.modules.includes(m.id)).map((m) => m.label).join(', ')}</Td>
                </tr>
              );
            })}
          </Table>
          {draftBar}
        </>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          {pending.map((p) => (
            <ProposalCard key={p.id} p={p} />
          ))}
          {!pending.length && <p className="text-sm text-ink-muted">No access change requests yet.</p>}
        </div>
      )}

      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit access change for approval"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSubmitOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!reason.trim()}
              data-testid="access-confirm"
              onClick={() => {
                const r = dispatch({ type: 'CHANGE_REQUEST', kind: 'access_change', title: `Access change (${changes.length} item${changes.length === 1 ? '' : 's'})`, reason, payload: JSON.stringify({ changes }) }, admin.actor);
                toast(r.ok ? `${r.entityId} submitted — awaiting a different approver` : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
                if (r.ok) {
                  setSubmitOpen(false);
                  setReason('');
                  reset();
                  setTab('requests');
                }
              }}
            >
              Submit
            </Button>
          </>
        }
      >
        <ul className="mb-3 list-disc space-y-1 pl-5 text-sm">
          {changes.map((c, i) => (
            <li key={i}>{describeAccessChange(rbac, c)}</li>
          ))}
        </ul>
        <Field label="Reason">
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus data-testid="access-reason" />
        </Field>
      </Modal>
    </div>
  );
}

function Cell({ on, changed, disabled, onClick, label }: { on: boolean; changed: boolean; disabled: boolean; onClick: () => void; label: string }) {
  return (
    <td className={cx('px-2 py-1.5 text-center', changed && 'bg-amber-50')}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={on}
        aria-label={label}
        className={cx('inline-flex h-6 w-6 items-center justify-center rounded-md border', on ? 'border-brand bg-brand text-white' : 'border-surface-line text-ink-faint', disabled ? 'cursor-default opacity-80' : 'hover:border-brand-accent')}
      >
        {on ? <Check size={13} /> : <Minus size={12} />}
      </button>
    </td>
  );
}

function GroupRow({ label, span }: { label: string; span: number }) {
  return (
    <tr className="bg-surface-muted/60">
      <td colSpan={span} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        {label}
      </td>
    </tr>
  );
}

function FragmentGroup({ title, span, children }: { title: string; span: number; children: ReactNode }) {
  return (
    <>
      <GroupRow label={title} span={span} />
      {children}
    </>
  );
}
