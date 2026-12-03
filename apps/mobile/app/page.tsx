'use client';

import { Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BrandLogo, useBrandTheme } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Button } from '@/components/ui';

/** Decorative, text-free card stack for the welcome hero (the welcome screen stays word-light by design). */
function HeroCards() {
  return (
    <div className="relative mx-auto h-[190px] w-[270px]" aria-hidden>
      <div className="absolute left-6 top-0 h-[150px] w-[236px] -rotate-[8deg] rounded-[20px] border border-white/15 bg-white/10 backdrop-blur-md" />
      <div className="hero-surface noise sheen absolute bottom-0 left-0 h-[160px] w-[252px] rotate-[3deg] rounded-[20px] p-4">
        <span className="block h-6 w-8 rounded-md bg-gradient-to-br from-amber-100 via-amber-300 to-amber-500 shadow-[inset_0_1px_0_rgb(255,255,255,0.6)]" />
        <span className="mt-6 flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="flex gap-1">
              {[0, 1, 2, 3].map((j) => (
                <span key={j} className="h-1.5 w-1.5 rounded-full bg-white/70" />
              ))}
            </span>
          ))}
        </span>
        <span className="absolute bottom-4 left-4 h-1.5 w-20 rounded-full bg-white/40" />
        <span className="absolute bottom-3.5 right-4 h-4 w-10 rounded bg-white/80 [mask:linear-gradient(90deg,#000_60%,transparent)]" />
      </div>
    </div>
  );
}

const TRUST = [
  { icon: ShieldCheck, label: 'Protected account' },
  { icon: Fingerprint, label: 'UAE Pass identity verification' },
  { icon: LockKeyhole, label: 'Password-protected balances' },
];

export default function WelcomePage() {
  const theme = useBrandTheme('mobile');
  const { wallet } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (wallet) router.replace('/home');
  }, [wallet, router]);
  return (
    <div className="hero-surface noise relative flex min-h-full flex-col !rounded-none !border-0 px-6 pb-10 pt-12">
      <span className="pointer-events-none absolute -left-24 top-24 -z-10 h-72 w-72 rounded-full bg-brand-teal/25 blur-3xl" aria-hidden />
      <span className="pointer-events-none absolute -right-24 bottom-40 -z-10 h-72 w-72 rounded-full bg-brand-accent/25 blur-3xl" aria-hidden />

      <div className="flex justify-center">
        <span className="rounded-[22px] border border-white/20 bg-white p-2.5 shadow-[0_12px_30px_-10px_rgb(0,0,0,0.45)]">
          <BrandLogo withName={false} size={44} />
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
        <div className="animate-rise-in">
          <HeroCards />
        </div>
        <h1 className="animate-rise-in mt-10 text-[28px] font-bold leading-tight tracking-tight [animation-delay:80ms]">{theme.mobileAppName}</h1>
        <ul className="animate-rise-in mt-5 flex items-center gap-2.5 [animation-delay:140ms]">
          {TRUST.map(({ icon: Icon, label }) => (
            <li key={label} aria-label={label} title={label} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white/85 backdrop-blur-md">
              <Icon size={18} aria-hidden />
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3">
        <Link href="/onboarding" className="block">
          <Button size="lg" className="w-full !rounded-full !bg-white !text-brand shadow-[0_12px_30px_-10px_rgb(0,0,0,0.5)] hover:!bg-white/90" data-testid="create-account">
            Create account
          </Button>
        </Link>
        <Link href="/signin" className="block">
          <Button size="lg" variant="ghost" className="w-full !rounded-full border border-white/25 bg-white/5 !text-white backdrop-blur-md hover:!bg-white/10" data-testid="sign-in">
            Sign in
          </Button>
        </Link>
      </div>
    </div>
  );
}
