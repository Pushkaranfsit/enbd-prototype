import { redirect } from 'next/navigation';

/** Merged: the customer list is replaced by an exact-ID lookup in Investigate (data minimisation). */
export default function Page() {
  redirect('/investigate');
}
