'use client';

import type { ReactNode } from 'react';
import { addDays, allTransactions, domesticSettlementBank, fmtMoney, movementFor, txnActions, type Command, type Transaction } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, StatusBadge, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { Panel, Table, Td, TxLink } from '@/components/ui';

export function SettlementsView() {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const txns = allTransactions(state);
  const acquirer = txns.filter((t) => t.kind === 'card_topup' && ['completed', 'needs_investigation'].includes(t.status));
  const visa = txns.filter((t) => t.kind === 'visa_purchase' && ['authorized', 'settled', 'completed', 'unknown'].includes(t.status));
  const refunds = txns.filter((t) => t.kind === 'visa_refund');
  const refills = txns.filter((t) => t.kind === 'external_transfer' && movementFor(state, t.id, 'uc3.prefund')?.status === 'confirmed');
  const run = (cmd: Command, label: string) => {
    const r = dispatch(cmd, { ...admin.actor, name: `${admin.actor.name} (simulated external event)` });
    toast(r.ok ? (r.message ?? label) : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
  };
  const quick = (t: Transaction, ids: string[]) => {
    const a = txnActions(state, t).find((x) => ids.includes(x.id));
    if (!a) return <span className="text-[11px] text-ink-faint">—</span>;
    return (
      <span className="flex items-center gap-1">
        <Button size="sm" variant="secondary" disabled={!admin.can('jobs.run')} onClick={() => run(a.build(a.options?.[0]?.value ?? ''), a.label)}>
          {a.label.replace('Simulate ', '')}
        </Button>
        <ToolButton k={a.toolKey} txnId={t.id} size="xs" />
      </span>
    );
  };
  return (
    <div>

      <Section id="acquirer" title="UC1 — acquirer settlement into Collection (T+1)" count={acquirer.length} tool="uc1.settle">
        <Table
          stickyHeader
          head={[
            'Top-up',
            { label: 'Amount', align: 'right' },
            'T',
            'Expected T+1',
            { label: 'Expected net (illustrative MDR)', align: 'right' },
            'Settlement',
            'Next step',
          ]}
          minWidth={1000}
        >
          {acquirer.map((t) => (
            <tr key={t.id} className="hover:bg-slate-50/80">
              <Td>
                <TxLink id={t.id} />
              </Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(t.amount)}</Td>
              <Td className="whitespace-nowrap">{t.businessDate}</Td>
              <Td className="whitespace-nowrap">{addDays(t.businessDate, 1)}</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(Number(t.meta.expectedNet ?? 0))}</Td>
              <Td className="whitespace-nowrap">
                <Badge tone={t.settlement.code === 'settled' ? 'green' : t.settlement.code === 'overdue' ? 'red' : t.settlement.code === 'partial' ? 'orange' : 'amber'}>{t.settlement.label}</Badge>
              </Td>
              <Td>{quick(t, ['uc1-settle'])}</Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section id="visa" title="UC5 — Visa settlement (T+1), settlement file (T+2) and routing" count={visa.length} tool="uc5.file">
        <Table
          stickyHeader
          head={['Purchase', { label: 'Amount', align: 'right' }, 'Route', 'T', 'T+1', 'T+2', 'Status', 'Settlement', 'Next step']}
          minWidth={1150}
        >
          {visa.map((t) => (
            <tr key={t.id} className="hover:bg-slate-50/80">
              <Td>
                <TxLink id={t.id} />
                <div className="text-[11px] text-ink-muted">{t.title}</div>
              </Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(t.amount)}</Td>
              <Td className="whitespace-nowrap">
                <Badge tone="blue">{t.meta.region === 'domestic' ? `Domestic → ${domesticSettlementBank.short}` : 'International → 1170'}</Badge>
              </Td>
              <Td className="whitespace-nowrap">{t.businessDate}</Td>
              <Td className="whitespace-nowrap">{addDays(t.businessDate, 1)}</Td>
              <Td className="whitespace-nowrap">{addDays(t.businessDate, 2)}</Td>
              <Td className="whitespace-nowrap">
                <StatusBadge status={t.status} />
              </Td>
              <Td className="max-w-[200px] text-[11px]">{t.settlement.label}</Td>
              <Td>{quick(t, ['uc5-t1', 'uc5-t2', 'uc5-route'])}</Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section id="refunds" title="UC5 — refunds" count={refunds.length} tool="uc5r.file">
        <Table
          stickyHeader
          head={['Refund', { label: 'Amount', align: 'right' }, 'Route', 'Original purchase', 'Status', 'Customer sees', 'Next step']}
          minWidth={1000}
        >
          {refunds.map((t) => (
            <tr key={t.id} className="hover:bg-slate-50/80">
              <Td>
                <TxLink id={t.id} />
              </Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(t.amount)}</Td>
              <Td className="whitespace-nowrap">{String(t.meta.region)}</Td>
              <Td className="whitespace-nowrap">{t.meta.purchaseTxnId ? <TxLink id={String(t.meta.purchaseTxnId)} /> : <Badge tone="red">No match</Badge>}</Td>
              <Td className="whitespace-nowrap">
                <StatusBadge status={t.status} />
              </Td>
              <Td>{t.customerStatus}</Td>
              <Td>{quick(t, ['uc5r-merchant', 'uc5r-file', 'uc5r-land'])}</Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section id="refills" title="UC3 — Safeguard → Pre-fund refill (T+1)" count={refills.length} tool="uc3.refill">
        <Table
          stickyHeader
          head={['Transfer', { label: 'Value + fee', align: 'right' }, 'T', 'Refill due', 'Pre-fund debit', 'Refill', 'Next step']}
          minWidth={900}
        >
          {refills.map((t) => {
            const refill = movementFor(state, t.id, 'uc3.refill');
            return (
              <tr key={t.id} className="hover:bg-slate-50/80">
                <Td>
                  <TxLink id={t.id} />
                </Td>
                <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(t.amount + t.fee)}</Td>
                <Td className="whitespace-nowrap">{t.businessDate}</Td>
                <Td className="whitespace-nowrap">{addDays(t.businessDate, 1)}</Td>
                <Td className="whitespace-nowrap">
                  <Badge tone="green">Confirmed</Badge>
                </Td>
                <Td className="whitespace-nowrap">{refill ? <Badge tone="green">Refilled</Badge> : <Badge tone="amber">Due</Badge>}</Td>
                <Td>{quick(t, ['uc3-refill'])}</Td>
              </tr>
            );
          })}
        </Table>
      </Section>

      <Panel className="mt-6 h-auto" title="UC5 — Visa fees (monthly / quarterly)" actions={<ToolButton k="uc5.visa_fees" size="xs" />}>
        <p className="mb-3 text-sm text-ink-muted">Debit Operational with Visa fees (illustrative amount).</p>
        <Button size="sm" disabled={!admin.can('jobs.run')} onClick={() => run({ type: 'UC5_VISA_FEES', period: `${new Date().toLocaleString('en-GB', { month: 'long', year: 'numeric' })}`, amount: 185000 }, 'Visa fees posted')}>
          Post this month’s Visa fees (AED 1,850.00 illustrative)
        </Button>
      </Panel>
    </div>
  );
}

function Section({ id, title, count, tool, children }: { id: string; title: string; count?: number; tool: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-6 scroll-mt-24">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {count !== undefined && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">{count}</span>}
        <ToolButton k={tool} size="xs" />
      </div>
      {children}
    </section>
  );
}
