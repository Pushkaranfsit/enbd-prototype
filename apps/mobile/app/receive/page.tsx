'use client';

import { Landmark, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { useToast } from '@wallet/core/ui';
import { useSession } from '@/components/session';
import { Button, Screen } from '@/components/ui';

/** Decorative QR-style code (simulated). Production: a signed payment QR from the platform. */
function QrArt({ seed }: { seed: string }) {
  const n = 25;
  const cells = useMemo(() => {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const out: boolean[] = [];
    for (let i = 0; i < n * n; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      out.push((h & 7) < 3);
    }
    return out;
  }, [seed]);
  const finder = (x: number, y: number) => {
    const inBox = (ox: number, oy: number) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    for (const [ox, oy] of [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ]) {
      if (inBox(ox, oy)) {
        const dx = x - ox;
        const dy = y - oy;
        return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) ? 1 : 0;
      }
    }
    return -1;
  };
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="h-56 w-56" role="img" aria-label="Your payment QR code" shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      {Array.from({ length: n * n }, (_, i) => {
        const x = i % n;
        const y = Math.floor(i / n);
        const f = finder(x, y);
        const on = f === -1 ? cells[i] : f === 1;
        return on ? <rect key={i} x={x} y={y} width={1} height={1} fill="rgb(var(--brand-navy))" /> : null;
      })}
    </svg>
  );
}

export default function ReceivePage() {
  const { customer: c, wallet: w } = useSession();
  const toast = useToast();
  if (!c || !w) return null;
  return (
    <Screen title="Receive money" back="/home" info="send-wallet">
      <section className="hero-surface noise sheen flex flex-col items-center rounded-[28px] px-5 pb-6 pt-7">
        <div className="rounded-[24px] bg-white p-3 shadow-[0_18px_40px_-18px_rgb(0,0,0,0.6)]" data-testid="my-qr">
          <QrArt seed={w.id} />
        </div>
        <div className="mt-4 text-lg font-semibold tracking-tight">{c.name}</div>
        <div className="text-xs text-white/70">Scan to send me money</div>
      </section>
      <Button
        size="lg"
        className="w-full"
        onClick={async () => {
          const text = `Send me money in the wallet app: ${c.name}`;
          try {
            if (navigator.share) await navigator.share({ title: 'Pay me', text });
            else {
              await navigator.clipboard.writeText(text);
              toast('Link copied', 'success');
            }
          } catch {
            /* cancelled */
          }
        }}
      >
        <Share2 size={18} /> Share
      </Button>
      <Link href="/add-money/bank" className="flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold text-brand transition hover:bg-brand-soft">
        <Landmark size={16} /> My IBAN for bank transfers
      </Link>
    </Screen>
  );
}
