'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BrandLogo, Button, useBrandTheme } from '@wallet/core/ui';
import { useSession } from '@/components/session';

export default function WelcomePage() {
  const theme = useBrandTheme('mobile');
  const { wallet } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (wallet) router.replace('/home');
  }, [wallet, router]);
  return (
    <div className="flex min-h-full flex-col bg-gradient-to-b from-brand to-brand-navy px-6 pb-10 pt-16 text-white">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="rounded-3xl bg-white p-3 shadow-lift">
          <BrandLogo withName={false} size={64} />
        </span>
        <h1 className="mt-6 text-2xl font-semibold">{theme.mobileAppName}</h1>
      </div>
      <div className="space-y-3">
        <Link href="/onboarding" className="block">
          <Button size="lg" className="w-full rounded-xl bg-white !text-brand hover:bg-white/90" data-testid="create-account">
            Create account
          </Button>
        </Link>
        <Link href="/signin" className="block">
          <Button size="lg" variant="ghost" className="w-full rounded-xl !text-white ring-1 ring-white/40 hover:bg-white/10" data-testid="sign-in">
            Sign in
          </Button>
        </Link>
      </div>
    </div>
  );
}
