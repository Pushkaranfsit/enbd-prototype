'use client';

import { Landmark, Wallet } from 'lucide-react';
import { ListItem, Screen, Section } from '@/components/ui';

export default function SendPage() {
  return (
    <Screen title="Send money" back="/home" info="send-wallet">
      <Section className="!py-1">
        <div className="divide-y divide-surface-line">
          <ListItem href="/send/wallet" icon={<Wallet size={20} />} label="To a wallet" sub="Mobile number or QR · instant" testid="send-wallet" />
          <ListItem href="/send/bank" icon={<Landmark size={20} />} label="To a bank account" sub="Any UAE IBAN" testid="send-bank" />
        </div>
      </Section>
    </Screen>
  );
}
