'use client';

import { useState, type ReactNode } from 'react';
import { BANK_ACCOUNTS, cardForWallet, fmtMoney, formatIban, makeIban, parseMajorInput, txnActions, UNMAPPED_VIBAN, type Command, type UC2Scenario } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, Card, Field, inputCls, SimTag, ToolButton, useToast } from '@wallet/core/ui';
import { useAdmin } from '@/components/session';
import { PageHeader } from '@/components/ui';

const EXT = { id: 'EXT', name: 'Simulated external event', role: 'external' as const, surface: 'system' as const };

export default function SimulatorPage() {
  // Presenter tool: commands need real VIBANs, so it reads the unmasked state but shows IDs only.
  const { rawState: state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const wallets = Object.values(state.wallets);
  const [viban, setViban] = useState(UNMAPPED_VIBAN);
  const [vAmount, setVAmount] = useState('750');
  const [vScenario, setVScenario] = useState<UC2Scenario>('normal');
  const [vCurrency, setVCurrency] = useState('AED');
  const [bAccount, setBAccount] = useState('1140');
  const [bAmount, setBAmount] = useState('-35');
  const [bDesc, setBDesc] = useState('Bank charges — not instructed by the platform');
  const [rWallet, setRWallet] = useState('WAL-100001');
  const [rAmount, setRAmount] = useState('64.00');
  const [pWallet, setPWallet] = useState('WAL-100002');
  const [pAmount, setPAmount] = useState('199.00');
  const [pCountry, setPCountry] = useState('AE');

  const run = (cmd: Command, label: string, actor = EXT) => {
    const r = dispatch(cmd, admin.canAct ? actor : admin.actor);
    toast(r.ok ? `${label}${r.txnId ? ` — ${r.txnId}` : ''}${r.message ? `: ${r.message}` : ''}` : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
    return r;
  };

  const batch = (ids: string[], label: string) => {
    let n = 0;
    for (const t of Object.values(state.transactions)) {
      const a = txnActions(state, t).find((x) => ids.includes(x.id));
      if (!a) continue;
      const r = dispatch(a.build(a.options?.[0]?.value ?? ''), EXT);
      if (r.ok) n += 1;
    }
    toast(`${label}: ${n} transaction(s) processed`, n ? 'success' : 'info');
  };

  return (
    <div>
      <PageHeader title="Simulator" info="about-admin" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title={<span className="flex items-center gap-2">Incoming bank transfer to a VIBAN <SimTag /></span>} actions={<ToolButton k="uc2.edge.unmapped" size="xs" />}>
          <Field label="Target VIBAN">
            <select className={inputCls} value={viban} onChange={(e) => setViban(e.target.value)}>
              <option value={UNMAPPED_VIBAN}>Unmapped VIBAN (no wallet) — {formatIban(UNMAPPED_VIBAN)}</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.viban}>
                  {w.id} · VIBAN {w.vibanStatus}
                </option>
              ))}
            </select>
          </Field>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Field label="Amount">
              <input className={inputCls} value={vAmount} onChange={(e) => setVAmount(e.target.value)} />
            </Field>
            <Field label="Currency">
              <select className={inputCls} value={vCurrency} onChange={(e) => setVCurrency(e.target.value)}>
                <option>AED</option>
                <option>USD</option>
              </select>
            </Field>
            <Field label="Scenario">
              <select className={inputCls} value={vScenario} onChange={(e) => setVScenario(e.target.value as UC2Scenario)}>
                <option value="normal">Normal</option>
                <option value="late">Late notification</option>
                <option value="amount_mismatch">Amount mismatch</option>
                <option value="credit_missing">Wallet credit missing</option>
                <option value="sweep_unconfirmed">Sweep unconfirmed</option>
              </select>
            </Field>
          </div>
          <Button
            className="mt-3"
            disabled={!admin.canAct}
            onClick={() =>
              run(
                {
                  type: 'UC2_INCOMING_CREDIT',
                  viban,
                  amount: parseMajorInput(vAmount) ?? 0,
                  currency: vCurrency,
                  reference: 'Simulator credit',
                  senderName: 'External sender (fictional)',
                  senderIban: makeIban('AE', '404', '0001231231231231'),
                  notificationId: `NTF-SIM-${Date.now().toString(36).toUpperCase()}`,
                  scenario: vScenario,
                },
                'Incoming credit processed',
              )
            }
          >
            Simulate incoming credit
          </Button>
        </Card>

        <Card title={<span className="flex items-center gap-2">Bank-only account record <SimTag /></span>} actions={<ToolButton k="ops.mirror_mismatch" size="xs" />}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Account">
              <select className={inputCls} value={bAccount} onChange={(e) => setBAccount(e.target.value)}>
                {BANK_ACCOUNTS.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Signed amount (− = debit)">
              <input className={inputCls} value={bAmount} onChange={(e) => setBAmount(e.target.value)} />
            </Field>
            <Field label="Description" className="col-span-2">
              <input className={inputCls} value={bDesc} onChange={(e) => setBDesc(e.target.value)} />
            </Field>
          </div>
          <Button
            className="mt-3"
            disabled={!admin.canAct}
            onClick={() => {
              const n = Number(bAmount);
              if (!Number.isFinite(n) || n === 0) return toast('Enter a non-zero amount', 'error');
              run({ type: 'BANK_RECORD_INJECT', account: bAccount, amount: Math.round(n * 100), reference: `BANK-${Date.now().toString(36).toUpperCase()}`, description: bDesc }, 'Bank record added');
            }}
          >
            Add bank record
          </Button>
        </Card>

        <Card title={<span className="flex items-center gap-2">Refund without a matching purchase <SimTag /></span>} actions={<ToolButton k="uc5.edge.refund_no_match" size="xs" />}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Wallet (presumed customer)">
              <select className={inputCls} value={rWallet} onChange={(e) => setRWallet(e.target.value)}>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount">
              <input className={inputCls} value={rAmount} onChange={(e) => setRAmount(e.target.value)} />
            </Field>
          </div>
          <Button
            className="mt-3"
            disabled={!admin.canAct}
            onClick={() => {
              const r = run({ type: 'UC5_REFUND_REQUEST', walletId: rWallet, amount: parseMajorInput(rAmount) ?? 0, merchant: 'Unknown merchant (no match)', scenario: 'no_match' }, 'Refund line created');
              if (r.ok && r.txnId) {
                dispatch({ type: 'UC5_REFUND_MERCHANT', txnId: r.txnId }, EXT);
                dispatch({ type: 'UC5_REFUND_FILE', txnId: r.txnId }, EXT);
              }
            }}
          >
            Ingest refund file line (no match)
          </Button>
        </Card>

        <Card title={<span className="flex items-center gap-2">Card authorization for any customer <SimTag /></span>} actions={<ToolButton k="uc5.auth" size="xs" />}>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Wallet">
              <select className={inputCls} value={pWallet} onChange={(e) => setPWallet(e.target.value)}>
                {wallets.filter((w) => cardForWallet(state, w.id)).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount (AED)">
              <input className={inputCls} value={pAmount} onChange={(e) => setPAmount(e.target.value)} />
            </Field>
            <Field label="Merchant country">
              <select className={inputCls} value={pCountry} onChange={(e) => setPCountry(e.target.value)}>
                <option value="AE">AE (domestic)</option>
                <option value="GB">GB (international)</option>
              </select>
            </Field>
          </div>
          <Button
            className="mt-3"
            disabled={!admin.canAct}
            onClick={() => {
              const card = cardForWallet(state, pWallet);
              if (!card) return;
              const amt = parseMajorInput(pAmount) ?? 0;
              run(
                { type: 'UC5_AUTHORIZE', walletId: pWallet, cardId: card.id, merchant: pCountry === 'AE' ? 'Souk Corner Store' : 'Harbour Market, London', merchantCountry: pCountry, mcc: '5411', channel: 'in_store', originalAmount: amt, originalCurrency: pCountry === 'AE' ? 'AED' : 'GBP', amount: amt, scenario: 'approved', authId: `AUTH-SIM-${Date.now().toString(36).toUpperCase()}` },
                'Authorization processed',
              );
            }}
          >
            Simulate authorization
          </Button>
        </Card>

        <Card title={<span className="flex items-center gap-2">Card servicing — issuer processor events <SimTag /></span>} className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {Object.values(state.cards)
              .filter((c) => c.physical && ['ordered', 'dispatched'].includes(c.physical.status))
              .map((c) => (
                <Batch key={c.id} onClick={() => run({ type: 'CARD_PHYSICAL_STATUS', cardId: c.id, status: c.physical!.status === 'ordered' ? 'dispatched' : 'delivered' }, 'Card status updated')} tool="card.physical_status" disabled={!admin.canAct}>
                  {c.id} · physical card {c.physical!.status === 'ordered' ? 'dispatched' : 'delivered'}
                </Batch>
              ))}
            {Object.values(state.disputes)
              .filter((d) => d.status === 'chargeback_raised')
              .flatMap((d) => [
                <Batch key={`${d.id}-w`} onClick={() => run({ type: 'DISPUTE_OUTCOME', disputeId: d.id, outcome: 'won' }, 'Chargeback won')} tool="card.dispute_outcome" disabled={!admin.canAct}>
                  {d.id} · chargeback won (needs settled purchase)
                </Batch>,
                <Batch key={`${d.id}-l`} onClick={() => run({ type: 'DISPUTE_OUTCOME', disputeId: d.id, outcome: 'lost' }, 'Chargeback lost')} tool="card.dispute_outcome" disabled={!admin.canAct}>
                  {d.id} · chargeback lost
                </Batch>,
              ])}
            {!Object.values(state.cards).some((c) => c.physical && ['ordered', 'dispatched'].includes(c.physical.status)) && !Object.values(state.disputes).some((d) => d.status === 'chargeback_raised') && <p className="text-sm text-ink-muted">No card deliveries or chargebacks waiting.</p>}
          </div>
        </Card>

        <Card title={<span className="flex items-center gap-2">Batch settlement events <SimTag /></span>} actions={<ToolButton k="adm.settlements" size="xs" />} className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Batch onClick={() => batch(['uc1-settle'], 'Acquirer T+1 settlement')} tool="uc1.settle" disabled={!admin.canAct}>
              Acquirer T+1 settlement for all due top-ups
            </Batch>
            <Batch onClick={() => batch(['uc3-refill'], 'UC3 T+1 refill')} tool="uc3.refill" disabled={!admin.canAct}>
              Safeguard → Pre-fund T+1 refills
            </Batch>
            <Batch onClick={() => batch(['uc5-t1'], 'Visa T+1 settlement')} tool="uc5.visa_settle" disabled={!admin.canAct}>
              Visa T+1 settlement for all authorized purchases
            </Batch>
            <Batch onClick={() => batch(['uc5-t2'], 'T+2 settlement file')} tool="uc5.file" disabled={!admin.canAct}>
              Process T+2 settlement file (all held purchases)
            </Batch>
            <Batch onClick={() => batch(['uc5-route'], 'Routing after T+2')} tool="uc5.route" disabled={!admin.canAct}>
              Route settled purchases (FAB / international)
            </Batch>
            <Batch onClick={() => run({ type: 'UC5_VISA_FEES', period: 'Simulated period', amount: 185000 }, 'Visa fees posted')} tool="uc5.visa_fees" disabled={!admin.canAct}>
              Debit Operational with Visa fees ({fmtMoney(185000)})
            </Batch>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Batch({ children, onClick, tool, disabled }: { children: ReactNode; onClick: () => void; tool: string; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-surface-line p-2">
      <Button size="sm" variant="secondary" className="flex-1 justify-start text-left" onClick={onClick} disabled={disabled}>
        {children}
      </Button>
      <ToolButton k={tool} size="xs" />
    </div>
  );
}
