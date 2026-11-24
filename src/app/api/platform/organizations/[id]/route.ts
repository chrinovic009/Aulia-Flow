import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rootDb } from '@/lib/db';
import { authorizePlatformApi } from '@/lib/auth/app-access';
import { normalizeModules } from '@/lib/organization/catalog';
import { cleanVocabulary, organizationSettingsSchema } from '@/lib/organization/settings-schema';

type RouteContext = { params: Promise<{ id: string }> };

const patchSchema = z.union([
  z.object({ active: z.boolean() }).strict(),
  organizationSettingsSchema
]);

/** Suspend / réactive une entreprise, ou modifie ses paramètres (plateforme AULIA). */
export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizePlatformApi();
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 });
  const existing = await rootDb.organization.findUnique({ where: { id } });
  if (!existing || existing.isPlatform) return NextResponse.json({ error: 'Entreprise introuvable.' }, { status: 404 });
  if ('active' in parsed.data && !parsed.data.active && id === access.organization.id)
    return NextResponse.json({ error: 'Vous ne pouvez pas suspendre votre propre entreprise.' }, { status: 409 });
  const data =
    'active' in parsed.data
      ? { active: parsed.data.active }
      : {
          name: parsed.data.name,
          sector: parsed.data.sector,
          size: parsed.data.size,
          modules: normalizeModules(parsed.data.modules),
          baseCurrency: parsed.data.baseCurrency,
          city: parsed.data.city || null,
          ...(parsed.data.country ? { country: parsed.data.country } : {}),
          vocabulary: cleanVocabulary(parsed.data.vocabulary)
        };
  const organization = await rootDb.$transaction(async (tx) => {
    const updated = await tx.organization.update({ where: { id }, data });
    await tx.auditLog.create({
      data: {
        organizationId: id,
        actorId: access.user.id,
        action: 'active' in data ? (data.active ? 'ORGANIZATION_REACTIVATED' : 'ORGANIZATION_SUSPENDED') : 'ORGANIZATION_SETTINGS_UPDATED',
        entity: 'Organization',
        entityId: id,
        afterData: JSON.parse(JSON.stringify(data))
      }
    });
    return updated;
  });
  return NextResponse.json({ organization });
}
