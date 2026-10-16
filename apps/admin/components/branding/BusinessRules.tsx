'use client';

import { Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { accountName, BANK_MIRROR_CODES, CONFIG_META, DEFAULT_CONFIG, domesticSettlementBank, fmtMoney, parseMajorInput, partnerBank, toMajor, type DemoConfig } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Button, Card, cx, Field, inputCls, KV, Modal, ToolButton, useToast } from '@wallet/core/ui';
import { ProposalCard } from '@/components/ProposalCard';
import { useAdmin } from '@/components/session';

const PENDING_OPTIONS = ['2110', '2130', '2300', '2400', '2500'];

/** Business rules (assumptions awaiting client confirmation). Changes go through maker-checker. */
export function BusinessRules() {
  const { rawState, state, dispatch, ready } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const savedJson = JSON.stringify(rawState.config);
  const [draft, setDraft] = useState<DemoConfig>(() => structuredClone(rawState.config));
  const [formKey, setFormKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => {
    setDraft(JSON.parse(savedJson) as DemoConfig);
    setFormKey((k) => k + 1);
  }, [savedJson, ready]);
  const groups = useMemo(() => [...new Set(CONFIG_META.map((m) => m.group))], []);
  const editable = admin.can('config.change');
  const patch: Partial<DemoConfig> = {};
  for (const k of Object.keys(draft) as Array<keyof DemoConfig>) {
    if (JSON.stringify(draft[k]) !== JSON.stringify(rawState.config[k])) (patch as Record<string, unknown>)[k] = draft[k];
  }
  const dirty = Object.keys(patch).length > 0;
  const set = <K extends keyof DemoConfig>(k: K, v: DemoConfig[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const requests = Object.values(state.proposals).filter((p) => p.kind === 'config_change').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex-1" />
        <Button size="sm" variant="secondary" disabled={!editable} onClick={() => { setDraft(structuredClone(DEFAULT_CONFIG)); setFormKey((k) => k + 1); }}>
          Load defaults
        </Button>
        <Button size="sm" disabled={!editable || !dirty} onClick={() => setOpen(true)} data-testid="config-save">
          <Send size={13} /> Submit change for approval
        </Button>
      </div>
      {!editable && <p className="mb-3 rounded-md bg-slate-100 px-2 py-1.5 text-xs">Read-only for your role.</p>}
      {requests.length > 0 && (
        <div className="mb-4 space-y-3">
          {requests.slice(0, 5).map((p) => (
            <ProposalCard key={p.id} p={p} />
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {groups.map((g) => (
          <Card key={g} title={g} actions={<ToolButton k="adm.config" size="xs" />}>
            <div className="space-y-3">
              {CONFIG_META.filter((m) => m.group === g).map((m) => {
                const v = draft[m.key];
                const changed = JSON.stringify(v) !== JSON.stringify(rawState.config[m.key]);
                return (
                  <div key={m.key} className={cx('rounded-lg border p-3', changed ? 'border-amber-300 bg-amber-50/40' : 'border-surface-line')}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{m.label}</span>
                      {m.awaiting ? <AwaitingTag compact /> : <Badge tone="violet">Illustrative simulation only</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{m.help}</p>
                    <div className="mt-2">
                      {m.kind === 'boolean' && (
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={Boolean(v)} disabled={!editable} onChange={(e) => set(m.key, e.target.checked as never)} /> {v ? 'On' : 'Off'}
                        </label>
                      )}
                      {m.kind === 'money' && <input key={`${m.key}-${formKey}`} className={cx(inputCls, 'max-w-[200px]')} disabled={!editable} defaultValue={toMajor(Number(v))} onChange={(e) => set(m.key, (parseMajorInput(e.target.value) ?? 0) as never)} />}
                      {(m.kind === 'percent' || m.kind === 'number') && <input className={cx(inputCls, 'max-w-[200px]')} type="number" step="0.1" disabled={!editable} value={Number(v)} onChange={(e) => set(m.key, Number(e.target.value) as never)} />}
                      {m.kind === 'text' && <input className={cx(inputCls, 'max-w-[200px]')} disabled={!editable} value={String(v)} onChange={(e) => set(m.key, e.target.value as never)} />}
                      {m.kind === 'select' && (
                        <select className={inputCls} disabled={!editable} value={String(v)} onChange={(e) => set(m.key, e.target.value as never)}>
                          {m.options?.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      )}
                      {m.kind === 'accounts' && (
                        <div className="flex flex-wrap gap-2">
                          {(m.key === 'safeguardingAccounts' ? BANK_MIRROR_CODES : PENDING_OPTIONS).map((code) => {
                            const arr = v as string[];
                            const on = arr.includes(code);
                            return (
                              <label key={code} className={cx('flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs', on ? 'border-brand bg-brand-soft' : 'border-surface-line')}>
                                <input type="checkbox" checked={on} disabled={!editable} onChange={() => set(m.key, (on ? arr.filter((x) => x !== code) : [...arr, code]) as never)} />
                                {code} {accountName(code)}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {m.kind === 'money' && <div className="mt-1 text-[11px] text-ink-faint">Current: {fmtMoney(Number(rawState.config[m.key]))}</div>}
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
        <Card title="Partner banks (business configuration)">
          <dl>
            <KV k="Bank holding the client accounts">
              {partnerBank.name} ({partnerBank.short})
            </KV>
            <KV k="Domestic settlement account holder">
              {domesticSettlementBank.short} <AwaitingTag compact />
            </KV>
            <KV k="Dedicated international settlement account">
              Identity to be confirmed <AwaitingTag compact />
            </KV>
          </dl>
        </Card>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Submit business-rule change for approval"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!reason.trim()}
              data-testid="config-confirm"
              onClick={() => {
                const r = dispatch({ type: 'CHANGE_REQUEST', kind: 'config_change', title: `Business rules: ${Object.keys(patch).map((k) => CONFIG_META.find((m) => m.key === k)?.label ?? k).join(', ')}`, reason, payload: JSON.stringify({ patch }) }, admin.actor);
                toast(r.ok ? `${r.entityId} submitted — awaiting approval` : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
                if (r.ok) {
                  setOpen(false);
                  setReason('');
                }
              }}
            >
              Submit
            </Button>
          </>
        }
      >
        <ul className="mb-3 list-disc space-y-1 pl-5 text-sm">
          {Object.entries(patch).map(([k, v]) => (
            <li key={k}>
              {CONFIG_META.find((m) => m.key === k)?.label ?? k}: <span className="font-mono text-xs">{JSON.stringify(v)}</span>
            </li>
          ))}
        </ul>
        <Field label="Reason">
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus data-testid="config-reason" />
        </Field>
      </Modal>
    </div>
  );
}
