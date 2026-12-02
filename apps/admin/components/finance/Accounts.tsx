'use client';

import Link from 'next/link';
import { BANK_ACCOUNT_BY_CODE, bankMirrorRecon, fmtMoney } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { AwaitingTag, Badge, ToolButton } from '@wallet/core/ui';
import { Table, Td } from '@/components/ui';

export function AccountsView() {
  const { state } = useDemo();
  const rows = bankMirrorRecon(state);
  return (
    <div>
      <Table
        stickyHeader
        stickyFirstCol
        maxHeight="max-h-[calc(100vh-260px)]"
        head={[
          'Account',
          'Held at',
          'Role',
          { label: 'Opening', align: 'right' },
          { label: 'Bank-reported (closing)', align: 'right' },
          { label: 'Internal mirror', align: 'right' },
          { label: 'Variance', align: 'right' },
          { label: 'Matched', align: 'right' },
          { label: 'Unmatched', align: 'right' },
          { label: 'Timing diffs', align: 'right' },
          'Status',
        ]}
        minWidth={1180}
      >
        {rows.map((r) => {
          const def = BANK_ACCOUNT_BY_CODE[r.code];
          return (
            <tr key={r.code} className="hover:bg-slate-50/80">
              <Td>
                <Link href={`/accounts/${r.code}`} className="font-medium text-brand-accent hover:underline" data-testid={`acct-${r.code}`}>
                  {r.code} {def.name}
                </Link>
                {!def.dataSourceConfirmed && (
                  <div className="mt-1">
                    <AwaitingTag compact />
                  </div>
                )}
              </Td>
              <Td className="whitespace-nowrap">{def.heldAt}</Td>
              <Td className="max-w-[260px] text-[11px] text-ink-muted">{def.role}</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(r.opening)}</Td>
              <Td className="whitespace-nowrap text-right font-medium tabular-nums">{fmtMoney(r.bankBalance)}</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(r.mirrorBalance)}</Td>
              <Td className={`whitespace-nowrap text-right tabular-nums ${r.variance ? 'font-semibold text-rose-700' : 'text-ink-muted'}`}>{fmtMoney(r.variance)}</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{r.matched.length}</Td>
              <Td className={`whitespace-nowrap text-right tabular-nums ${r.unmatchedBank.length || r.ledgerWithoutBank.length ? 'font-semibold text-rose-700' : ''}`}>{r.unmatchedBank.length + r.ledgerWithoutBank.length}</Td>
              <Td className={`whitespace-nowrap text-right tabular-nums ${r.pending.length ? 'text-amber-700' : ''}`}>{r.pending.length}</Td>
              <Td className="whitespace-nowrap">
                <Badge tone={r.status === 'Reconciled' ? 'green' : r.status === 'Timing differences' ? 'amber' : 'red'}>{r.status}</Badge>
              </Td>
            </tr>
          );
        })}
      </Table>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        FAB data feed and the dedicated international account identity are to be confirmed. <ToolButton k="uc5.route" size="xs" />
      </div>
    </div>
  );
}
