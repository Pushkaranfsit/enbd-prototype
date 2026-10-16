import { redirect } from 'next/navigation';

/** Merged: transaction monitoring is an exact-ID lookup in Investigate; counts by use case are on the Dashboard. */
export default function Page() {
  redirect('/investigate');
}
