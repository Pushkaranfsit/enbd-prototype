import { redirect } from 'next/navigation';

/** Merged into Finance & Recon › Ledger. */
export default function Page() {
  redirect('/finance?tab=ledger');
}
