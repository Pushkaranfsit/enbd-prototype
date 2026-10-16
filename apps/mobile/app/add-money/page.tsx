'use client';

import { CreditCard, Landmark } from 'lucide-react';
import { ListItem, Screen, Section } from '@/components/ui';

export default function AddMoneyPage() {
  return (
    <Screen title="Add money" back="/home" info="add-card">
      <Section className="!py-1">
        <div className="divide-y divide-surface-line">
          <ListItem href="/add-money/card" icon={<CreditCard size={20} />} label="Debit or credit card" sub="Instant" testid="add-card" />
          <ListItem href="/add-money/bank" icon={<Landmark size={20} />} label="Bank transfer" sub="To your wallet IBAN" testid="add-bank" />
        </div>
      </Section>
    </Screen>
  );
}
