'use client';

import { Ban, Check, ChevronRight, Eye, EyeOff, Gauge, Globe2, KeyRound, Landmark, List, Package, ReceiptText, ShoppingBag, Smartphone, Snowflake, Truck, Wifi } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { BLOCK_REASON_LABEL, cardForWallet, cardSpend, fmtMoney, TOKEN_WALLET_LABEL, type CardBlockReason, type TokenWallet } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { cx, useToast } from '@wallet/core/ui';
import { CardFace } from '@/components/card';
import { PinSheet } from '@/components/pin';
import { useSession } from '@/components/session';
import { Button, fieldCls, IconTile, PasswordSheet, Screen, Section, Sheet, StatusPill } from '@/components/ui';

const WALLETS: TokenWallet[] = ['apple_pay', 'google_pay', 'samsung_pay'];

const PROVISION_STEPS: Record<TokenWallet, string[]> = {
  apple_pay: [
    'Select your card on the home screen',
    'Click "Add to Apple Pay"',
    'Enter your name and card number',
    'Accept the T&Cs / Terms & Conditions',
  ],
  google_pay: [
    'Select your card on the home screen',
    'Click "Add to Google Pay"',
    'Enter your name and card number',
    'Accept the T&Cs / Terms & Conditions',
  ],
  samsung_pay: [
    'Select your card on the home screen',
    'Click "Add to Samsung Pay"',
    'Enter your name and card number',
    'Accept the T&Cs / Terms & Conditions',
  ],
};

function demoPan(id: string, last4: string): { pan: string; cvv: string } {
  let h = 7;
  for (const ch of id) h = (h * 131 + ch.charCodeAt(0)) % 1_000_000_007;
  const mid = String(h).padStart(8, '0').slice(-8);
  return { pan: `4${mid.slice(0, 3)} ${mid.slice(3, 7)} ${mid.slice(7)}000 ${last4}`, cvv: String(h % 900 + 100) };
}

