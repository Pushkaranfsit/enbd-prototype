'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { HelpCenter } from '@wallet/core/ui';
import { Screen } from '@/components/ui';

function HelpInner() {
  const params = useSearchParams();
  const router = useRouter();
  return (
    <Screen title="Help & info" back>
      <HelpCenter app="mobile" topicId={params.get('t') ?? undefined} onSelect={(id) => router.replace(`/help?t=${id}`)} />
    </Screen>
  );
}

export default function HelpPage() {
  return (
    <Suspense>
      <HelpInner />
    </Suspense>
  );
}
