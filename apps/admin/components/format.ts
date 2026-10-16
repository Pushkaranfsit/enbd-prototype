export function kycTone(v: string): 'green' | 'red' | 'amber' | 'slate' {
  return ['verified', 'cleared', 'approved', 'active'].includes(v) ? 'green' : ['failed', 'rejected', 'cancelled', 'closed'].includes(v) ? 'red' : v === 'not_started' ? 'slate' : 'amber';
}
