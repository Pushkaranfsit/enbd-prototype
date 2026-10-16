import { redirect } from 'next/navigation';

/** Merged: business rules are in Branding & Config › Business rules. */
export default function Page() {
  redirect('/branding?tab=rules');
}
