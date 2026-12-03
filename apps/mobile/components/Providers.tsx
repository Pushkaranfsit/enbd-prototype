'use client';

import type { ReactNode } from 'react';
import { DemoStoreProvider } from '@wallet/core/store';
import { ToastProvider, ToolDrawerProvider } from '@wallet/core/ui';
import { OutcomesProvider } from './demo';
import { SessionProvider } from './session';
import { PhoneShell } from './PhoneShell';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <DemoStoreProvider surface="mobile">
      <ToastProvider>
        <ToolDrawerProvider variant="sheet" hostId="phone-frame">
          <SessionProvider>
            <OutcomesProvider>
              <PhoneShell>{children}</PhoneShell>
            </OutcomesProvider>
          </SessionProvider>
        </ToolDrawerProvider>
      </ToastProvider>
    </DemoStoreProvider>
  );
}
