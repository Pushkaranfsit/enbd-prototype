'use client';

import { QrCode, ScanLine } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { fmtMoney, parseMajorInput, validateP2P, type UC6Scenario } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, cx, inputCls, useToast } from '@wallet/core/ui';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { AmountInput, ListItem, newIdemKey, Result, Row, Screen, Section, Sheet } from '@/components/ui';

type Step = 'recipient' | 'amount' | 'review' | 'result';
const digits = (s: string) => s.replace(/\D/g, '').slice(-9);
const initials = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');

export default function SendToWalletPage() {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const { outcomes } = useOutcomes();
  const toast = useToast();
  const [step, setStep] = useState<Step>('recipient');
  const [query, setQuery] = useState('');
  const [toId, setToId] = useState('');
  const [via, setVia] = useState<'mobile' | 'qr'>('mobile');
  const [scan, setScan] = useState(false);
  const [amount, setAmount] = useState('100');
  const [note, setNote] = useState('');
  const [idem, setIdem] = useState(() => newIdemKey('P2P'));
  const [txnId, setTxnId] = useState<string | null>(null);
  const w = session.wallet;
  if (!w) return null;
  const contacts = Object.values(state.wallets)
    .filter((x) => x.id !== w.id)
    .map((x) => ({ w: x, c: state.customers[x.customerId] }))
    .filter((x) => x.c);
  const minor = parseMajorInput(amount) ?? 0;
  const now = new Date().toISOString();
  const q = query.trim();
  const byMobile = q.replace(/\D/g, '').length >= 9 ? contacts.find((x) => digits(x.c.mobile) === digits(q)) : undefined;
  const typedId = /^WAL-/i.test(q) ? q.toUpperCase() : '';
  const filtered = q && !byMobile && !typedId ? contacts.filter((x) => x.c.name.toLowerCase().includes(q.toLowerCase())) : contacts;
  const recipient = state.wallets[toId];
  const recName = recipient ? state.customers[recipient.customerId]?.name : undefined;
  const recIssues = toId ? validateP2P(state, w.id, toId, 1, now).filter((i) => ['uc6.edge.invalid_recipient', 'uc6.edge.cannot_receive'].includes(i.toolKey)) : [];
  const amtIssues = toId ? validateP2P(state, w.id, toId, minor, now).filter((i) => !['uc6.edge.invalid_recipient', 'uc6.edge.cannot_receive'].includes(i.toolKey)) : [];
  const txn = txnId ? state.transactions[txnId] : undefined;

  const pick = (id: string, how: 'mobile' | 'qr') => {
    setToId(id);
    setVia(how);
    const issues = validateP2P(state, w.id, id, 1, now).filter((i) => ['uc6.edge.invalid_recipient', 'uc6.edge.cannot_receive'].includes(i.toolKey));
    if (issues.length) toast(issues[0].message, 'error');
    else setStep('amount');
  };

  const send = () => {
    const dup = outcomes.uc6 === 'duplicate';
    const cmd = { type: 'UC6_P2P' as const, fromWalletId: w.id, toWalletId: toId, amount: minor, note, scenario: (dup ? 'success' : outcomes.uc6) as UC6Scenario, idempotencyKey: idem, via };
    const r = dispatch(cmd, session.customerActor);
    if (dup) {
      const r2 = dispatch(cmd, session.customerActor);
      if (r2.duplicate) toast('Second tap ignored — sent once.', 'info');
    }
    if (!r.ok) return toast(r.message ?? 'Transfer not sent', 'error');
    setTxnId(r.txnId ?? null);
    setStep('result');
  };

  return (
    <Screen title="Send to a wallet" back={step === 'recipient' ? '/send' : undefined} info="send-wallet">
      {step === 'recipient' && (
        <>
          <div className="flex gap-2">
            <input className={cx(inputCls, 'h-12 flex-1')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or mobile number" aria-label="Recipient" data-testid="p2p-to" />
            <button type="button" onClick={() => setScan(true)} aria-label="Scan QR code" className="flex h-12 w-12 items-center justify-center rounded-lg bg-brand text-white" data-testid="p2p-scan">
              <ScanLine size={22} />
            </button>
          </div>
          {(byMobile || typedId) && (
            <Button size="lg" className="w-full rounded-xl" onClick={() => pick(byMobile?.w.id ?? typedId, 'mobile')} data-testid="p2p-continue">
              Continue{byMobile ? ` to ${byMobile.c.name}` : ''}
            </Button>
          )}
          {q.replace(/\D/g, '').length >= 9 && !byMobile && !typedId && <p className="text-center text-xs text-ink-muted">No wallet found for this number. Invite them to download the app.</p>}
          <Section title="Contacts" className="!py-2">
            <div className="divide-y divide-surface-line">
              {filtered.map(({ w: x, c }) => (
                <ListItem key={x.id} testid={`p2p-${x.id}`} onClick={() => pick(x.id, 'mobile')} icon={<span className="text-xs font-semibold">{initials(c.name)}</span>} label={c.name} sub={`${c.mobile.slice(0, 7)} ••• ${c.mobile.slice(-4)}`} />
              ))}
            </div>
          </Section>
        </>
      )}

      {step === 'amount' && (
        <>
          <Section>
            <div className="text-center text-sm text-ink-muted">
              To <span className="font-medium text-ink">{recName}</span>
            </div>
            <AmountInput value={amount} onChange={setAmount} autoFocus />
            <input className={cx(inputCls, 'mt-1')} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" aria-label="Note" />
            {amtIssues.length > 0 && <p className="mt-2 text-center text-xs text-rose-700">{amtIssues[0].message}</p>}
          </Section>
          <Button size="lg" className="w-full rounded-xl" disabled={amtIssues.length > 0 || minor <= 0} onClick={() => setStep('review')} data-testid="p2p-review">
            Continue
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('recipient')}>
            Back
          </Button>
        </>
      )}

      {step === 'review' && (
        <>
          <Section>
            <dl className="divide-y divide-surface-line">
              <Row k="To" v={recName} />
              <Row k="Amount" v={fmtMoney(minor)} />
              <Row k="Fee" v={fmtMoney(state.config.p2pFee)} />
              {note && <Row k="Note" v={note} />}
            </dl>
          </Section>
          <Button size="lg" className="w-full rounded-xl" onClick={send} data-testid="p2p-send">
            Send {fmtMoney(minor)}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('amount')}>
            Back
          </Button>
        </>
      )}

      {step === 'result' && txn && (
        <>
          <Result
            tone={txn.status === 'completed' ? 'good' : txn.status === 'failed' || txn.status === 'declined' ? 'bad' : 'wait'}
            title={txn.status === 'completed' ? 'Sent' : txn.status === 'on_hold' ? 'Being checked' : txn.status === 'unknown' ? 'Checking status' : 'Not sent'}
            text={txn.status === 'completed' ? `${fmtMoney(txn.amount)} to ${recName}` : txn.status === 'on_hold' ? 'We’ll notify you when it’s released.' : txn.status === 'unknown' ? 'You won’t be charged twice.' : 'No money left your wallet.'}
            testid="p2p-result"
          />
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/tx/${txn.id}`}>
              <Button variant="secondary" size="lg" className="w-full">
                Details
              </Button>
            </Link>
            <Link href="/home">
              <Button size="lg" className="w-full">
                Done
              </Button>
            </Link>
          </div>
          <button
            type="button"
            className="w-full py-2 text-sm font-medium text-brand"
            onClick={() => {
              setStep('recipient');
              setTxnId(null);
              setIdem(newIdemKey('P2P'));
            }}
          >
            Send again
          </button>
        </>
      )}

      <Sheet open={scan} onClose={() => setScan(false)} title="Scan QR code">
        <div className="relative mx-auto flex aspect-square w-56 items-center justify-center rounded-2xl bg-slate-900 text-white/70">
          <QrCode size={64} />
          <span className="absolute inset-x-6 top-1/2 h-0.5 animate-pulse bg-emerald-400" />
        </div>
        <p className="mt-3 text-center text-xs text-ink-muted">Demo: choose whose code you scanned</p>
        <div className="mt-2 divide-y divide-surface-line">
          {contacts.slice(0, 4).map(({ w: x, c }) => (
            <ListItem
              key={x.id}
              testid={`qr-${x.id}`}
              onClick={() => {
                setScan(false);
                pick(x.id, 'qr');
              }}
              icon={<QrCode size={18} />}
              label={c.name}
            />
          ))}
        </div>
      </Sheet>
    </Screen>
  );
}
