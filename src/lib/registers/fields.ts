/**
 * Registres sur mesure : chaque entreprise décrit ses propres fiches (patients,
 * élèves, chambres, biens, contrats, dossiers…) avec des champs typés. Ce module
 * pur valide la définition des champs et le contenu des fiches.
 */
import { z } from 'zod';

export const FIELD_TYPES = {
  text: 'Texte court',
  textarea: 'Texte long',
  number: 'Nombre',
  money: 'Montant',
  date: 'Date',
  datetime: 'Date et heure',
  select: 'Liste de choix',
  boolean: 'Oui / non',
  phone: 'Téléphone',
  email: 'E-mail'
} as const;
export type FieldType = keyof typeof FIELD_TYPES;

/** Icônes proposées pour les registres (clés du jeu d'icônes de l'application). */
export const REGISTER_ICONS = {
  forms: 'Fiche',
  user: 'Personne',
  teams: 'Groupe',
  workspace: 'Lieu',
  product: 'Objet',
  billing: 'Argent',
  kanban: 'Suivi',
  check: 'Contrôle',
  settings: 'Équipement',
  calendar: 'Agenda'
} as const;

export type FieldDefinition = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  unit?: string;
  help?: string;
};

export function slugifyKey(value: string) {
  return (
    value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'champ'
  );
}

export const fieldDefinitionSchema = z
  .object({
    key: z.string().trim().regex(/^[a-z0-9_]{1,40}$/, 'Identifiant de champ invalide.'),
    label: z.string().trim().min(1, 'Chaque champ doit avoir un libellé.').max(80),
    type: z.enum(Object.keys(FIELD_TYPES) as [FieldType, ...FieldType[]]),
    required: z.boolean().optional(),
    options: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
    unit: z.string().trim().max(20).optional(),
    help: z.string().trim().max(200).optional()
  })
  .refine((field) => field.type !== 'select' || (field.options?.length ?? 0) > 0, { message: 'Une liste de choix doit avoir au moins une option.' });

export const fieldListSchema = z
  .array(fieldDefinitionSchema)
  .min(1, 'Ajoutez au moins un champ.')
  .max(40, '40 champs au maximum.')
  .refine((fields) => new Set(fields.map((field) => field.key)).size === fields.length, { message: 'Deux champs ont le même identifiant.' });

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function valueSchema(field: FieldDefinition): z.ZodType<unknown> {
  switch (field.type) {
    case 'number':
    case 'money':
      return z.coerce.number().finite();
    case 'date':
      return z.string().regex(ISO_DATE, 'Date invalide (AAAA-MM-JJ).');
    case 'datetime':
      return z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Date et heure invalides.');
    case 'select':
      return z.enum((field.options ?? ['']) as [string, ...string[]]);
    case 'boolean':
      return z.preprocess((value) => value === true || value === 'true' || value === 'on' || value === 'oui', z.boolean());
    case 'email':
      return z.string().trim().email('Adresse e-mail invalide.');
    case 'phone':
      return z.string().trim().regex(/^[+0-9 ().-]{6,25}$/, 'Numéro de téléphone invalide.');
    case 'textarea':
      return z.string().trim().max(4000);
    default:
      return z.string().trim().max(300);
  }
}

const isEmpty = (value: unknown) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

/**
 * Valide une fiche selon la définition de son registre. Les champs inconnus sont
 * ignorés ; les champs vides facultatifs sont retirés.
 */
export function validateEntry(fields: FieldDefinition[], input: Record<string, unknown>):
  | { success: true; data: Record<string, unknown> }
  | { success: false; errors: Record<string, string> } {
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const raw = input[field.key];
    if (field.type !== 'boolean' && isEmpty(raw)) {
      if (field.required) errors[field.key] = `${field.label} est obligatoire.`;
      continue;
    }
    const parsed = valueSchema(field).safeParse(raw);
    if (!parsed.success) errors[field.key] = parsed.error.issues[0]?.message ?? `${field.label} est invalide.`;
    else data[field.key] = parsed.data;
  }
  return Object.keys(errors).length ? { success: false, errors } : { success: true, data };
}

/** Titre lisible d'une fiche : les deux premiers champs texte remplis. */
export function entryTitle(fields: FieldDefinition[], data: Record<string, unknown>) {
  const parts = fields
    .filter((field) => ['text', 'phone', 'email', 'select', 'date'].includes(field.type))
    .map((field) => data[field.key])
    .filter((value): value is string => typeof value === 'string' && value.trim() !== '')
    .slice(0, 2);
  return (parts.join(' — ') || 'Fiche sans titre').slice(0, 200);
}

/** Affichage d'une valeur dans un tableau ou un export. */
export function formatFieldValue(field: FieldDefinition, value: unknown, formatMoney?: (n: number) => string) {
  if (value === undefined || value === null || value === '') return '—';
  switch (field.type) {
    case 'boolean':
      return value ? 'Oui' : 'Non';
    case 'money':
      return formatMoney ? formatMoney(Number(value)) : String(value);
    case 'number':
      return `${new Intl.NumberFormat('fr-FR').format(Number(value))}${field.unit ? ` ${field.unit}` : ''}`;
    case 'date':
      return new Intl.DateTimeFormat('fr-FR').format(new Date(`${String(value)}T00:00:00`));
    case 'datetime':
      return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(String(value)));
    default:
      return String(value);
  }
}

/** Export CSV (séparateur « ; », compatible Excel en français). */
export function toCsv(fields: FieldDefinition[], rows: { data: Record<string, unknown>; createdAt: string | Date }[]) {
  const escape = (value: string) => (/[";\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const header = [...fields.map((field) => field.label), 'Créée le'].map(escape).join(';');
  const lines = rows.map((row) =>
    [
      ...fields.map((field) => {
        const value = row.data[field.key];
        if (value === undefined || value === null) return '';
        if (field.type === 'boolean') return value ? 'Oui' : 'Non';
        return String(value);
      }),
      new Date(row.createdAt).toISOString().slice(0, 10)
    ]
      .map(escape)
      .join(';')
  );
  return `﻿${[header, ...lines].join('\r\n')}`;
}
