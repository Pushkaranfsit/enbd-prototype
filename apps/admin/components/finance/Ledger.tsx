'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { accountName, CHART, fmtAmount, fmtDateTime, fmtMoney, JOURNAL_TEMPLATES, rawBal, trialBalance, type Journal } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, Card, HoldTable, Mono, PendingTable, Tabs, ToolButton } from '@wallet/core/ui';
import { FilterInput, FilterSelect, Table, Td, TxLink } from '@/components/ui';

type Tab = 'journals' | 'holds' | 'balances' | 'templates';

function LedgerInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { state } = useDemo();
  const [tab, setTab] = useState<Tab>((sp.get('view') as Tab) ?? 'journals');
  const [txn, setTxn] = useState(sp.get('txn') ?? '');
  const [acct, setAcct] = useState(sp.get('account') ?? 'all');
  const [type, setType] = useState('all');
  const [awaitingOnly, setAwaitingOnly] = useState(false);
  const journals = [...state.journals]
    .filter((j) => (txn ? (j.txnId ?? j.ref).toLowerCase().includes(txn.toLowerCase()) || j.id.toLowerCase().includes(txn.toLowerCase()) : true))
    .filter((j) => (acct === 'all' ? true : j.lines.some((l) => l.account === acct)))
    .filter((j) => (type === 'all' ? true : j.type === type))
    .filter((j) => (awaitingOnly ? j.awaiting : true))
    .reverse();
  const allBalanced = state.journals.every((j) => j.lines.reduce((s, l) => s + l.debit - l.credit, 0) === 0);
  const tb = trialBalance(state);
  const groups: Array<{ title: string; codes: string[] }> = [
    { title: 'Bank mirror accounts (all eight client accounts)', codes: ['1100', '1110', '1120', '1130', '1140', '1150', '1160', '1170'] },
    { title: 'Receivables', codes: ['1200', '1210'] },
    { title: 'Customer wallet liabilities', codes: ['2100'] },
    { title: 'Clearing, in-transit, pending and suspense', codes: ['2105', '2110', '2120', '2130', '2300', '2400'] },
    { title: 'Payables', codes: ['2200', '2500'] },
    { title: 'Income and expenses', codes: ['4100', '4200', '5100', '5200', '5300', '5900'] },
    { title: 'Simulation equity', codes: ['3000'] },
  ];
  const foreign = Object.entries(state.acct).filter(([k, v]) => k.includes('@') && !k.includes(':') && v !== 0);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <span className="flex-1">Wallet platform ledger — double-entry, append-only; corrections only by reversal or adjustment. Account codes are proposed (not client-confirmed).</span>
        <Badge tone={allBalanced ? 'green' : 'red'}>{allBalanced ? `All ${state.journals.length} journals balance by currency` : 'Unbalanced journal detected'}</Badge>
      </div>
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'journals', label: 'Posted journals' },
          { id: 'holds', label: 'Holds & pending records' },
          { id: 'balances', label: 'Account balances' },
          { id: 'templates', label: 'Journal templates' },
        ]}
      />
      {tab === 'journals' && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
            <FilterInput label="Transaction / journal / reference" value={txn} onChange={setTxn} placeholder="TXN-…" />
            <FilterSelect label="Account" value={acct} onChange={setAcct} options={[{ value: 'all', label: 'All accounts' }, ...CHART.map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))]} />
            <FilterSelect
              label="Posting type"
              value={type}
              onChange={setType}
              options={[
                { value: 'all', label: 'All' },
                { value: 'standard', label: 'Posted' },
                { value: 'reversal', label: 'Reversal' },
                { value: 'adjustment', label: 'Adjustment' },
                { value: 'opening', label: 'Opening' },
              ]}
            />
            <label className="flex items-end gap-2 pb-2 text-xs">
              <input type="checkbox" checked={awaitingOnly} onChange={(e) => setAwaitingOnly(e.target.checked)} /> Awaiting client confirmation only
            </label>
          </div>
          <p className="mb-2 text-xs text-ink-muted">{journals.length} journal(s)</p>
          <LedgerTable journals={journals.slice(0, 300)} onTxn={(id) => router.push(`/investigate?id=${id}`)} />
          {journals.length > 300 && <p className="mt-2 text-xs text-ink-muted">Showing the latest 300 journals.</p>}
        </>
      )}
      {tab === 'holds' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Holds (memo — reduce available balance, not posted)" actions={<ToolButton k="uc5.auth" size="xs" />}>
            <HoldTable holds={[...state.holds].reverse()} />
            {!state.holds.length && <p className="text-sm text-ink-muted">No holds.</p>}
          </Card>
          <Card title="Pending records (awaiting bank confirmation — not posted)" actions={<ToolButton k="ops.bank_unconfirmed" size="xs" />}>
            <PendingTable items={[...state.pending].filter((p) => p.status === 'awaiting_confirmation').reverse()} />
            {!state.pending.some((p) => p.status === 'awaiting_confirmation') && <p className="text-sm text-ink-muted">No pending records.</p>}
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-ink-muted">Converted pending records ({state.pending.filter((p) => p.status !== 'awaiting_confirmation').length})</summary>
              <div className="mt-2">
                <PendingTable items={[...state.pending].filter((p) => p.status !== 'awaiting_confirmation').reverse().slice(0, 50)} />
              </div>
            </details>
          </Card>
        </div>
      )}
      {tab === 'balances' && (
        <div className="space-y-4">
          {groups.map((g) => (
            <Card key={g.title} title={g.title}>
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] uppercase text-ink-faint">
                  <tr>
                    <th className="py-1.5">Account</th>
                    <th className="py-1.5 text-right">Total debits</th>
                    <th className="py-1.5 text-right">Total credits</th>
                    <th className="py-1.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-line">
                  {g.codes.map((code) => {
                    const r = tb.find((x) => x.code === code)!;
                    return (
                      <tr key={code}>
                        <td className="py-1.5">
                          <button
                            type="button"
                            className="text-left hover:underline"
                            onClick={() => {
                              setAcct(code);
                              setTab('journals');
                            }}
                          >
                            <Mono>{code}</Mono> {r.name}
                          </button>
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{fmtAmount(r.debit)}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtAmount(r.credit)}</td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{fmtMoney(r.balance)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {g.codes.includes('2100') && (
                <div className="mt-2 border-t border-surface-line pt-2 text-xs">
                  <div className="mb-1 font-medium text-ink-muted">Wallet sub-ledgers</div>
                  {Object.keys(state.wallets).map((w) => (
                    <div key={w} className="flex justify-between">
                      <Mono>{w}</Mono>
                      <span className="tabular-nums">{fmtMoney(-rawBal(state, '2100', w))}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
          {foreign.length > 0 && (
            <Card title="Foreign-currency balances (kept separate by currency)">
              <ul className="text-xs">
                {foreign.map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span>
                      {k.split('@')[0]} {accountName(k.split('@')[0])}
                    </span>
                    <span className="tabular-nums">
                      {k.split('@')[1]} {fmtAmount(Math.abs(v))} {v > 0 ? 'Dr' : 'Cr'}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
      {tab === 'templates' && (
        <Table head={['Use case', 'Step', 'Debit', 'Credit', 'Bank movement?', 'Status', '']} minWidth={980}>
          {JOURNAL_TEMPLATES.map((t, i) => (
            <tr key={i} className={t.awaiting ? 'bg-amber-50/40' : ''}>
              <Td>{t.useCase}</Td>
              <Td className="font-medium">{t.step}</Td>
              <Td>{t.debit}</Td>
              <Td>{t.credit}</Td>
              <Td>{t.bank}</Td>
              <Td>{t.awaiting ? <AwaitingTag compact /> : <Badge tone="green">Aligned to client flow</Badge>}</Td>
              <Td>
                <ToolButton k={t.toolKey} size="xs" />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

function LedgerTable({ journals, onTxn }: { journals: Journal[]; onTxn: (id: string) => void }) {
  return (
    <Table head={['Transaction', 'Journal', 'Account', 'Debit', 'Credit', 'Ccy', 'Posting time', 'Original reference', 'Reversal / adjustment ref', 'Posting status']} minWidth={1250}>
      {journals.map((j) =>
        j.lines.map((l, i) => (
          <tr key={`${j.id}-${i}`} className={i === 0 ? 'border-t-2 border-surface-line' : ''}>
            <Td>{i === 0 && (j.txnId ? <TxLink id={j.txnId} /> : <span className="text-ink-faint">—</span>)}</Td>
            <Td>
              {i === 0 && (
                <>
                  <Mono>{j.id}</Mono>
                  <div className="max-w-[220px] text-[11px] text-ink-muted">{j.description}</div>
                </>
              )}
            </Td>
            <Td>
              <span className={l.credit ? 'pl-4' : ''}>
                <Mono>{l.account}</Mono> {accountName(l.account)}
                {l.sub ? <span className="text-ink-muted"> · {l.sub}</span> : null}
              </span>
            </Td>
            <Td className="text-right tabular-nums">{l.debit ? fmtAmount(l.debit) : ''}</Td>
            <Td className="text-right tabular-nums">{l.credit ? fmtAmount(l.credit) : ''}</Td>
            <Td>{j.currency}</Td>
            <Td className="whitespace-nowrap text-ink-muted">{i === 0 && fmtDateTime(j.postedAt)}</Td>
            <Td>{i === 0 && <Mono>{j.ref}</Mono>}</Td>
            <Td>{i === 0 && (j.reversalOf ? <Mono>↺ {j.reversalOf}</Mono> : j.adjustmentRef ? <Mono>✎ {j.adjustmentRef}</Mono> : '—')}</Td>
            <Td>
              {i === 0 && (
                <div className="flex flex-col items-start gap-1">
                  <Badge tone={j.type === 'reversal' ? 'violet' : j.type === 'adjustment' ? 'blue' : j.type === 'opening' ? 'slate' : 'green'}>Posted{j.type !== 'standard' ? ` · ${j.type}` : ''}</Badge>
                  {j.bankMovementId && <span className="text-[10px] text-ink-faint">bank-confirmed</span>}
                  {j.awaiting && <AwaitingTag compact />}
                </div>
              )}
            </Td>
          </tr>
        )),
      )}
    </Table>
  );
}

export function LedgerView() {
  return <LedgerInner />;
}
