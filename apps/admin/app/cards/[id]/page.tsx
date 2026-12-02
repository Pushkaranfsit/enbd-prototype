'use client';

import { Ban, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { BLOCK_REASON_LABEL, cardSpend, DISPUTE_REASON_LABEL, DISPUTE_STATUS_LABEL, fmtDateTime, fmtMoney, TOKEN_WALLET_LABEL, type CardBlockReason } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, cx, inputCls, Modal, StatusBadge, useToast } from '@wallet/core/ui';
import { RecordGate } from '@/components/records';
import { useAdmin } from '@/components/session';
import { PageHeader, Stat, Table, Td, TxLink } from '@/components/ui';

export default function CardRecordPage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useDemo();
  const c = state.cards[decodeURIComponent(id)];
  if (!c) return <p className="text-sm text-ink-muted">No card with that ID.</p>;
  const w = state.wallets[c.walletId];
  return (
    <RecordGate id={c.id} kind="Card" related={[c.walletId, w?.customerId]}>
      <CardRecord cardId={c.id} />
    </RecordGate>
  );
}

function CardRecord({ cardId }: { cardId: string }) {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [blockOpen, setBlockOpen] = useState(false);
  const [reason, setReason] = useState<CardBlockReason>('lost');
  const c = state.cards[cardId];
  const spent = cardSpend(state, c.walletId, new Date().toISOString().slice(0, 10));
  const auths = Object.values(state.transactions)
    .filter((t) => t.kind === 'visa_purchase' && t.meta.cardId === c.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12);
  const disputes = Object.values(state.disputes).filter((d) => d.cardId === c.id);
  const canBlock = admin.can('card.service') && c.status !== 'blocked';
  const statusTone = c.status === 'active' ? 'green' : c.status === 'frozen' ? 'amber' : 'red';
  const on = (v: boolean) => <Badge tone={v ? 'green' : 'slate'}>{v ? 'On' : 'Off'}</Badge>;

  return (
    <div>
      <PageHeader
        title={
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="truncate">Visa •••• {c.last4}</span> <Badge tone={statusTone}>{c.status}</Badge>
          </span>
        }
        parent={{ label: 'Investigate', href: '/investigate' }}
        subtitle={
          <span className="font-mono">
            {c.id} · wallet <TxLink id={c.walletId} />
          </span>
        }
        info="cards"
        actions={
          <>
            {canBlock && (
              <Button size="sm" variant="danger" onClick={() => setBlockOpen(true)} data-testid="admin-block-card">
                <Ban size={13} /> Block card
              </Button>
            )}
            <Button size="sm" variant="secondary" disabled title="Issuer processor portal — to be confirmed">
              <ExternalLink size={13} /> Processor portal
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Status" value={c.status === 'blocked' ? `Blocked${c.blockReason ? ` · ${BLOCK_REASON_LABEL[c.blockReason]}` : ''}` : c.status === 'frozen' ? 'Frozen by customer' : 'Active'} tone={c.status === 'active' ? 'good' : c.status === 'frozen' ? 'warn' : 'bad'} />
        <Stat label="Form" value={c.physical ? `Virtual + physical (${c.physical.status})` : 'Virtual'} />
        <Stat label="PIN" value={c.pinSet ? 'Set' : 'Not set'} hint={c.pinChangedAt ? `Changed ${fmtDateTime(c.pinChangedAt)}` : 'PIN is held by the issuer processor'} tone={c.pinSet ? 'good' : 'warn'} />
        <Stat label="Phone wallets" value={c.tokens.length ? c.tokens.map((t) => TOKEN_WALLET_LABEL[t.wallet]).join(', ') : 'None'} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Controls (set by the customer)">
          <dl className="space-y-2 text-sm">
            {(
              [
                ['Online payments', c.controls.online],
                ['Payments abroad', c.controls.international],
                ['Contactless', c.controls.contactless],
                ['ATM withdrawals', c.controls.atm],
              ] as Array<[string, boolean]>
            ).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between">
                <dt className="text-ink-muted">{k}</dt>
                <dd>{on(v)}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card title="Limits and usage">
          <dl className="space-y-2 text-sm">
            <Row k="Per transaction" v={fmtMoney(state.config.cardLimitPerTxn)} />
            <Row k="Today" v={`${fmtMoney(spent.day)} / ${fmtMoney(state.config.cardLimitDaily)}`} />
            <Row k="This month" v={`${fmtMoney(spent.month)} / ${fmtMoney(state.config.cardLimitMonthly)}`} />
          </dl>
        </Card>
        <Card title="Physical card">
          {c.physical ? (
            <dl className="space-y-2 text-sm">
              <Row k="Order" v={<span className="font-mono text-xs">{c.physical.ref}</span>} />
              <Row k="Status" v={<Badge tone={c.physical.status === 'activated' ? 'green' : 'amber'}>{c.physical.status}</Badge>} />
              <Row k="Ordered" v={fmtDateTime(c.physical.orderedAt)} />
              <Row k="Fee" v={fmtMoney(c.physical.fee)} />
              <Row k="Deliver to" v={c.physical.deliverTo} />
            </dl>
          ) : (
            <p className="text-sm text-ink-muted">Not ordered.</p>
          )}
          {(c.replacesId || c.replacedById) && (
            <p className="mt-3 text-xs text-ink-muted">
              {c.replacesId && (
                <>
                  Replaces <Link className="font-mono text-brand-accent" href={`/cards/${c.replacesId}`}>{c.replacesId}</Link>.{' '}
                </>
              )}
              {c.replacedById && (
                <>
                  Replaced by <Link className="font-mono text-brand-accent" href={`/cards/${c.replacedById}`}>{c.replacedById}</Link>.
                </>
              )}
            </p>
          )}
        </Card>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-semibold">Recent authorizations</h2>
      <Table head={['Transaction', 'Date', 'Merchant / ATM', 'Channel', 'Amount', 'Outcome', 'Reason']} minWidth={900}>
        {auths.map((t) => (
          <tr key={t.id}>
            <Td>
              <TxLink id={t.id} />
            </Td>
            <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(t.createdAt)}</Td>
            <Td>{String(t.meta.merchant)}</Td>
            <Td>{String(t.meta.channel).replace('_', ' ')}{t.meta.tokenWallet ? ` · ${t.meta.tokenWallet}` : ''}</Td>
            <Td className="whitespace-nowrap tabular-nums">{fmtMoney(t.amount)}</Td>
            <Td>
              <StatusBadge status={t.status} />
            </Td>
            <Td className="max-w-[260px] text-ink-muted">{t.status === 'declined' ? (t.history.at(-1)?.note ?? '') : ''}</Td>
          </tr>
        ))}
      </Table>
      {!auths.length && <p className="mt-2 text-sm text-ink-muted">No card payments yet.</p>}

      {disputes.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold">Disputes</h2>
          <Table head={['Dispute', 'Transaction', 'Reason', 'Raised', 'Status', '']} minWidth={760}>
            {disputes.map((d) => (
              <tr key={d.id}>
                <Td className="font-mono">{d.id}</Td>
                <Td>
                  <TxLink id={d.txnId} />
                </Td>
                <Td>{DISPUTE_REASON_LABEL[d.reason]}</Td>
                <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(d.raisedAt)}</Td>
                <Td>
                  <Badge tone={d.status === 'won' ? 'green' : d.status === 'declined' || d.status === 'lost' ? 'slate' : 'amber'}>{DISPUTE_STATUS_LABEL[d.status]}</Badge>
                </Td>
                <Td>
                  {d.exceptionId && (
                    <Link href={`/exceptions/${d.exceptionId}`} className="text-xs font-medium text-brand-accent">
                      Review
                    </Link>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        </>
      )}

      <Modal
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        title="Block card for the customer"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBlockOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="admin-block-confirm"
              onClick={() => {
                const r = dispatch({ type: 'CARD_BLOCK', cardId: c.id, reason, replace: false, byStaff: true }, admin.actor);
                toast(r.ok ? 'Card blocked' : (r.message ?? 'Not permitted'), r.ok ? 'success' : 'error');
                setBlockOpen(false);
              }}
            >
              Block card
            </Button>
          </>
        }
      >
        <label className="block text-sm">
          Reason
          <select className={cx(inputCls, 'mt-1')} value={reason} onChange={(e) => setReason(e.target.value as CardBlockReason)}>
            {(Object.keys(BLOCK_REASON_LABEL) as CardBlockReason[]).map((k) => (
              <option key={k} value={k}>
                {BLOCK_REASON_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-2 text-xs text-ink-muted">Permanent. The customer can get a replacement in the app.</p>
      </Modal>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-ink-muted">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}
