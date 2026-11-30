import { z } from 'zod';

export const SITE_KINDS = {
  PRODUCTION: 'Site de production',
  WAREHOUSE: 'Dépôt / entrepôt',
  POINT_OF_SALE: 'Point de vente',
  OFFICE: 'Bureau / agence',
  OTHER: 'Autre'
} as const;
export type SiteKindKey = keyof typeof SITE_KINDS;

const text = (max: number) => z.string().trim().max(max).optional();

export const siteSchema = z.object({
  name: z.string().trim().min(2, 'Nom du site trop court.').max(120),
  code: text(20),
  kind: z.enum(Object.keys(SITE_KINDS) as [SiteKindKey, ...SiteKindKey[]]),
  city: text(120),
  address: text(240),
  phone: text(40),
  active: z.boolean().optional()
});

export const transferSchema = z
  .object({
    fromSiteId: z.string().min(1, 'Site de départ requis.'),
    toSiteId: z.string().min(1, 'Site d’arrivée requis.'),
    productId: z.string().min(1).optional(),
    materialId: z.string().min(1).optional(),
    quantity: z.coerce.number().positive('Quantité invalide.'),
    note: text(200)
  })
  .refine((value) => value.fromSiteId !== value.toSiteId, { message: 'Choisissez deux sites différents.' })
  .refine((value) => Boolean(value.productId) !== Boolean(value.materialId), { message: 'Choisissez un produit ou un intrant.' });

type SiteInput = Partial<z.infer<typeof siteSchema>>;

/** Données Prisma d'un site : champs texte vides → null, champs absents ignorés. */
export function siteData(input: SiteInput) {
  const blank = (value: string | undefined) => (value === undefined ? undefined : value || null);
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.kind !== undefined ? { kind: input.kind } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    code: blank(input.code),
    city: blank(input.city),
    address: blank(input.address),
    phone: blank(input.phone)
  };
}
