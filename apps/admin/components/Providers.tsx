'use client';

import type { ReactNode } from 'react';
import { DemoStoreProvider } from '@wallet/core/store';
import { ToastProvider, ToolDrawerProvider } from '@wallet/core/ui';
import { AdminShell } from './AdminShell';
import { AdminSessionProvider } from './session';
import { AdminHeaderProvider } from './ui';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <DemoStoreProvider surface="admin">
      <ToastProvider>
        <ToolDrawerProvider>
          <AdminSessionProvider>
            <AdminHeaderProvider>
              <AdminShell>{children}</AdminShell>
            </AdminHeaderProvider>
          </AdminSessionProvider>
        </ToolDrawerProvider>
      </ToastProvider>
    </DemoStoreProvider>
  );
}
