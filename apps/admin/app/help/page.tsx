'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { HelpCenter } from '@wallet/core/ui';
import { PageHeader } from '@/components/ui';

function HelpInner() {
  const params = useSearchParams();
  const router = useRouter();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Help & info" />
      <HelpCenter app="admin" topicId={params.get('t') ?? undefined} onSelect={(id) => router.replace(`/help?t=${id}`)} />
    </div>
  );
}

export default function HelpPage() {
  return (
    <Suspense>
      <HelpInner />
    </Suspense>
  );
}
