import { redirect } from 'next/navigation';

/** Merged into Finance & Recon › Bank & settlement accounts. */
export default function Page() {
  redirect('/finance?tab=accounts');
}
