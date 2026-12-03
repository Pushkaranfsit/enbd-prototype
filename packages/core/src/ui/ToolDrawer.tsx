'use client';

import { Banknote, CheckCircle2, Circle, Wrench, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AWAITING, CLASSIFICATION_LABEL, NO_BANK_MOVEMENT, type Classification } from '../config/business';
import { CLIENT_QUOTES, CLIENT_TIMING } from '../engine/clientProcess';
import { transactionMatching } from '../engine/recon';
import { USE_CASE_LABEL } from '../engine/selectors';
import { useDemoOptional } from '../store/DemoStore';
import { API_BY_KEY, API_GROUP_LABEL } from '../tools/apis';
import { getToolStep } from '../tools/catalog';
import type { ToolStep } from '../tools/types';
import { HoldTable, JournalTable, MovementTable, PendingTable } from './LedgerViews';
import { AwaitingTag, Badge, ClassBadge, cx, KV, Mono, StatusBadge, Tabs } from './primitives';

interface DrawerCtx {
  stepKey: string;
  txnId?: string;
}

const Ctx = createContext<{ open: (stepKey: string, txnId?: string) => void; close: () => void } | null>(null);

/** Per-step wrench buttons are hidden by default — technical detail is reached through Help & info (“i”). */
const ToolButtonsVisible = createContext(false);
export const ToolButtonsProvider = ToolButtonsVisible.Provider;

/** How the technical drawer is presented. 'panel' (default, Admin) = right slide-over; 'sheet' (Mobile) = bottom sheet. */
export type ToolDrawerVariant = 'panel' | 'sheet';
const VariantCtx = createContext<ToolDrawerVariant>('panel');

/**
 * `variant` and `hostId` are opt-in presentation options. Without them the drawer renders
 * exactly as before (right-hand panel), so existing consumers are unaffected.
 * `hostId`: element to render the sheet inside (e.g. the mobile phone frame); falls back to the viewport.
 */
export function ToolDrawerProvider({ children, variant = 'panel', hostId }: { children: ReactNode; variant?: ToolDrawerVariant; hostId?: string }) {
  const [ctx, setCtx] = useState<DrawerCtx | null>(null);
  const open = useCallback((stepKey: string, txnId?: string) => setCtx({ stepKey, txnId }), []);
  const close = useCallback(() => setCtx(null), []);
  const value = useMemo(() => ({ open, close }), [open, close]);
  return (
    <Ctx.Provider value={value}>
      <VariantCtx.Provider value={variant}>
        {children}
        {ctx && (variant === 'sheet' ? <ToolSheet stepKey={ctx.stepKey} txnId={ctx.txnId} onClose={close} hostId={hostId} /> : <ToolDrawer stepKey={ctx.stepKey} txnId={ctx.txnId} onClose={close} />)}
      </VariantCtx.Provider>
    </Ctx.Provider>
  );
}

/** Awaiting-client badge: the shared AwaitingTag in the panel; a refined amber callout pill in the mobile sheet. */
function Awaiting({ className }: { className?: string }) {
  const variant = useContext(VariantCtx);
  if (variant !== 'sheet') return <AwaitingTag compact className={className} />;
  return (
    <span
      title={AWAITING}
      className={cx('inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-gradient-to-b from-amber-50 to-amber-100/60 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 shadow-[inset_0_1px_0_rgb(255,255,255,0.7)]', className)}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Awaiting client confirmation
    </span>
  );
}

export function useToolDrawer() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToolDrawer must be used inside <ToolDrawerProvider>');
  return v;
}

/** Small tool icon placed on every step and edge-case branch. Opens the drawer for that exact step. */
export function ToolButton({ k, txnId, className, label, size = 'sm' }: { k: string; txnId?: string; className?: string; label?: string; size?: 'sm' | 'xs' }) {
  const { open } = useToolDrawer();
  const visible = useContext(ToolButtonsVisible);
  const step = getToolStep(k);
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        open(k, txnId);
      }}
      title={`Technical details: ${step.title}`}
      aria-label={`Technical details: ${step.title}`}
      data-tool={k}
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-full border border-brand-accent/30 bg-brand-soft text-brand-accent transition hover:border-brand-accent hover:bg-brand-accent hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent',
        size === 'xs' ? 'h-5 px-1' : 'h-6 px-1.5',
        className,
      )}
    >
      <Wrench size={size === 'xs' ? 11 : 13} />
      {label && <span className="pr-0.5 text-[11px] font-medium">{label}</span>}
    </button>
  );
}

