'use client';

import { CheckCircle2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { API_BY_KEY, API_GROUP_LABEL, API_REGISTER, CLASSIFICATION_LABEL, feasibility, TOOL_STEPS, UNUSED_BANK_PRODUCTS, USE_CASE_LABEL, VENDOR_SERVICES, VERDICT_LABEL, type ApiRef, type UseCase } from '@wallet/core';
import { Badge, Card, ClassBadge, Tabs, useToolDrawer } from '@wallet/core/ui';
import { PageHeader, Stat, Table, Td } from '@/components/ui';

type Tab = 'feasibility' | 'bank' | 'register' | 'matrix';
const KIND_TONE = {
  'External API': 'blue',
  Vendor: 'indigo',
  'Webhook / notification': 'teal',
  'File / statement ingestion': 'orange',
  'Internal platform service': 'slate',
  'Reconciliation job': 'violet',
} as const;

/** Steps (by tool key) that use an API, across all use cases and edge cases. */
function usage(key: string) {
  return TOOL_STEPS.filter((s) => s.apis.includes(key));
}

export default function IntegrationsPage() {
  const [tab, setTab] = useState<Tab>('feasibility');
  const { open } = useToolDrawer();
  const ucs: UseCase[] = ['ONB', 'UC1', 'UC2', 'UC3', 'UC4', 'UC5', 'UC6', 'OPS'];
  const bankApis = API_REGISTER.filter((a) => a.group === 'bank_api');
  const hooks = API_REGISTER.filter((a) => a.group === 'bank_webhook');
  const products = [...new Set(bankApis.map((a) => a.product!))];
  const usedProducts = products.filter((p) => bankApis.filter((a) => a.product === p).some((a) => usage(a.key).length));
  const usedHooks = hooks.filter((h) => usage(h.key).length);
  const groups: Array<NonNullable<ApiRef['group']>> = ['bank_api', 'bank_webhook', 'vendor', 'partner_feed', 'internal'];
  return (
    <div>
      <PageHeader
        title="Integrations"
        info="integrations"
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Bank APIs used" value={`${usedProducts.length} / ${products.length}`} tone={usedProducts.length === products.length ? 'good' : 'warn'} />
        <Stat label="Bank webhooks used" value={`${usedHooks.length} / ${hooks.length}`} tone={usedHooks.length === hooks.length ? 'good' : 'warn'} />
        <Stat label="Vendor services" value={VENDOR_SERVICES.length} hint={VENDOR_SERVICES.join(' · ')} />
        <Stat label="Internal platform services" value={API_REGISTER.filter((a) => a.group === 'internal').length} />
      </div>
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'feasibility', label: 'Feasibility by journey' },
          { id: 'bank', label: 'Bank APIs and webhooks' },
          { id: 'register', label: 'Full register' },
          { id: 'matrix', label: 'Per use case: which steps use what' },
        ]}
      />

      {tab === 'feasibility' && (
        <Table head={['Journey', 'Bank APIs and webhooks', 'Vendor services', 'Partner feeds', 'Verdict', 'Depends on']} minWidth={1150}>
          {feasibility().map((r) => (
            <tr key={r.id} data-feasibility={r.id}>
              <Td className="max-w-[220px] font-medium">{r.journey}</Td>
              <Td className="max-w-[260px]">{r.bank.length ? r.bank.join(' · ') : <span className="text-ink-faint">None — internal only</span>}</Td>
              <Td className="max-w-[200px]">{r.vendors.join(' · ') || <span className="text-ink-faint">—</span>}</Td>
              <Td className="max-w-[200px]">{r.partner.join(' · ') || <span className="text-ink-faint">—</span>}</Td>
              <Td>
                <Badge tone={r.verdict === 'feasible' ? 'green' : r.verdict === 'confirm' ? 'amber' : 'indigo'}>{VERDICT_LABEL[r.verdict]}</Badge>
              </Td>
              <Td className="max-w-[320px] text-ink-muted">{r.dependsOn}</Td>
            </tr>
          ))}
        </Table>
      )}

      {tab === 'bank' && (
        <div className="space-y-5">
          <Card title={`${API_GROUP_LABEL.bank_api} — ${products.length} products`}>
            <Table head={['API product', 'Domain', 'Used for in this solution', 'Used in steps', 'Used?']} minWidth={1050} className="border-0 shadow-none">
              {products.map((p) => {
                const entries = bankApis.filter((a) => a.product === p);
                const steps = entries.flatMap((a) => usage(a.key));
                return (
                  <tr key={p} data-product={p}>
                    <Td className="font-medium">{p}</Td>
                    <Td className="text-ink-muted">{entries[0].domain}</Td>
                    <Td className="max-w-[360px]">
                      {entries.map((a) => (
                        <p key={a.key} className="mb-1">
                          {a.purpose}
                        </p>
                      ))}
                    </Td>
                    <Td className="max-w-[340px]">
                      <StepList steps={steps} />
                    </Td>
                    <Td>
                      <UsedBadge n={steps.length} />
                    </Td>
                  </tr>
                );
              })}
            </Table>
          </Card>
          <Card title={`${API_GROUP_LABEL.bank_webhook} — ${hooks.length}`}>
            <Table head={['Webhook', 'Pushes', 'Duplicate protection', 'Used in steps', 'Used?']} minWidth={1000} className="border-0 shadow-none">
              {hooks.map((h) => (
                <tr key={h.key}>
                  <Td className="font-medium">{h.product}</Td>
                  <Td className="max-w-[300px]">{h.purpose}</Td>
                  <Td className="max-w-[260px] text-ink-muted">{h.notes}</Td>
                  <Td className="max-w-[320px]">
                    <StepList steps={usage(h.key)} />
                  </Td>
                  <Td>
                    <UsedBadge n={usage(h.key).length} />
                  </Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Other API Souq products reviewed — not used by this solution">
            <ul className="divide-y divide-surface-line text-xs">
              {UNUSED_BANK_PRODUCTS.map((u) => (
                <li key={u.product} className="flex flex-wrap items-center gap-2 py-2">
                  <XCircle size={14} className="text-ink-faint" />
                  <span className="font-medium">{u.product}</span>
                  <Badge tone="slate">{u.domain}</Badge>
                  <span className="text-ink-muted">{u.reason}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'register' && (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g}>
              <h2 className="mb-2 text-sm font-semibold">{API_GROUP_LABEL[g]}</h2>
              <Table head={['Name', 'Kind', 'Purpose', 'Caller → receiver', 'Direction / type', 'Endpoint / method', 'Used in', 'Status']} minWidth={1300}>
                {API_REGISTER.filter((a) => a.group === g).map((a) => (
                  <tr key={a.key}>
                    <Td className="font-medium">
                      {a.name}
                      {a.notes && <div className="mt-1 text-[11px] font-normal text-ink-muted">{a.notes}</div>}
                    </Td>
                    <Td>
                      <Badge tone={KIND_TONE[a.kind]}>{a.kind}</Badge>
                      {a.vendor && <div className="mt-1 text-[11px] text-ink-muted">{a.vendor}</div>}
                    </Td>
                    <Td className="max-w-[260px]">{a.purpose}</Td>
                    <Td className="max-w-[220px]">
                      {a.caller} → {a.receiver}
                    </Td>
                    <Td>
                      {a.direction}
                      <div className="text-[11px] text-ink-muted">{a.type}</div>
                    </Td>
                    <Td className="max-w-[200px] text-[11px] text-ink-muted">
                      {a.endpoint}
                      <br />
                      {a.method}
                    </Td>
                    <Td>
                      {a.usedIn.join(', ')}
                      <div className="text-[11px] text-ink-faint">{usage(a.key).length} step(s)</div>
                    </Td>
                    <Td>
                      <ClassBadge c={a.status} />
                      <div className="mt-1 text-[10px] text-ink-faint">Simulated</div>
                    </Td>
                  </tr>
                ))}
              </Table>
            </section>
          ))}
        </div>
      )}

      {tab === 'matrix' && (
        <div className="space-y-5">
          {ucs.map((uc) => {
            const steps = TOOL_STEPS.filter((s) => s.useCase === uc && !s.edge && s.apis.length);
            if (!steps.length) return null;
            return (
              <section key={uc}>
                <h2 className="mb-2 text-sm font-semibold">{USE_CASE_LABEL[uc]}</h2>
                <Table head={['Step', 'Bank API / webhook', 'Vendor service', 'Internal platform service', 'Partner-bank feed', 'Status']} minWidth={1150}>
                  {steps.map((s) => {
                    const refs = s.apis.map((k) => API_BY_KEY[k]).filter(Boolean);
                    const cell = (gs: Array<NonNullable<ApiRef['group']>>) => {
                      const x = refs.filter((r) => r.group && gs.includes(r.group));
                      return x.length ? (
                        <ul className="space-y-0.5">
                          {x.map((r) => (
                            <li key={r.key}>{r.product ?? r.name}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      );
                    };
                    return (
                      <tr key={s.key}>
                        <Td className="font-medium">
                          <button type="button" className="text-left hover:text-brand-accent" onClick={() => open(s.key)}>
                            {s.title}
                          </button>
                        </Td>
                        <Td>{cell(['bank_api', 'bank_webhook'])}</Td>
                        <Td>{cell(['vendor'])}</Td>
                        <Td>{cell(['internal'])}</Td>
                        <Td>{cell(['partner_feed'])}</Td>
                        <Td>
                          <div className="flex flex-col gap-1">
                            {s.status.map((c) => (
                              <span key={c} className="text-[11px]">
                                {CLASSIFICATION_LABEL[c]}
                              </span>
                            ))}
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </Table>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StepList({ steps }: { steps: Array<{ key: string; title: string; edge?: boolean }> }) {
  if (!steps.length) return <span className="text-ink-faint">—</span>;
  const item = (s: { key: string; title: string; edge?: boolean }) => (
    <li key={s.key}>
      <StepLink k={s.key} title={s.title} edge={s.edge} />
    </li>
  );
  const main = steps.filter((s) => !s.edge);
  const shown = (main.length ? main : steps).slice(0, 5);
  const rest = steps.filter((s) => !shown.includes(s));
  return (
    <div className="text-[11px]">
      <ul className="space-y-0.5">{shown.map(item)}</ul>
      {rest.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer text-brand-accent">+ {rest.length} more step(s) incl. edge cases</summary>
          <ul className="mt-1 space-y-0.5">{rest.map(item)}</ul>
        </details>
      )}
    </div>
  );
}

function StepLink({ k, title, edge }: { k: string; title: string; edge?: boolean }) {
  const { open } = useToolDrawer();
  return (
    <button type="button" onClick={() => open(k)} className={edge ? 'text-left text-ink-muted hover:text-brand-accent' : 'text-left hover:text-brand-accent'}>
      {title}
    </button>
  );
}

function UsedBadge({ n }: { n: number }) {
  return n ? (
    <Badge tone="green">
      <CheckCircle2 size={11} /> Used · {n} step{n === 1 ? '' : 's'}
    </Badge>
  ) : (
    <Badge tone="red">Not used</Badge>
  );
}
