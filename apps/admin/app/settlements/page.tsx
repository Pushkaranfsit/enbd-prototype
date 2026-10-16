import { redirect } from 'next/navigation';

/** Merged into Finance & Recon › Settlements. */
export default function Page() {
  redirect('/finance?tab=settlements');
}