type TabId = 'overview' | 'apis' | 'ledger' | 'bank' | 'recon' | 'errors' | 'status';
const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'apis', label: 'APIs and Vendors' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'bank', label: 'Bank Movement' },
  { id: 'recon', label: 'Reconciliation' },
  { id: 'errors', label: 'Error Handling' },
  { id: 'status', label: 'Implementation Status' },
];

const ALL_CLASSES: Classification[] = ['confirmed', 'existing_api_pending', 'proposed_vendor', 'internal_service', 'awaiting_client', 'illustrative'];

function ToolDrawer({ stepKey, txnId, onClose }: { stepKey: string; txnId?: string; onClose: () => void }) {
  const step = getToolStep(stepKey);
  const [tab, setTab] = useState<TabId>('overview');
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    panel.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => setTab('overview'), [stepKey]);
  const awaiting = step.status.includes('awaiting_client') || step.ledger.rows.some((r) => r.awaiting);
  return (
    <div className="fixed inset-0 z-[80]" role="presentation">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Technical details: ${step.title}`}
        className="absolute inset-y-0 right-0 flex w-full max-w-[600px] flex-col bg-white shadow-lift outline-none"
      >
        <header className="border-b border-surface-line px-5 pb-0 pt-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-brand-soft p-2 text-brand-accent">
              <Wrench size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
                Technical details · {USE_CASE_LABEL[step.useCase]} {step.edge ? '· Edge case' : '· Step'}
              </div>
              <h2 className="mt-0.5 text-base font-semibold leading-snug text-ink">{step.title}</h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Mono className="text-ink-faint">{step.key}</Mono>
                {step.edge && <Badge tone="orange">Edge case</Badge>}
                {awaiting && <Awaiting />}
                {txnId && <TxnChip txnId={txnId} />}
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close and return to the same screen" className="rounded-md p-1 text-ink-muted hover:bg-surface-muted">
              <X size={18} />
            </button>
          </div>
          <Tabs className="mt-3" tabs={TABS} value={tab} onChange={setTab} />
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4 text-sm">
          {tab === 'overview' && <OverviewTab step={step} />}
          {tab === 'apis' && <ApisTab step={step} />}
          {tab === 'ledger' && <LedgerTab step={step} txnId={txnId} />}
          {tab === 'bank' && <BankTab step={step} txnId={txnId} />}
          {tab === 'recon' && <ReconTab step={step} txnId={txnId} />}
          {tab === 'errors' && <ErrorsTab step={step} />}
          {tab === 'status' && <StatusTab step={step} />}
        </div>
        <footer className="border-t border-surface-line px-5 py-2 text-[11px] text-ink-faint">
          Prototype — every external call and money movement is simulated. No integration is live. Close to return to the same screen; the workflow state is kept.
        </footer>
      </aside>
    </div>
  );
}

/** Mobile presentation: bottom sheet with segmented, scrollable tabs. Same content and tabs as the panel. */
function ToolSheet({ stepKey, txnId, onClose, hostId }: { stepKey: string; txnId?: string; onClose: () => void; hostId?: string }) {
  const step = getToolStep(stepKey);
  const [tab, setTab] = useState<TabId>('overview');
  const [host, setHost] = useState<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => setHost((hostId && document.getElementById(hostId)) || document.body), [hostId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    panel.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, host]);
  useEffect(() => setTab('overview'), [stepKey]);
  if (!host) return null;
  const inFrame = host !== document.body;
  const awaiting = step.status.includes('awaiting_client') || step.ledger.rows.some((r) => r.awaiting);
  return createPortal(
    <div className={cx(inFrame ? 'absolute' : 'fixed', 'inset-0 z-[80] flex items-end')} role="presentation">
      <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]" onClick={onClose} style={{ animation: 'fade-in .2s ease-out' }} />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Technical details: ${step.title}`}
        className="relative flex max-h-[90%] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-white/60 bg-white shadow-[0_-12px_40px_rgb(15,23,42,0.2)] outline-none"
        style={{ animation: 'sheet-up .28s cubic-bezier(.22,1,.36,1)' }}
      >
        <header className="shrink-0 px-5 pt-2.5">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" aria-hidden />
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-brand-accent/20 bg-gradient-to-b from-brand-soft to-white text-brand-accent shadow-[inset_0_1px_0_rgb(255,255,255,0.8)]">
              <Wrench size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {USE_CASE_LABEL[step.useCase]} {step.edge ? '· Edge case' : '· Step'}
              </div>
              <h2 className="mt-0.5 text-[17px] font-semibold leading-snug tracking-tight text-ink">{step.title}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Close and return to the same screen" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ink-muted transition hover:bg-slate-200 active:scale-95">
              <X size={16} />
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Mono className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{step.key}</Mono>
            {step.edge && <Badge tone="orange">Edge case</Badge>}
            {awaiting && <Awaiting />}
            {txnId && <TxnChip txnId={txnId} />}
          </div>
          <div className="-mx-5 mt-3 overflow-x-auto px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div role="tablist" aria-label="Technical details" className="inline-flex gap-1 rounded-2xl bg-slate-100 p-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cx(
                    'whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                    tab === t.id ? 'bg-white text-brand shadow-[0_1px_3px_rgb(15,23,42,0.12)]' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto border-t border-slate-100 px-5 py-4 text-sm">
          {tab === 'overview' && <OverviewTab step={step} />}
          {tab === 'apis' && <ApisTab step={step} />}
          {tab === 'ledger' && <LedgerTab step={step} txnId={txnId} />}
          {tab === 'bank' && <BankTab step={step} txnId={txnId} />}
          {tab === 'recon' && <ReconTab step={step} txnId={txnId} />}
          {tab === 'errors' && <ErrorsTab step={step} />}
          {tab === 'status' && <StatusTab step={step} />}
        </div>
        <footer className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 py-2.5 text-[11px] leading-relaxed text-ink-faint">
          Prototype — every external call and money movement is simulated. No integration is live. Close to return to the same screen; the workflow state is kept.
        </footer>
      </div>
    </div>,
    host,
  );
}

