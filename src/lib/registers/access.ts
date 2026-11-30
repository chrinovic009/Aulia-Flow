import { z } from 'zod';
import { fieldListSchema, slugifyKey, type FieldDefinition } from './fields';

/** Rôles d'une entreprise (le rôle AULIA reste sur la plateforme). */
export const TENANT_ROLES = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export type RegisterAccess = { viewRoles: readonly string[]; editRoles: readonly string[]; active?: boolean };

/** Le DG voit et modifie tout ; un rôle autorisé en écriture peut aussi lire. */
export function canViewRegister(role: string, register: RegisterAccess) {
  if (role === 'DG') return true;
  if (register.active === false) return false;
  return register.viewRoles.includes(role) || register.editRoles.includes(role);
}

export function canEditRegister(role: string, register: RegisterAccess) {
  if (role === 'DG') return true;
  if (register.active === false) return false;
  return register.editRoles.includes(role);
}

export const registerTypeSchema = z.object({
  name: z.string().trim().min(2, 'Donnez un nom au registre.').max(80),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(30).optional(),
  fields: fieldListSchema,
  viewRoles: z.array(z.enum(TENANT_ROLES)).default([]),
  editRoles: z.array(z.enum(TENANT_ROLES)).default([]),
  active: z.boolean().optional()
});
export type RegisterTypeInput = z.infer<typeof registerTypeSchema>;

/** Identifiant d'URL unique parmi ceux déjà pris. */
export function uniqueRegisterSlug(name: string, taken: readonly string[]) {
  const base = slugifyKey(name).replace(/_/g, '-');
  const blocked = [...taken, 'types', 'entries', 'nouveau'];
  let slug = base;
  for (let i = 2; blocked.includes(slug); i += 1) slug = `${base}-${i}`;
  return slug;
}

/** Lit la colonne JSON `fields` en tolérant une valeur abîmée. */
export function readFields(value: unknown): FieldDefinition[] {
  const parsed = fieldListSchema.safeParse(value);
  return parsed.success ? (parsed.data as FieldDefinition[]) : [];
}
