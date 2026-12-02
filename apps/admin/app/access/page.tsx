'use client';

import { ArrowRight, Check, Info, Lock, Minus, RotateCcw, Search, Send, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CAPABILITIES, describeAccessChange, MODULES, type AccessChange, type AdminRoleId, type CapId, type ModuleId, type RoleDef, type StaffUser } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, Field, inputCls, Modal, useToast } from '@wallet/core/ui';
import { ProposalCard } from '@/components/ProposalCard';
import { useAdmin } from '@/components/session';
import { FilterInput, FilterSelect, PageHeader, Panel, Table, Td } from '@/components/ui';

type Tab = 'matrix' | 'roles' | 'users' | 'requests';

const PRIVILEGED_MODULES = new Set<ModuleId>(['access', 'audit', 'branding']);

export default function AccessPage() {
  const { rawState, state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('matrix');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | AdminRoleId>('all');
  const [userSearch, setUserSearch] = useState('');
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
  const activeRoles = roleIds.map((id) => rbac.roles[id]).filter((r) => r.caps.length > 0);
  const baselineCaps = CAPABILITIES.filter(
    (c) => c.id === 'support.contact' && activeRoles.length > 0 && activeRoles.every((r) => r.caps.includes(c.id)),
  );
  const baselineCapIds = new Set<CapId>(baselineCaps.map((c) => c.id));
  const filteredUsers = Object.values(users).filter((u) => {
    if (userRoleFilter !== 'all' && u.roleId !== userRoleFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.trim().toLowerCase();
      if (!`${u.name} ${u.id} ${u.title}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const draftBar = changes.length > 0 && (
    <div className="sticky bottom-3 z-30 mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-accent/40 bg-white/95 px-4 py-3 shadow-lift backdrop-blur-sm">
      <span className="inline-flex items-center rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-brand">
        {changes.length} unsaved change(s)
      </span>
      <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{changes.map((c) => describeAccessChange(rbac, c)).join(' · ')}</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={reset}>
          <RotateCcw size={13} /> Discard
        </Button>
        <Button size="sm" onClick={() => setSubmitOpen(true)} disabled={!editable} data-testid="access-submit">
          <Send size={13} /> Submit for approval
        </Button>
      </div>
    </div>
  );

  const navTabs: Array<{ id: Tab; label: string }> = [
    { id: 'matrix', label: 'Permissions matrix' },
    { id: 'roles', label: 'Roles and tasks' },
    { id: 'users', label: `Users (${Object.keys(rbac.users).length})` },
    { id: 'requests', label: `Change requests${pendingCount ? ` (${pendingCount} pending)` : ''}` },
  ];

  return (
    <div className="w-full">
      <PageHeader title="Access Control" info="access" />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/90">
        <div role="tablist" aria-label="Access control views" className="flex gap-1 overflow-x-auto">
          {navTabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  if (t.id === 'users' && tab !== 'users') {
                    setUserRoleFilter('all');
                    setUserSearch('');
                  }
                  setTab(t.id);
                }}
                className={cx(
                  '-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[13px] transition-colors focus:outline-none focus-visible:text-brand',
                  active
                    ? 'border-brand font-semibold text-brand'
                    : 'border-transparent font-medium text-ink-muted hover:border-slate-300 hover:text-ink',
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <span
          className={cx(
            'mb-1.5 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 ring-inset',
            editable
              ? 'bg-teal-50/80 text-teal-800 ring-teal-200/80'
              : 'bg-slate-100/90 text-ink-muted ring-slate-200/80',
          )}
        >
          {editable ? <ShieldCheck size={13} className="shrink-0 text-teal-700" /> : <Lock size={12} className="shrink-0 text-slate-400" />}
          <span>{editable ? 'You can request changes' : 'Read-only for your role'}</span>
        </span>
      </div>

      {tab === 'matrix' && (
        <>
          <div className="relative max-h-[calc(100vh-185px)] min-h-[420px] overflow-auto rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] scrollbar-thin">
            <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-30 w-[250px] min-w-[240px] border-b border-r border-slate-200 bg-slate-50 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 lg:w-[270px] xl:w-[310px]">
                    Tab / task
                  </th>
                  {roleIds.map((r) => (
                    <th key={r} className="sticky top-0 z-20 min-w-[84px] border-b border-slate-200 bg-slate-50 px-2 py-3 text-center align-bottom">
                      <div className="text-[12px] font-medium leading-snug text-ink">{roles[r].name}</div>
                      <div className="mt-1 text-[11px] font-normal tabular-nums text-ink-muted">
                        {Object.values(rbac.users).filter((u) => u.roleId === r && u.active).length} user(s)
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <GroupRow label="Tabs (what the role can see)" span={roleIds.length} />
                {MODULES.map((m) => (
                  <tr key={m.id} className="group">
                    <td className="sticky left-0 z-10 border-b border-r border-slate-200/80 bg-white px-4 py-2.5 align-middle transition-colors group-hover:bg-slate-50">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="text-[12.5px] font-medium leading-snug text-ink">{m.label}</span>
                          {m.pii === 'masked' && (
                            <span className="text-[11px] font-normal text-ink-muted">(masked PII)</span>
                          )}
                        </div>
                        <InfoTooltip text={m.justification} label={`Description for ${m.label}`} />
                      </div>
                    </td>
                    {roleIds.map((r) => (
                      <Cell
                        key={r}
                        on={roles[r].modules.includes(m.id)}
                        changed={roles[r].modules.includes(m.id) !== rbac.roles[r].modules.includes(m.id)}
                        disabled={!editable}
                        onClick={() => toggleModule(r, m.id)}
                        label={`${roles[r].name} sees ${m.label}`}
                      />
                    ))}
                  </tr>
                ))}
                {(['Operations', 'Compliance', 'Finance', 'Approvals', 'Platform'] as const).map((g) => (
                  <FragmentGroup key={g} title={`Tasks — ${g}`} span={roleIds.length}>
                    {CAPABILITIES.filter((c) => c.group === g).map((c) => (
                      <tr key={c.id} className="group">
                        <td className="sticky left-0 z-10 border-b border-r border-slate-200/80 bg-white px-4 py-2.5 align-middle transition-colors group-hover:bg-slate-50">
                          <div className="flex items-center justify-between gap-2.5">
                            <span className="text-[12.5px] font-medium leading-snug text-slate-800">{c.label}</span>
                            {c.sensitive && (
                              <span className="inline-flex shrink-0 items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200/80">
                                sensitive
                              </span>
                            )}
                          </div>
                        </td>
                        {roleIds.map((r) => (
                          <Cell
                            key={r}
                            on={roles[r].caps.includes(c.id)}
                            changed={roles[r].caps.includes(c.id) !== rbac.roles[r].caps.includes(c.id)}
                            disabled={!editable}
                            onClick={() => toggleCap(r, c.id)}
                            label={`${roles[r].name}: ${c.label}`}
                          />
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
        <div className="space-y-4">
          {baselineCaps.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/85 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                  Common / Baseline Tasks
                </span>
                {baselineCaps.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                  >
                    {c.label}
                  </span>
                ))}
              </div>
              <span className="text-[11px] text-ink-muted">
                Shared across all {activeRoles.length} operational &amp; admin roles (excluding read-only roles)
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {roleIds.map((r) => {
              const role = rbac.roles[r];
              const roleTabs = MODULES.filter((m) => role.modules.includes(m.id));
              const roleCaps = CAPABILITIES.filter((c) => role.caps.includes(c.id) && !baselineCapIds.has(c.id));
              const roleUsers = Object.values(rbac.users).filter((u) => u.roleId === r);
              return (
                <Panel key={r} title={role.name} bodyClassName="flex flex-col justify-between p-4 sm:p-5">
                  <div>
                    <p className="text-xs leading-relaxed text-ink-muted">{role.description}</p>

                    <div className="mt-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Tabs</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {roleTabs.map((m) => {
                          const privileged = PRIVILEGED_MODULES.has(m.id);
                          return (
                            <span
                              key={m.id}
                              className={cx(
                                'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
                                privileged
                                  ? 'border-indigo-200/80 bg-indigo-50/70 text-indigo-800'
                                  : 'border-slate-200/80 bg-slate-50 text-slate-700',
                              )}
                            >
                              {privileged && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-indigo-500" />}
                              {m.label}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Tasks</div>
                      <ul className="mt-1.5 space-y-1.5 text-xs text-slate-700">
                        {role.caps.length === 0 ? (
                          <li className="text-ink-faint">Read-only</li>
                        ) : roleCaps.length === 0 ? (
                          <li className="text-ink-faint">Baseline tasks only</li>
                        ) : (
                          roleCaps.map((c) => (
                            <li key={c.id} className="flex items-start justify-between gap-2 leading-snug">
                              <span className="flex min-w-0 items-start gap-2">
                                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                                <span>{c.label}</span>
                              </span>
                              {c.sensitive && (
                                <span className="inline-flex shrink-0 items-center rounded bg-amber-50 px-1.5 py-px text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/70">
                                  sensitive
                                </span>
                              )}
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setUserRoleFilter(r);
                        setUserSearch('');
                        setTab('users');
                      }}
                      className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-brand-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {roleUsers.length > 0 && (
                          <div className="flex -space-x-1.5 shrink-0">
                            {roleUsers.slice(0, 3).map((u) => (
                              <span
                                key={u.id}
                                title={u.name}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[9px] font-semibold text-slate-700 ring-2 ring-white transition-colors group-hover:bg-brand/15 group-hover:text-brand"
                              >
                                {u.name
                                  .split(' ')
                                  .map((p) => p[0])
                                  .slice(0, 2)
                                  .join('')}
                              </span>
                            ))}
                          </div>
                        )}
                        <span className="text-xs font-medium text-ink transition-colors group-hover:text-brand whitespace-nowrap">
                          {roleUsers.length} {roleUsers.length === 1 ? 'user' : 'users'}
                        </span>
                        {roleUsers.length > 0 && (
                          <span className="truncate text-[11px] text-ink-faint">
                            · {roleUsers.map((u) => u.name).join(', ')}
                          </span>
                        )}
                      </div>
                      <ArrowRight size={13} className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                    </button>
                  </div>
                </Panel>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <>
          <div className="mb-3 rounded-xl border border-slate-200/85 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.2fr)_minmax(220px,1fr)_auto] lg:items-end">
              <FilterInput
                label="Search"
                value={userSearch}
                onChange={setUserSearch}
                placeholder="Name, ID, or title"
                icon={<Search size={13} />}
              />
              <FilterSelect
                label="Role"
                value={userRoleFilter}
                onChange={(v) => setUserRoleFilter(v as 'all' | AdminRoleId)}
                options={[
                  { value: 'all', label: 'All roles' },
                  ...roleIds.map((r) => ({ value: r, label: rbac.roles[r].name })),
                ]}
              />
              <div className="flex h-9 items-center justify-between gap-2 sm:col-span-2 lg:col-span-1 lg:justify-end">
                <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-ink-muted whitespace-nowrap">
                  {filteredUsers.length} of {Object.keys(users).length} user(s)
                </span>
                {(userRoleFilter !== 'all' || userSearch.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserRoleFilter('all');
                      setUserSearch('');
                    }}
                    className="rounded-md px-2 py-1 text-xs font-medium text-brand-accent transition-colors hover:bg-brand-soft/60"
                  >
                    Clear filter
                  </button>
                )}
              </div>
            </div>
          </div>

          <Table head={['User', 'Title', 'Role', 'Status', 'Tabs visible']} minWidth={900}>
            {filteredUsers.map((u) => {
              const o = rbac.users[u.id];
              return (
                <tr key={u.id} className={cx('hover:bg-slate-50/80', (o.roleId !== u.roleId || o.active !== u.active) && 'bg-brand-soft/50')}>
                  <Td>
                    <div className="font-medium text-ink">{u.name}</div>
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
          {!filteredUsers.length && <p className="mt-3 text-sm text-ink-muted">No users match the selected filter.</p>}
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

function InfoTooltip({ text, label }: { text: string; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);

  const show = () => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 264;
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < 120 && rect.top > 120) {
      setPos({ bottom: window.innerHeight - rect.top + 8, left });
    } else {
      setPos({ top: rect.bottom + 8, left });
    }
  };
  const hide = () => setPos(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [pos]);

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
      >
        <Info size={13} />
      </button>
      {pos && (
        <div
          role="tooltip"
          style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
          className="pointer-events-none fixed z-50 w-[264px] rounded-lg border border-slate-700/60 bg-slate-900 px-3 py-2 text-[11.5px] font-normal leading-relaxed text-slate-100 shadow-lg"
        >
          {text}
        </div>
      )}
    </>
  );
}

function Cell({ on, changed, disabled, onClick, label }: { on: boolean; changed: boolean; disabled: boolean; onClick: () => void; label: string }) {
  return (
    <td className={cx('border-b border-slate-100 px-2 py-2 text-center align-middle transition-colors', changed ? 'bg-amber-50/80' : 'bg-white group-hover:bg-slate-50')}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={on}
        aria-label={label}
        className={cx(
          'inline-flex h-7 w-7 items-center justify-center rounded-md border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-1',
          on
            ? 'border-brand bg-brand text-white shadow-[0_1px_2px_rgba(11,61,145,0.18)]'
            : 'border-slate-300/90 bg-white text-slate-300',
          disabled
            ? on
              ? 'cursor-default opacity-70'
              : 'cursor-default bg-slate-50/70 opacity-65'
            : 'hover:border-brand-accent hover:bg-brand-soft/40 hover:text-brand-accent',
        )}
      >
        {on ? <Check size={14} strokeWidth={2.5} /> : <Minus size={13} strokeWidth={2} />}
      </button>
    </td>
  );
}

function GroupRow({ label, span }: { label: string; span: number }) {
  return (
    <tr>
      <th
        scope="row"
        className="sticky left-0 z-10 border-b border-r border-slate-200/80 bg-slate-100 px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600"
      >
        {label}
      </th>
      <td colSpan={span} className="border-b border-slate-200/80 bg-slate-100 px-2 py-2" />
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