function TxnChip({ txnId }: { txnId: string }) {
  const demo = useDemoOptional();
  const t = demo?.state.transactions[txnId];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px]">
      <Mono>{txnId}</Mono>
      {t && <StatusBadge status={t.status} />}
    </span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-faint">{title}</h4>
      {children}
    </div>
  );
}

function OverviewTab({ step }: { step: ToolStep }) {
  return (
    <dl>
      <KV k="What happens">{step.overview.what}</KV>
      <KV k="Why">{step.overview.why}</KV>
      <KV k="Which system owns it">{step.overview.owner}</KV>
      <KV k="What the customer sees">{step.overview.customerSees}</KV>
    </dl>
  );
}

function ApisTab({ step }: { step: ToolStep }) {
  if (!step.apis.length) {
    return <p className="text-ink-muted">No external API, vendor, webhook or file is involved in this step. It is handled entirely inside the platform (or is a presentation step).</p>;
  }
  const order = ['bank_api', 'bank_webhook', 'vendor', 'partner_feed', 'internal'];
  const refs = step.apis.map((k) => API_BY_KEY[k]).filter(Boolean).sort((x, y) => order.indexOf(x.group ?? 'internal') - order.indexOf(y.group ?? 'internal'));
  const bank = refs.filter((a) => a.group === 'bank_api' || a.group === 'bank_webhook');
  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-surface-muted p-2.5 text-xs text-ink-muted">
        {bank.length
          ? `Bank integration in this step: ${[...new Set(bank.map((a) => a.product))].join(', ')} (from the bank’s 10 APIs and 2 webhooks).`
          : 'No bank API or webhook in this step.'}{' '}
        Card gateway / acquirer, Visa issuer processor, UAE Pass and AML screening are vendor services; everything else is an internal platform service.
      </p>
      {step.apiNote && <p className="rounded-lg bg-surface-muted p-2.5 text-xs text-ink-muted">{step.apiNote}</p>}
      {refs.map((a) => {
        const k = a.key;
        return (
          <div key={k} className="rounded-lg border border-surface-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-ink">{a.name}</div>
              <ClassBadge c={a.status} />
            </div>
            <div className="mt-1 text-[11px] text-ink-faint">
              {a.group ? API_GROUP_LABEL[a.group] : ''}
              {a.product ? ` · API Souq product: ${a.product}${a.domain ? ` (${a.domain})` : ''}` : ''}
            </div>
            <dl className="mt-1">
              <KV k="Purpose">{a.purpose}</KV>
              <KV k="Caller → receiver">
                {a.caller} → {a.receiver}
              </KV>
              <KV k="Direction">{a.direction}</KV>
              <KV k="Type">{a.type}</KV>
              <KV k="Endpoint">{a.endpoint}</KV>
              <KV k="Method">{a.method}</KV>
              <KV k="Internal platform service">{a.internalService}</KV>
              <KV k="Integration status">{CLASSIFICATION_LABEL[a.status]} — simulated in this prototype</KV>
              {a.notes && <KV k="Note">{a.notes}</KV>}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

function matchesStep(stepKey: string | undefined, key: string): boolean {
  if (!stepKey) return false;
  return stepKey === key || stepKey.startsWith(`${key}_`) || stepKey.startsWith(`${key}.`);
}

function LedgerTab({ step, txnId }: { step: ToolStep; txnId?: string }) {
  const demo = useDemoOptional();
  const S = demo?.state;
  const journals = S && txnId ? S.journals.filter((j) => j.txnId === txnId) : [];
  const stepJournals = journals.filter((j) => matchesStep(j.stepKey, step.key));
  const pending = S && txnId ? S.pending.filter((p) => p.txnId === txnId) : [];
  const holds = S && txnId ? S.holds.filter((h) => h.txnId === txnId) : [];
  return (
    <div>
      <Section title="Journal template for this step">
        {step.ledger.rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="text-[11px] uppercase tracking-wide text-ink-faint">
                <tr className="border-b border-surface-line">
                  <th className="py-1.5 pr-2 font-medium">Debit</th>
                  <th className="py-1.5 pr-2 font-medium">Credit</th>
                  <th className="py-1.5 pr-2 font-medium">Amount</th>
                  <th className="py-1.5 pr-2 font-medium">Posting condition</th>
                </tr>
              </thead>
              <tbody>
                {step.ledger.rows.map((r, i) => (
                  <tr key={i} className="border-b border-surface-line align-top">
                    <td className="py-2 pr-2 font-medium">{r.debit}</td>
                    <td className="py-2 pr-2 font-medium">{r.credit}</td>
                    <td className="py-2 pr-2">{r.amount}</td>
                    <td className="py-2 pr-2">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={r.kind === 'hold' ? 'blue' : r.kind === 'pending' ? 'amber' : r.kind === 'reversal' ? 'violet' : r.kind === 'adjustment' ? 'indigo' : 'green'}>
                          {r.kind === 'hold' ? 'Hold (memo, not posted)' : r.kind === 'pending' ? 'Pending record' : r.kind === 'reversal' ? 'Reversal' : r.kind === 'adjustment' ? 'Adjustment (maker-checker)' : 'Posted'}
                        </Badge>
                        {r.awaiting && <Awaiting />}
                      </div>
                      <div className="mt-1">{r.condition}</div>
                      <div className="mt-1 text-ink-muted">Why: {r.why}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-muted">No journal is posted at this step.</p>
        )}
        <dl className="mt-2">
          {step.ledger.holds && <KV k="Holds / pending">{step.ledger.holds}</KV>}
          <KV k="Reversal handling">{step.ledger.reversal}</KV>
          <KV k="Reference">{step.ledger.reference}</KV>
          {step.ledger.note && <KV k="Note">{step.ledger.note}</KV>}
        </dl>
        <p className="mt-2 text-[11px] text-ink-faint">Account codes are proposed (platform R&D) — not client-confirmed. Every journal balances by currency; history is append-only.</p>
      </Section>
      {txnId && (
        <>
          <Section title={`Posted for ${txnId} at this step`}>
            {stepJournals.length ? <JournalTable journals={stepJournals} compact /> : <p className="text-ink-muted">Nothing posted at this step for this transaction (yet).</p>}
          </Section>
          {(pending.length > 0 || holds.length > 0) && (
            <Section title="Holds and pending records (distinct from posted entries)">
              <div className="space-y-2">
                <HoldTable holds={holds} />
                <PendingTable items={pending} />
              </div>
            </Section>
          )}
          <Section title={`All posted entries for ${txnId}`}>
            <JournalTable journals={journals} compact />
          </Section>
        </>
      )}
    </div>
  );
}

function BankTab({ step, txnId }: { step: ToolStep; txnId?: string }) {
  const demo = useDemoOptional();
  const b = step.bank;
  const movements = demo && txnId ? Object.values(demo.state.movements).filter((m) => m.txnId === txnId) : [];
  const stepMoves = movements.filter((m) => matchesStep(m.stepKey, step.key));
  return (
    <div>
      <div className={cx('mb-4 flex items-start gap-3 rounded-xl p-3', b.moves ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-50 text-slate-800')}>
        <Banknote size={20} className="mt-0.5 shrink-0" />
        <div>
          <div className="font-semibold">{b.moves ? 'Yes — real money moves between accounts at this step (simulated here).' : 'No real money moves at this step.'}</div>
          {!b.moves && <div className="mt-0.5 text-sm">{b.note ?? NO_BANK_MOVEMENT}</div>}
        </div>
      </div>
      {b.quoteKeys && b.quoteKeys.length > 0 && (
        <Section title="Client safeguarding process — quoted word for word (§2.2)">
          {b.quoteKeys.map((k) => (
            <blockquote key={k} className="mb-2 rounded-r-lg border-l-4 border-brand-accent bg-brand-soft/60 px-3 py-2 text-sm text-ink">
              <div className="mb-0.5 text-[11px] font-semibold text-brand-accent">Timing: {CLIENT_TIMING[k]} · Confirmed in client documentation</div>“{CLIENT_QUOTES[k]}”
            </blockquote>
          ))}
        </Section>
      )}
      {b.moves && (
        <dl>
          <KV k="Source account">{b.source}</KV>
          <KV k="Destination account">{b.destination}</KV>
          <KV k="Client timing">{b.timing}</KV>
          <KV k="Confirmation condition">{b.confirmation}</KV>
          <KV k="Expected bank record">{b.expectedRecord}</KV>
          <KV k="Mirror-account effect">{b.mirrorEffect}</KV>
          {b.note && <KV k="Note">{b.note}</KV>}
        </dl>
      )}
      {txnId && (
        <Section title={stepMoves.length ? `Bank movements for ${txnId} at this step` : `All bank movements for ${txnId}`}>
          <MovementTable movements={stepMoves.length ? stepMoves : movements} />
        </Section>
      )}
    </div>
  );
}

function ReconTab({ step, txnId }: { step: ToolStep; txnId?: string }) {
  const demo = useDemoOptional();
  const row = demo && txnId ? transactionMatching(demo.state).find((r) => r.txn.id === txnId) : undefined;
  return (
    <div>
      <dl>
        <KV k="Records compared">{step.recon.records}</KV>
        <KV k="Matching references">{step.recon.matching}</KV>
        <KV k="Amount / currency checks">{step.recon.checks}</KV>
        <KV k="Expected settlement">{step.recon.expected}</KV>
        <KV k="Exception condition">{step.recon.exceptionCondition}</KV>
        <KV k="Investigation and recovery">{step.recon.recovery}</KV>
      </dl>
      {row && (
        <Section title={`Live match result for ${txnId}: ${row.result}`}>
          <div className="space-y-1.5">
            {row.sources.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-line px-2.5 py-1.5 text-xs">
                <Badge tone={s.status === 'matched' ? 'green' : s.status === 'missing' ? 'red' : s.status === 'variance' ? 'orange' : s.status === 'timing' ? 'amber' : 'slate'}>{s.status}</Badge>
                <span className="font-medium">{s.label}</span>
                <span className="ml-auto tabular-nums">{s.amount === null ? '—' : (s.amount / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                <Mono className="text-ink-faint">{s.ref}</Mono>
                {s.note && <span className="w-full text-ink-muted">{s.note}</span>}
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function ErrorsTab({ step }: { step: ToolStep }) {
  const e = step.errors;
  return (
    <dl>
      <KV k="Failure condition">{e.failure}</KV>
      <KV k="Customer message">{e.customerMessage}</KV>
      <KV k="Internal status">{e.internalStatus}</KV>
      <KV k="Retry allowed?">{e.retry}</KV>
      <KV k="Duplicate-posting prevention">{e.duplicatePrevention}</KV>
      <KV k="Reversal need">{e.reversal}</KV>
      <KV k="Operations action">{e.opsAction}</KV>
    </dl>
  );
}

function StatusTab({ step }: { step: ToolStep }) {
  const has = new Set(step.status);
  if (step.ledger.rows.some((r) => r.awaiting)) has.add('awaiting_client');
  return (
    <div>
      <ul className="space-y-2">
        {ALL_CLASSES.map((c) => (
          <li key={c} className={cx('flex items-center gap-2 rounded-lg border px-3 py-2', has.has(c) ? 'border-brand-accent/40 bg-brand-soft/50' : 'border-surface-line opacity-60')}>
            {has.has(c) ? <CheckCircle2 size={16} className="text-brand-accent" /> : <Circle size={16} className="text-ink-faint" />}
            <span className={cx('text-sm', has.has(c) && 'font-medium')}>{CLASSIFICATION_LABEL[c]}</span>
            {has.has(c) && c === 'awaiting_client' && <Awaiting className="ml-auto" />}
          </li>
        ))}
      </ul>
      {step.statusNotes && step.statusNotes.length > 0 && (
        <Section title="Notes">
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
            {step.statusNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Section>
      )}
      <p className="mt-3 text-[11px] text-ink-faint">No integration is live. Items marked "Business rule awaiting client confirmation" are implemented as proposals for validation and stay configurable.</p>
    </div>
  );
}
