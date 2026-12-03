'use client';

import { Copy, Landmark, Share2 } from 'lucide-react';
import { brand, formatIban, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { useToast } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Button, IconTile, Screen, Section, TxnRow } from '@/components/ui';

export default function BankTransferInPage() {
  const { state } = useDemo();
  const { customer: c, wallet: w } = useSession();
  const toast = useToast();
  if (!c || !w) return null;
  const credits = walletTransactions(state, w.id).filter((t) => t.kind === 'viban_topup').slice(0, 3);
  const text = `${c.name}\nIBAN ${formatIban(w.viban)}\n${brand.clientName}`;
  const copy = async (v: string, what: string) => {
    try {
      await navigator.clipboard.writeText(v);
      toast(`${what} copied`, 'success');
    } catch {
      toast('Copy not available', 'error');
    }
  };
  return (
    <Screen title="Bank transfer" back="/add-money" info="add-bank">
      <Section>
        <div className="mb-3 flex items-center gap-3 border-b border-dashed border-slate-200 pb-3">
          <IconTile size={44}>
            <Landmark size={20} />
          </IconTile>
          <div className="min-w-0">
            <div className="eyebrow">Your wallet account</div>
            <div className="truncate text-sm font-semibold text-ink">Receive bank transfers to this IBAN</div>
          </div>
        </div>
        <dl className="divide-y divide-slate-100">
          <Detail k="Account name" v={c.name} onCopy={() => copy(c.name, 'Name')} />
          <Detail k="IBAN" v={<span data-testid="viban">{formatIban(w.viban)}</span>} onCopy={() => copy(w.viban, 'IBAN')} />
          <Detail k="Bank" v={brand.clientName} />
        </dl>
      </Section>
      <Button
        size="lg"
        className="w-full"
        onClick={async () => {
          try {
            if (navigator.share) await navigator.share({ title: 'My wallet details', text });
            else await copy(text, 'Details');
          } catch {
            /* cancelled */
          }
        }}
      >
        <Share2 size={18} /> Share details
      </Button>
      {credits.length > 0 && (
        <Section title="Received">
          <div className="divide-y divide-slate-100">
            {credits.map((t) => (
              <TxnRow key={t.id} t={t} walletId={w.id} />
            ))}
          </div>
        </Section>
      )}
    </Screen>
  );
}

function Detail({ k, v, onCopy }: { k: string; v: React.ReactNode; onCopy?: () => void }) {
  return (
    <div className="flex items-center gap-2 py-2.5">
      <div className="min-w-0 flex-1">
        <dt className="eyebrow">{k}</dt>
        <dd className="mt-0.5 break-all text-[15px] font-semibold tabular-nums text-ink">{v}</dd>
      </div>
      {onCopy && (
        <button type="button" onClick={onCopy} aria-label={`Copy ${k}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand/15 bg-brand-soft text-brand transition hover:bg-brand hover:text-white active:scale-95">
          <Copy size={16} />
        </button>
      )}
    </div>
  );
}
