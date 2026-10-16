'use client';

import type { ReactNode } from 'react';
import { DemoStoreProvider } from '@wallet/core/store';
import { ToastProvider, ToolDrawerProvider } from '@wallet/core/ui';
import { AdminShell } from './AdminShell';
import { AdminSessionProvider } from './session';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <DemoStoreProvider surface="admin">
      <ToastProvider>
        <ToolDrawerProvider>
          <AdminSessionProvider>
            <AdminShell>{children}</AdminShell>
          </AdminSessionProvider>
        </ToolDrawerProvider>
      </ToastProvider>
    </DemoStoreProvider>
  );
}
