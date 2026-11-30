import { z } from 'zod';
import { linesSchema } from '@/lib/billing/lines';

export const PURCHASING_ROLES = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS'] as const;

export const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Nom du fournisseur trop court.').max(160),
  category: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(160).optional(),
  address: z.string().trim().max(240).optional(),
  taxId: z.string().trim().max(60).optional(),
  active: z.boolean().optional()
});

type SupplierInput = Partial<z.infer<typeof supplierSchema>>;

/** Champs texte vides → null, pour effacer une valeur. */
export function supplierData(input: SupplierInput) {
  const blank = (value: string | undefined) => (value === undefined ? undefined : value || null);
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    category: blank(input.category),
    phone: blank(input.phone),
    email: blank(input.email),
    address: blank(input.address),
    taxId: blank(input.taxId),
    ...(input.active !== undefined ? { active: input.active } : {})
  };
}

export const purchaseOrderSchema = z.object({
  supplierId: z.string().min(1, 'Choisissez un fournisseur.'),
  expectedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(500).optional(),
  lines: linesSchema,
  /** Ajouter la TVA récupérable aux prix hors taxes */
  applyVat: z.boolean().optional(),
  clientId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional()
});

export const purchaseActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('receive'),
    lines: z.array(z.object({ lineId: z.string().min(1), quantity: z.coerce.number().positive() })).min(1, 'Indiquez au moins une quantité reçue.')
  }),
  z.object({ action: z.literal('cancel') }),
  z.object({
    action: z.literal('pay'),
    amount: z.coerce.number().positive('Montant invalide.'),
    reference: z.string().trim().max(120).optional()
  })
]);
