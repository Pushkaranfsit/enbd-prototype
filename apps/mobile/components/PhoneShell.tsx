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
      {/* Device shell: full-bleed on phones, framed handset when presented on a desktop. */}
      <div className="relative md:rounded-[54px] md:bg-gradient-to-b md:from-slate-700 md:via-slate-900 md:to-slate-800 md:p-[11px] md:shadow-[0_40px_80px_-24px_rgb(15,23,42,0.45),0_0_0_1px_rgb(255,255,255,0.08)_inset]">
        <div id="phone-frame" className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#f6f8fb] md:h-[min(860px,calc(100dvh-70px))] md:w-[390px] md:shrink-0 md:rounded-[44px]">
          <div className="pointer-events-none absolute left-1/2 top-2 z-[60] hidden h-[26px] w-[104px] -translate-x-1/2 rounded-full bg-black md:block" aria-hidden />
          {/* Desktop status bar; on Home it takes the canopy's top colour so the curved header sits flush with the frame. */}
          <div className={cx('hidden h-10 shrink-0 items-center justify-between px-8 pt-1 text-[12px] font-semibold tabular-nums md:flex', pathname === '/home' ? 'bg-brand text-white' : 'text-ink')} aria-hidden>
            <span>9:41</span>
            <span className={cx('rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider', pathname === '/home' ? 'bg-white/15 text-white/75' : 'bg-slate-900/5 text-ink-faint')}>Prototype</span>
          </div>
          <div id="phone-scroll" className={cx('app-canvas no-scrollbar w-full flex-1 overflow-y-auto overscroll-contain', showNav && 'pb-24')}>
            {ready && loaded ? (
              children
            ) : (
              <div className="flex h-full items-center justify-center" data-testid="loading">
                <span className="animate-pulse rounded-3xl border border-slate-200/70 bg-white p-3 shadow-[0_8px_30px_rgb(15,23,42,0.06)]">
                  <BrandLogo withName={false} size={56} />
                </span>
              </div>
            )}
          </div>
          {showNav && (
            <nav aria-label="Main" className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-4 pb-[max(12px,env(safe-area-inset-bottom))]">
              <div className="pointer-events-auto grid grid-cols-4 items-stretch overflow-hidden rounded-[26px] border border-white/70 bg-white/85 shadow-[0_10px_30px_-8px_rgb(15,23,42,0.18),0_1px_0_rgb(255,255,255,0.8)_inset] backdrop-blur-xl">
                {NAV.map((n) => {
                  const active = n.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
                  const Icon = n.icon;
                  return (
                    /* The whole slot is the link; the active pill is drawn inside it so it never shrinks the hit area. */
                    <Link
                      key={n.href}
                      href={n.href}
                      data-nav={n.href}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'group relative flex h-full min-h-[62px] w-full cursor-pointer select-none flex-col items-center justify-center gap-0.5 text-[11px] font-semibold outline-none transition-colors duration-200',
                        active ? 'text-brand' : 'text-ink-faint hover:text-ink-muted',
                      )}
                    >
                      <span
                        className={cx(
                          'pointer-events-none absolute inset-1.5 rounded-[20px] transition-all duration-200 group-focus-visible:ring-2 group-focus-visible:ring-brand-accent',
                          active ? 'bg-brand-soft' : 'bg-transparent group-hover:bg-slate-100/70 group-active:scale-95',
                        )}
                        aria-hidden
                      />
                      <Icon size={21} strokeWidth={active ? 2.4 : 1.9} className={cx('pointer-events-none relative transition-transform duration-200', active && '-translate-y-px')} />
                      <span className="pointer-events-none relative">{n.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          )}
        </div>
      </div>
      <DemoButton />
    </div>
  );
}
