'use client';

import { Copy, Share2 } from 'lucide-react';
import { brand, formatIban, walletTransactions } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Button, useToast } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Screen, Section, TxnRow } from '@/components/ui';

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
        <dl className="space-y-3">
          <Detail k="Account name" v={c.name} onCopy={() => copy(c.name, 'Name')} />
          <Detail k="IBAN" v={<span data-testid="viban">{formatIban(w.viban)}</span>} onCopy={() => copy(w.viban, 'IBAN')} />
          <Detail k="Bank" v={brand.clientName} />
        </dl>
      </Section>
      <Button
        size="lg"
        className="w-full rounded-xl"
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
          <div className="divide-y divide-surface-line">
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
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-ink-muted">{k}</dt>
        <dd className="break-all text-[15px] font-medium text-ink">{v}</dd>
      </div>
      {onCopy && (
        <button type="button" onClick={onCopy} aria-label={`Copy ${k}`} className="rounded-full p-2 text-brand hover:bg-brand-soft">
          <Copy size={18} />
        </button>
      )}
    </div>
  );
}
