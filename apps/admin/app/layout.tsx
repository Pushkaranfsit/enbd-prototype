import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { brand, brandCssVariables } from '@wallet/core';
import { Providers } from '@/components/Providers';
import './globals.css';

export const metadata: Metadata = {
  title: `${brand.adminAppName} — Prototype`,
  description: `Admin web panel prototype (simulated). ${brand.disclaimer}`,
  icons: { icon: brand.favicon },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={brandCssVariables() as CSSProperties}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
