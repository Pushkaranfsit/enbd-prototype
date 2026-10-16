/** Journal templates aligned to the client flows (Part E §23). Codes proposed — not client-confirmed. */
export interface JournalTemplate {
  useCase: string;
  step: string;
  debit: string;
  credit: string;
  bank: string;
  awaiting?: boolean;
  toolKey: string;
}

export const JOURNAL_TEMPLATES: JournalTemplate[] = [
  { useCase: 'UC1', step: 'T+0 capture, wallet credited', debit: '1200 Acquirer receivable', credit: '2100 Wallet', bank: 'No', toolKey: 'uc1.credit' },
  { useCase: 'UC1', step: 'T+0 Pre-fund funds Safeguard', debit: '1100 Safeguard', credit: '1110 Pre-fund', bank: 'Yes', toolKey: 'uc1.prefund' },
  { useCase: 'UC1', step: 'T+1 acquirer settles into Collection (net of MDR)', debit: '1120 Collection + 5100 MDR', credit: '1200 Acquirer receivable', bank: 'Yes', toolKey: 'uc1.settle' },
  { useCase: 'UC1', step: 'T+1 Collection refills Pre-fund', debit: '1110 Pre-fund', credit: '1120 Collection', bank: 'Yes', toolKey: 'uc1.refill' },
  { useCase: 'UC2', step: 'T+0 credit into VIBAN Pool', debit: '1130 VIBAN Pool', credit: '2105 VIBAN clearing', bank: 'Yes', toolKey: 'uc2.incoming' },
  { useCase: 'UC2', step: 'T+0 VIBAN matched, wallet credited', debit: '2105 VIBAN clearing', credit: '2100 Wallet (or 2300 Suspense)', bank: 'No', toolKey: 'uc2.credit' },
  { useCase: 'UC2', step: 'T+0 VIBAN Pool funds Safeguard', debit: '1100 Safeguard', credit: '1130 VIBAN Pool', bank: 'Yes', toolKey: 'uc2.sweep' },
  { useCase: 'UC3', step: 'Transfer submitted', debit: '2100 Wallet', credit: '2110 Transfer in transit + 2500 Fee payable', bank: 'No', toolKey: 'uc3.submit' },
  { useCase: 'UC3', step: 'T+0 Pre-fund pays value + fee', debit: '2110 + 2500', credit: '1110 Pre-fund', bank: 'Yes (fee destination to be confirmed)', toolKey: 'uc3.prefund' },
  { useCase: 'UC3', step: 'T+1 Safeguard refills Pre-fund (value + fee)', debit: '1110 Pre-fund', credit: '1100 Safeguard', bank: 'Yes', toolKey: 'uc3.refill' },
  { useCase: 'UC4', step: 'T+0 cashback granted', debit: '5200 Cashback expense', credit: '2100 Wallet', bank: 'No', toolKey: 'uc4.available' },
  { useCase: 'UC4', step: 'T+0 Operational funds Safeguard', debit: '1100 Safeguard', credit: '1140 Operational', bank: 'Yes', toolKey: 'uc4.funding' },
  { useCase: 'UC5', step: 'Authorization', debit: '— (hold only)', credit: '—', bank: 'No', toolKey: 'uc5.auth' },
  { useCase: 'UC5', step: 'T+2 file processed, final debit', debit: '2100 Wallet', credit: '2200 Visa payable', bank: 'No', toolKey: 'uc5.file' },
  { useCase: 'UC5', step: 'T+2 Safeguard funds Visa Settlement', debit: '1150 Visa Settlement', credit: '1100 Safeguard', bank: 'Yes', toolKey: 'uc5.safeguard' },
  { useCase: 'UC5', step: 'Domestic to FAB, then settled', debit: '1160 FAB, then 2200 Visa payable', credit: '1150 Visa Settlement, then 1160 FAB', bank: 'Yes', toolKey: 'uc5.route' },
  { useCase: 'UC5', step: 'International auto-debited', debit: '2200 Visa payable', credit: '1170 International settlement', bank: 'Yes (how 1170 is funded: to be confirmed)', toolKey: 'uc5.route' },
  { useCase: 'UC5', step: 'Visa fees (monthly/quarterly)', debit: '5300 Visa fees', credit: '1140 Operational', bank: 'Yes', toolKey: 'uc5.visa_fees' },
  { useCase: 'UC5', step: 'Interchange and fee revenue', debit: '1140 Operational', credit: '4200 Interchange income / 4100 Fee income', bank: 'Yes', toolKey: 'uc5.interchange' },
  { useCase: 'UC5', step: 'Refund file processed (T+1)', debit: '1210 Visa refund receivable', credit: '2130 Refund pending', bank: 'No', toolKey: 'uc5r.file' },
  { useCase: 'UC5', step: 'Refund lands in FAB (domestic) or Visa Settlement (international)', debit: '1160 or 1150', credit: '1210 Visa refund receivable', bank: 'Yes', toolKey: 'uc5r.land' },
  { useCase: 'UC5', step: 'Refund moved to Safeguard', debit: '1100 Safeguard', credit: '1160 or 1150', bank: 'Yes', toolKey: 'uc5r.safeguard' },
  { useCase: 'UC5', step: 'Operational returns interchange/fee revenue', debit: '4200 / 4100 (reversal), then 1100 Safeguard', credit: '2130 Refund pending, then 1140 Operational', bank: 'Yes (amount and purpose to be confirmed)', toolKey: 'uc5r.operational' },
  { useCase: 'UC5', step: 'Customer credited', debit: '2130 Refund pending', credit: '2100 Wallet', bank: 'No', toolKey: 'uc5r.credit' },
  { useCase: 'UC6', step: 'P2P', debit: '2100 Sender wallet', credit: '2100 Recipient wallet', bank: 'No', toolKey: 'uc6.post' },
  // Additional journals — Business rule awaiting client confirmation
  { useCase: 'UC1', step: 'T+1 Operational covers the Pre-fund (MDR) gap', debit: '1110 Pre-fund', credit: '1140 Operational', bank: 'Yes', awaiting: true, toolKey: 'uc1.mdrgap' },
  { useCase: 'UC4', step: 'Cashback earned, pending', debit: '5200 Cashback expense', credit: '2400 Cashback pending', bank: 'No', awaiting: true, toolKey: 'uc4.pending' },
  { useCase: 'UC4', step: 'Cashback becomes available', debit: '2400 Cashback pending', credit: '2100 Wallet', bank: 'No (Operational → Safeguard follows)', awaiting: true, toolKey: 'uc4.available' },
  { useCase: 'UC4', step: 'Clawback before available', debit: '2400 Cashback pending', credit: '5200 Cashback expense', bank: 'No', awaiting: true, toolKey: 'uc4.cancel' },
  { useCase: 'UC4', step: 'Clawback after available', debit: '2100 Wallet', credit: '5200 Cashback expense', bank: 'No', awaiting: true, toolKey: 'uc4.clawback' },
  { useCase: 'UC4', step: 'Clawed-back money returned', debit: '1140 Operational', credit: '1100 Safeguard', bank: 'Yes', awaiting: true, toolKey: 'uc4.clawback_return' },
];
