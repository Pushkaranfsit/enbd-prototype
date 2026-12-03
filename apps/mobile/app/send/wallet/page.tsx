'use client';

import { QrCode, ScanLine, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { fmtMoney, parseMajorInput, validateP2P, type UC6Scenario } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx, useToast } from '@wallet/core/ui';
import { useOutcomes } from '@/components/demo';
import { useSession } from '@/components/session';
import { AmountInput, Button, Chips, fieldCls, ListItem, newIdemKey, Result, Row, Screen, Section, Sheet } from '@/components/ui';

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
            <label className="relative flex-1">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden />
              <input className={cx(fieldCls, 'pl-11')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or mobile number" aria-label="Recipient" data-testid="p2p-to" />
            </label>
            <button type="button" onClick={() => setScan(true)} aria-label="Scan QR code" className="btn-cta flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-white transition active:scale-95" data-testid="p2p-scan">
              <ScanLine size={22} />
            </button>
          </div>
          {(byMobile || typedId) && (
            <Button size="lg" className="w-full" onClick={() => pick(byMobile?.w.id ?? typedId, 'mobile')} data-testid="p2p-continue">
              Continue{byMobile ? ` to ${byMobile.c.name}` : ''}
            </Button>
          )}
          {q.replace(/\D/g, '').length >= 9 && !byMobile && !typedId && <p className="rounded-xl bg-white/70 px-3 py-2 text-center text-xs text-ink-muted ring-1 ring-inset ring-slate-200/70">No wallet found for this number. Invite them to download the app.</p>}
          <Section title="Contacts" className="!py-2">
            <div className="divide-y divide-slate-100">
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
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50 py-1 pl-1 pr-3 text-sm text-ink-muted">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand">{recName ? initials(recName) : ''}</span>
                To <span className="font-semibold text-ink">{recName}</span>
              </span>
            </div>
            <AmountInput value={amount} onChange={setAmount} autoFocus />
            <Chips values={[50, 100, 500]} current={amount} onPick={(v) => setAmount(String(v))} />
            <input className={cx(fieldCls, 'mt-4')} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" aria-label="Note" />
            {amtIssues.length > 0 && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-600/15">{amtIssues[0].message}</p>}
          </Section>
          <Button size="lg" className="w-full" disabled={amtIssues.length > 0 || minor <= 0} onClick={() => setStep('review')} data-testid="p2p-review">
            Continue
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('recipient')}>
            Back
          </Button>
        </>
      )}

      {step === 'review' && (
        <>
          <Section title="Review">
            <div className="pb-3 text-center">
              <div className="text-[34px] font-bold tracking-tight tabular-nums text-ink">{fmtMoney(minor)}</div>
              <div className="text-xs text-ink-muted">to {recName}</div>
            </div>
            <dl className="divide-y divide-slate-100 border-t border-dashed border-slate-200">
              <Row k="To" v={recName} />
              <Row k="Amount" v={fmtMoney(minor)} />
              <Row k="Fee" v={fmtMoney(state.config.p2pFee)} />
              {note && <Row k="Note" v={note} />}
            </dl>
          </Section>
          <Button size="lg" className="w-full" onClick={send} data-testid="p2p-send">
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
            className="w-full rounded-full py-2.5 text-sm font-semibold text-brand transition hover:bg-brand-soft"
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
        <div className="relative mx-auto flex aspect-square w-56 items-center justify-center overflow-hidden rounded-[28px] bg-gradient-to-b from-slate-800 to-slate-950 text-white/60 shadow-[inset_0_1px_0_rgb(255,255,255,0.08)]">
          <QrCode size={64} />
          {['left-5 top-5 border-l-[3px] border-t-[3px] rounded-tl-xl', 'right-5 top-5 border-r-[3px] border-t-[3px] rounded-tr-xl', 'left-5 bottom-5 border-l-[3px] border-b-[3px] rounded-bl-xl', 'right-5 bottom-5 border-r-[3px] border-b-[3px] rounded-br-xl'].map((c) => (
            <span key={c} className={cx('absolute h-8 w-8 border-white/80', c)} aria-hidden />
          ))}
          <span className="absolute inset-x-8 top-1/2 h-0.5 animate-pulse bg-emerald-400 shadow-[0_0_12px_2px_rgb(52,211,153,0.6)]" />
        </div>
        <p className="mt-3 text-center text-xs text-ink-muted">Demo: choose whose code you scanned</p>
        <div className="mt-2 divide-y divide-slate-100">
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
