/** Rapport de caisse (Z) : totaux par mode, espèces attendues, écart. Pur et testable. */
export type PosPayment = { amount: number; mode: string; refund: boolean };

export function summarizeDay(payments: PosPayment[], countedCash: number) {
  const byMode: Record<string, number> = {};
  let tickets = 0;
  let refunds = 0;
  for (const p of payments) {
    byMode[p.mode] = Math.round(((byMode[p.mode] ?? 0) + p.amount) * 100) / 100;
    if (p.refund) refunds += 1;
    else tickets += 1;
  }
  const total = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const expectedCash = byMode.CASH ?? 0;
  return { byMode, tickets, refunds, total, expectedCash, difference: Math.round((countedCash - expectedCash) * 100) / 100 };
}