export default function CardPage() {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  const [reveal, setReveal] = useState(false);
  const [askPw, setAskPw] = useState(false);
  const [pin, setPin] = useState(false);
  const [physical, setPhysical] = useState(false);
  const [limits, setLimits] = useState(false);
  const [block, setBlock] = useState(false);
  const [tokenSheet, setTokenSheet] = useState<TokenWallet | null>(null);
  const w = session.wallet;
  const card = w ? cardForWallet(state, w.id) : undefined;
  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(() => setReveal(false), 30_000);
    return () => clearTimeout(t);
  }, [reveal]);
  if (!w || !card) return null;

  const act = (r: { ok: boolean; message?: string }, ok: string) => toast(r.ok ? (r.message ?? ok) : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
  const control = (k: 'online' | 'international' | 'contactless' | 'atm', v: boolean) => act(dispatch({ type: 'CARD_UPDATE', cardId: card.id, controls: { [k]: v } }, session.customerActor), 'Updated');
  const blocked = card.status === 'blocked';
  const frozen = card.status === 'frozen';
  const phys = card.physical;

  return (
    <Screen title="Card" info="card">
      <CardFace card={card} revealed={reveal ? demoPan(card.id, card.last4) : undefined} />

      {blocked ? (
        <Section className="text-center">
          <div className="mb-2 flex justify-center">
            <IconTile tone="red" size={48}>
              <Ban size={22} />
            </IconTile>
          </div>
          <p className="text-sm font-medium text-ink">This card is blocked{card.blockReason ? ` (${BLOCK_REASON_LABEL[card.blockReason].toLowerCase()})` : ''}.</p>
          <Button size="lg" className="mt-3 w-full" onClick={() => act(dispatch({ type: 'CARD_REPLACE', cardId: card.id }, session.customerActor), 'New card issued')} data-testid="card-replace">
            Get a new card
          </Button>
        </Section>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 pt-1">
            <Quick icon={reveal ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />} label={reveal ? 'Hide' : 'Details'} onClick={() => (reveal ? setReveal(false) : setAskPw(true))} testid="card-details" disabled={frozen} />
            <Quick icon={<Snowflake className="h-5 w-5" />} label={frozen ? 'Unfreeze' : 'Freeze'} active={frozen} onClick={() => act(dispatch({ type: 'CARD_UPDATE', cardId: card.id, status: frozen ? 'active' : 'frozen' }, session.customerActor), frozen ? 'Card unfrozen' : 'Card frozen')} testid="card-freeze" />
            <Quick icon={<KeyRound className="h-5 w-5" />} label={card.pinSet ? 'Change PIN' : 'Set PIN'} onClick={() => setPin(true)} testid="card-pin" disabled={frozen} />
          </div>

          <Section title="Pay with your phone" className="!pb-2">
            <ul className="divide-y divide-slate-100">
              {WALLETS.map((k) => {
                const added = card.tokens.some((t) => t.wallet === k);
                return (
                  <li key={k} className="flex items-center gap-3 py-2.5">
                    <IconTile tone="slate">
                      <Smartphone size={18} />
                    </IconTile>
                    <span className="flex-1 text-[15px] font-medium text-ink">{TOKEN_WALLET_LABEL[k]}</span>
                    {added ? (
                      <StatusPill tone="green" dot={false}>
                        <span className="inline-flex items-center gap-1">
                          <Check size={12} strokeWidth={3} /> Added
                        </span>
                      </StatusPill>
                    ) : (
                      <Button size="sm" variant="secondary" className="!rounded-full !px-4" disabled={frozen} onClick={() => setTokenSheet(k)} data-testid={`token-${k}`}>
                        Add
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Physical card">
            {!phys && (
              <button type="button" onClick={() => setPhysical(true)} className="-mx-1 flex w-[calc(100%+0.5rem)] items-center gap-3 rounded-2xl px-1 py-1 text-left transition hover:bg-slate-50" data-testid="card-physical">
                <IconTile size={44}>
                  <Package size={20} />
                </IconTile>
                <span className="flex-1">
                  <span className="block text-[15px] font-medium text-ink">Get a physical card</span>
                  <span className="block text-xs tabular-nums text-ink-muted">
                    {fmtMoney(state.config.physicalCardFee)} · 3–5 working days
                  </span>
                </span>
                <ChevronRight size={18} className="text-ink-faint" />
              </button>
            )}
            {phys && phys.status !== 'activated' && (
              <div>
                <Tracker status={phys.status} />
                {phys.status === 'delivered' && (
                  <Button size="lg" className="mt-3 w-full" onClick={() => (card.pinSet ? act(dispatch({ type: 'CARD_PHYSICAL_ACTIVATE', cardId: card.id }, session.customerActor), 'Card activated') : setPin(true))} data-testid="card-activate">
                    {card.pinSet ? 'Activate card' : 'Set PIN to activate'}
                  </Button>
                )}
              </div>
            )}
            {phys?.status === 'activated' && (
              <div className="flex items-center gap-3 text-sm font-medium text-ink">
                <IconTile tone="green">
                  <Check size={18} strokeWidth={2.6} />
                </IconTile>
                Active — works at ATMs and in shops
              </div>
            )}
          </Section>

          <Section title="Card settings" className="!pb-1">
            <Toggle icon={<ShoppingBag size={18} />} label="Online payments" checked={card.controls.online} onChange={(v) => control('online', v)} disabled={frozen} />
            <Toggle icon={<Globe2 size={18} />} label="Payments abroad" checked={card.controls.international} onChange={(v) => control('international', v)} disabled={frozen} />
            <Toggle icon={<Wifi size={18} />} label="Contactless" checked={card.controls.contactless} onChange={(v) => control('contactless', v)} disabled={frozen} />
            <Toggle icon={<Landmark size={18} />} label="ATM withdrawals" checked={card.controls.atm} onChange={(v) => control('atm', v)} disabled={frozen} />
          </Section>
        </>
      )}

      <Section className="!py-1">
        <Item icon={<List size={18} />} label="Card transactions" href="/activity?f=card" />
        <Item icon={<Gauge size={18} />} label="Limits" onClick={() => setLimits(true)} testid="card-limits" />
        <Item icon={<ReceiptText size={18} />} label="Fees" href="/help?t=fees" />
        {!blocked && <Item icon={<Ban size={18} />} label="Block card" onClick={() => setBlock(true)} danger testid="card-block" />}
      </Section>

      <PasswordSheet open={askPw} onClose={() => setAskPw(false)} onOk={() => setReveal(true)} title="Show card details" action="Show" />
      <PinSheet open={pin} onClose={() => setPin(false)} cardId={card.id} change={card.pinSet} />
      <PhysicalSheet open={physical} onClose={() => setPhysical(false)} cardId={card.id} />
      <LimitsSheet open={limits} onClose={() => setLimits(false)} walletId={w.id} />
      <BlockSheet open={block} onClose={() => setBlock(false)} cardId={card.id} hasPhysical={!!phys && ['delivered', 'activated'].includes(phys.status)} />
      <TokenizeSheet open={!!tokenSheet} onClose={() => setTokenSheet(null)} wallet={tokenSheet} cardId={card.id} />
    </Screen>
  );
}

/** Compact card control: fixed 44px squircle + label. The active (Frozen) state only changes tint, never size. */
function Quick({ icon, label, onClick, active, testid, disabled }: { icon: ReactNode; label: string; onClick: () => void; active?: boolean; testid?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-accent disabled:cursor-not-allowed disabled:opacity-40"
      data-testid={testid}
    >
      <span
        className={cx(
          'flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors duration-200 group-active:scale-95 group-disabled:group-active:scale-100',
          active ? 'border-sky-300/80 bg-sky-50 text-sky-600' : 'border-slate-200/80 bg-white text-brand shadow-[0_1px_2px_rgb(15,23,42,0.05)] group-hover:bg-slate-50',
        )}
      >
        {icon}
      </span>
      <span className={cx('text-xs font-medium', active ? 'text-sky-700' : 'text-slate-700')}>{label}</span>
    </button>
  );
}

function Toggle({ icon, label, checked, onChange, disabled }: { icon: ReactNode; label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cx('flex cursor-pointer items-center gap-3 border-b border-slate-100 py-3 last:border-0', disabled && 'cursor-not-allowed opacity-50')}>
      <IconTile tone="slate">{icon}</IconTile>
      <span className="flex-1 text-[15px] font-medium text-ink">{label}</span>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-[30px] w-[50px] shrink-0 rounded-full bg-slate-200 shadow-[inset_0_1px_2px_rgb(15,23,42,0.12)] transition-colors duration-200 peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand-accent peer-focus-visible:ring-offset-2 after:absolute after:left-[3px] after:top-[3px] after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow-[0_2px_6px_rgb(15,23,42,0.2)] after:transition-transform after:duration-200 peer-checked:after:translate-x-5" />
    </label>
  );
}

function Item({ icon, label, href, onClick, danger, testid }: { icon: ReactNode; label: string; href?: string; onClick?: () => void; danger?: boolean; testid?: string }) {
  const body = (
    <>
      <IconTile tone={danger ? 'red' : 'brand'}>{icon}</IconTile>
      <span className={cx('flex-1 text-[15px] font-medium', danger ? 'text-rose-700' : 'text-ink')}>{label}</span>
      <ChevronRight size={18} className="text-ink-faint" />
    </>
  );
  const cls = 'flex w-full items-center gap-3 border-b border-slate-100 py-3 text-left transition last:border-0 hover:bg-slate-50/60';
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls} data-testid={testid}>
      {body}
    </button>
  );
}

function Tracker({ status }: { status: string }) {
  const steps = ['ordered', 'dispatched', 'delivered'];
  const at = steps.indexOf(status);
  return (
    <ol className="flex items-start" data-testid="card-tracker">
      {steps.map((s, i) => {
        const Icon = [Package, Truck, Check][i];
        return (
          <li key={s} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {i > 0 && <span className={cx('absolute right-1/2 top-[17px] h-0.5 w-full', i <= at ? 'bg-brand' : 'bg-slate-200')} aria-hidden />}
            <span className={cx('relative z-10 flex h-9 w-9 items-center justify-center rounded-2xl border transition', i <= at ? 'btn-cta border-transparent bg-brand text-white' : 'border-slate-200 bg-white text-ink-faint')}>
              <Icon size={16} />
            </span>
            <span className={cx('text-[11px] capitalize', i <= at ? 'font-semibold text-ink' : 'text-ink-faint')}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

function PhysicalSheet({ open, onClose, cardId }: { open: boolean; onClose: () => void; cardId: string }) {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  const [addr, setAddr] = useState('Apartment 1204, Marina Gate 2, Dubai Marina');
  return (
    <Sheet open={open} onClose={onClose} title="Physical card">
      <label className="block">
        <span className="eyebrow">Deliver to</span>
        <textarea className={cx(fieldCls, '!h-24 mt-1.5 py-3')} value={addr} onChange={(e) => setAddr(e.target.value)} />
      </label>
      <dl className="mt-3 divide-y divide-slate-100 text-sm">
        <div className="flex justify-between py-2">
          <dt className="text-ink-muted">Fee</dt>
          <dd className="font-semibold tabular-nums">{fmtMoney(state.config.physicalCardFee)}</dd>
        </div>
        <div className="flex justify-between py-2">
          <dt className="text-ink-muted">Delivery</dt>
          <dd className="font-medium">3–5 working days</dd>
        </div>
      </dl>
      <Button
        size="lg"
        className="mt-3 w-full"
        disabled={!addr.trim()}
        data-testid="card-physical-confirm"
        onClick={() => {
          const r = dispatch({ type: 'CARD_PHYSICAL_ORDER', cardId, deliverTo: addr.trim() }, session.customerActor);
          toast(r.ok ? 'Card ordered' : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
          if (r.ok) onClose();
        }}
      >
        Order for {fmtMoney(state.config.physicalCardFee)}
      </Button>
    </Sheet>
  );
}

function LimitsSheet({ open, onClose, walletId }: { open: boolean; onClose: () => void; walletId: string }) {
  const { state } = useDemo();
  const spent = cardSpend(state, walletId, new Date().toISOString().slice(0, 10));
  const rows: Array<[string, number, number]> = [
    ['Per transaction', 0, state.config.cardLimitPerTxn],
    ['Today', spent.day, state.config.cardLimitDaily],
    ['This month', spent.month, state.config.cardLimitMonthly],
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Card limits">
      <div className="space-y-4" data-testid="limits-sheet">
        {rows.map(([k, used, max]) => (
          <div key={k}>
            <div className="flex justify-between text-sm">
              <span className="text-ink">{k}</span>
              <span className="font-medium tabular-nums">{fmtMoney(max)}</span>
            </div>
            {k !== 'Per transaction' && (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-accent transition-all" style={{ width: `${Math.min(100, (used / max) * 100)}%` }} />
                </div>
                <div className="mt-1 text-[11px] tabular-nums text-ink-muted">{fmtMoney(used)} used</div>
              </>
            )}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function BlockSheet({ open, onClose, cardId, hasPhysical }: { open: boolean; onClose: () => void; cardId: string; hasPhysical: boolean }) {
  const { state, dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  const [reason, setReason] = useState<CardBlockReason>('lost');
  const [step, setStep] = useState<0 | 1>(0);
  useEffect(() => {
    if (!open) setStep(0);
  }, [open]);
  const finish = (replace: boolean) => {
    const r = dispatch({ type: 'CARD_BLOCK', cardId, reason, replace }, session.customerActor);
    toast(r.ok ? (replace ? 'Card blocked — new card issued' : 'Card blocked') : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={step === 0 ? 'Block card' : 'Get a new card?'}>
      {step === 0 ? (
        <>
          <div className="space-y-2">
            {(Object.keys(BLOCK_REASON_LABEL) as CardBlockReason[]).map((k) => (
              <label key={k} className={cx('flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-sm transition', reason === k ? 'border-rose-300 bg-rose-50/60 font-medium' : 'border-slate-200/80 hover:bg-slate-50')}>
                <input type="radio" name="reason" className="h-4 w-4 accent-rose-600" checked={reason === k} onChange={() => setReason(k)} />
                {BLOCK_REASON_LABEL[k]}
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-muted">Blocking is permanent. Prefer to pause? Use Freeze.</p>
          <Button variant="danger" size="lg" className="mt-3 w-full" onClick={() => setStep(1)} data-testid="block-next">
            Block card
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            A new virtual card is free.{hasPhysical ? ` A replacement physical card costs ${fmtMoney(state.config.cardReplacementFee)}.` : ''}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => finish(false)} data-testid="block-later">
              Later
            </Button>
            <Button size="lg" onClick={() => finish(true)} data-testid="block-replace">
              Get it now
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function TokenizeSheet({ open, onClose, wallet, cardId }: { open: boolean; onClose: () => void; wallet: TokenWallet | null; cardId: string }) {
  const { dispatch } = useDemo();
  const session = useSession();
  const toast = useToast();
  if (!wallet) return null;
  const steps = PROVISION_STEPS[wallet];
  const label = TOKEN_WALLET_LABEL[wallet];
  return (
    <Sheet open={open} onClose={onClose} title={`Add to ${label}`}>
      <ol className="space-y-3" data-testid="tokenize-steps">
        {steps.map((text, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="btn-cta flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-brand text-[11px] font-bold text-white">
              {i + 1}
            </span>
            <span className="text-sm text-ink leading-snug pt-0.5">{text}</span>
          </li>
        ))}
      </ol>
      <Button
        size="lg"
        className="mt-5 w-full"
        data-testid="tokenize-confirm"
        onClick={() => {
          const r = dispatch({ type: 'CARD_TOKENIZE', cardId, wallet }, session.customerActor);
          toast(r.ok ? (r.message ?? `Added to ${label}`) : (r.message ?? 'Not possible'), r.ok ? 'success' : 'error');
          if (r.ok) onClose();
        }}
      >
        Add to {label}
      </Button>
    </Sheet>
  );
}
