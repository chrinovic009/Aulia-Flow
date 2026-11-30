import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';

const LOGO = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const text = (max: number) => z.string().trim().max(max).optional();

const schema = z.object({
  legalName: text(160),
  taxId: text(40),
  rccm: text(60),
  idNat: text(60),
  address: text(240),
  phone: text(40),
  email: text(160),
  /** Logo en data URL (300 Ko max) ; chaîne vide pour le retirer */
  logo: z
    .string()
    .max(420_000, 'Logo trop lourd : 300 Ko maximum.')
    .refine((value) => value === '' || LOGO.test(value), 'Format de logo non pris en charge (PNG, JPEG, WebP ou SVG).')
    .optional(),
  vatRegistered: z.boolean().optional(),
  vatRate: z.coerce.number().min(0).max(50).optional()
});

/** Identité légale, logo et TVA de l'entreprise (documents imprimés, comptabilité). */
export async function PATCH(request: Request) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Informations invalides.' }, { status: 400 });
  const input = parsed.data;
  const blank = (value: string | undefined) => (value === undefined ? undefined : value || null);
  const data = {
    legalName: blank(input.legalName),
    taxId: blank(input.taxId),
    rccm: blank(input.rccm),
    idNat: blank(input.idNat),
    address: blank(input.address),
    phone: blank(input.phone),
    email: blank(input.email),
    logo: blank(input.logo),
    vatRegistered: input.vatRegistered,
    vatRate: input.vatRate
  };
  const organization = await rootDb.organization.update({ where: { id: access.organization.id }, data });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'ORGANIZATION_IDENTITY_UPDATED', entity: 'Organization', entityId: organization.id, afterData: { fields: Object.keys(input) } }
  });
  return NextResponse.json({ ok: true });
}
