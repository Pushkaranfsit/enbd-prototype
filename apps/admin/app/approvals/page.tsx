import { redirect } from 'next/navigation';

/** Merged: maker-checker approvals are in the Exception Queue (Awaiting approval) and the Work Queue. */
export default function Page() {
  redirect('/exceptions?view=approvals');
}
