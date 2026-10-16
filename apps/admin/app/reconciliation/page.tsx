import { redirect } from 'next/navigation';

/** Merged into Finance & Recon › Reconciliation. */
export default function Page() {
  redirect('/finance?tab=recon');
}
