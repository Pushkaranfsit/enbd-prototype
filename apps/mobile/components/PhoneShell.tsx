'use client';

import { CreditCard, Gift, Home, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useDemo } from '@wallet/core/store';
import { BrandLogo, BrandRuntime, cx, useToast } from '@wallet/core/ui';
import { DemoButton } from './demo';
import { useSession } from './session';

const OPEN_ROUTES = ['/', '/onboarding', '/signin', '/help'];
const NAV = [
  { href: '/home', label: 'Home', icon: Home, match: ['/home', '/activity', '/tx', '/add-money', '/send', '/receive', '/notifications'] },
  { href: '/card', label: 'Card', icon: CreditCard, match: ['/card'] },
  { href: '/cashback', label: 'Rewards', icon: Gift, match: ['/cashback'] },
  { href: '/profile', label: 'Profile', icon: UserRound, match: ['/profile', '/help'] },
];

export function PhoneShell({ children }: { children: ReactNode }) {
  const { ready, notice, clearNotice } = useDemo();
  const { customer, wallet, loaded } = useSession();
  const pathname = usePathname() || '/';
  const router = useRouter();
  const toast = useToast();
  const isOpenRoute = OPEN_ROUTES.includes(pathname);

  useEffect(() => {
    if (notice) {
      toast(notice, 'success');
      clearNotice();
    }
  }, [notice, toast, clearNotice]);

  useEffect(() => {
    if (ready && loaded && !isOpenRoute && !wallet) router.replace(customer ? '/onboarding' : '/');
  }, [ready, loaded, isOpenRoute, wallet, customer, router]);

  useEffect(() => {
    document.getElementById('phone-scroll')?.scrollTo({ top: 0 });
  }, [pathname]);

  const showNav = ready && wallet && !['/', '/onboarding', '/signin'].includes(pathname);

  return (
    <div className="min-h-[100dvh] md:flex md:items-center md:justify-center md:p-6">
      <BrandRuntime target="mobile" />
      <div id="phone-frame" className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-surface-muted md:h-[min(860px,calc(100dvh-48px))] md:w-[392px] md:shrink-0 md:rounded-[44px] md:border-[10px] md:border-slate-900 md:shadow-lift">
        <div className="hidden h-7 shrink-0 items-center justify-between bg-surface-muted px-6 text-[11px] font-semibold text-ink md:flex" aria-hidden>
          <span>9:41</span>
          <span className="font-medium text-ink-faint">Prototype</span>
        </div>
        <div id="phone-scroll" className="scrollbar-thin flex-1 overflow-y-auto">
          {ready && loaded ? (
            children
          ) : (
            <div className="flex h-full items-center justify-center" data-testid="loading">
              <span className="animate-pulse">
                <BrandLogo withName={false} size={56} />
              </span>
            </div>
          )}
        </div>
        {showNav && (
          <nav aria-label="Main" className="grid grid-cols-4 border-t border-surface-line bg-white pb-[env(safe-area-inset-bottom)]">
            {NAV.map((n) => {
              const active = n.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
              const Icon = n.icon;
              return (
                <Link key={n.href} href={n.href} data-nav={n.href} className={cx('flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-medium', active ? 'text-brand' : 'text-ink-faint')}>
                  <Icon size={21} strokeWidth={active ? 2.4 : 2} />
                  {n.label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
      <DemoButton />
    </div>
  );
}
