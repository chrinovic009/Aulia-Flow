import { z } from 'zod';

/**
 * Lignes de facture ou de bon de commande : calculs exacts en centimes et
 * millièmes pour éviter les erreurs d'arrondi des nombres flottants.
 */
export const lineInputSchema = z.object({
  description: z.string().trim().min(1, 'Chaque ligne doit avoir une désignation.').max(200),
  quantity: z.coerce.number().positive('La quantité doit être positive.').max(1e9),
  unitPrice: z.coerce.number().min(0, 'Le prix unitaire ne peut pas être négatif.').max(1e13),
  productId: z.string().min(1).optional(),
  materialId: z.string().min(1).optional()
});
export type LineInput = z.infer<typeof lineInputSchema>;

export const linesSchema = z.array(lineInputSchema).min(1, 'Ajoutez au moins une ligne.').max(100);

const toMilli = (value: number) => Math.round(value * 1000);
const toCents = (value: number) => Math.round(value * 100);

/** Montant d'une ligne, arrondi au centime. */
export function lineAmount(quantity: number, unitPrice: number) {
  // quantité en millièmes × prix en centimes → centimes × 1000
  return Math.round((toMilli(quantity) * toCents(unitPrice)) / 1000) / 100;
}

export function computeLines<T extends { quantity: number; unitPrice: number }>(lines: T[]) {
  const withAmounts = lines.map((line) => ({ ...line, amount: lineAmount(line.quantity, line.unitPrice) }));
  const totalCents = withAmounts.reduce((sum, line) => sum + toCents(line.amount), 0);
  return { lines: withAmounts, total: totalCents / 100 };
}

/** Numéro lisible : PREFIXE-AAAAMMJJ-XXXXXX. */
export function documentNumber(prefix: string, now = new Date(), random = crypto.randomUUID()) {
  return `${prefix}-${now.toISOString().slice(0, 10).replaceAll('-', '')}-${random.replaceAll('-', '').slice(0, 6).toUpperCase()}`;
}

/** Statut d'un bon de commande d'après les quantités reçues. */
export function receptionStatus(lines: { quantity: number; receivedQty: number }[]): 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' {
  const received = lines.filter((line) => line.receivedQty > 0).length;
  if (received === 0) return 'ORDERED';
  return lines.every((line) => toMilli(line.receivedQty) >= toMilli(line.quantity)) ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
}
