import { z } from 'zod';
import { CURRENCIES, MODULE_KEYS, SECTOR_KEYS, SIZE_LABELS, VOCABULARY_KEYS } from '@/lib/organization/catalog';

const vocabularyShape = Object.fromEntries(VOCABULARY_KEYS.map((key) => [key, z.string().trim().max(80).optional()])) as Record<
  (typeof VOCABULARY_KEYS)[number],
  z.ZodOptional<z.ZodString>
>;

/** Paramètres modifiables d'une entreprise (par son DG ou par la plateforme AULIA). */
export const organizationSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  sector: z.enum(SECTOR_KEYS),
  size: z.enum(Object.keys(SIZE_LABELS) as [keyof typeof SIZE_LABELS, ...(keyof typeof SIZE_LABELS)[]]),
  modules: z.array(z.enum(MODULE_KEYS)).max(MODULE_KEYS.length),
  baseCurrency: z.enum(Object.keys(CURRENCIES) as [keyof typeof CURRENCIES, ...(keyof typeof CURRENCIES)[]]),
  city: z.string().trim().max(120).optional(),
  country: z.string().trim().length(2).toUpperCase().optional(),
  vocabulary: z.object(vocabularyShape).partial().default({})
});
export type OrganizationSettingsInput = z.infer<typeof organizationSettingsSchema>;

/** Ne garde que les termes réellement personnalisés. */
export function cleanVocabulary(vocabulary: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(vocabulary).filter(([, value]) => typeof value === 'string' && value.trim()));
}
