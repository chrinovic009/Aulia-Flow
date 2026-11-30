import { NextResponse } from 'next/server';
import { rootDb } from '@/lib/db';
import { authorizeApi } from '@/lib/auth/app-access';
import { normalizeModules, ROLE_MODULE } from '@/lib/organization/catalog';
import { cleanVocabulary, organizationSettingsSchema } from '@/lib/organization/settings-schema';

/** Paramètres de l'entreprise du DG connecté. */
export async function GET() {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const organization = await rootDb.organization.findUnique({ where: { id: access.organization.id } });
  return NextResponse.json({ organization, profile: access.organization });
}

export async function PATCH(request: Request) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const parsed = organizationSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Paramètres invalides.', details: parsed.error.flatten() }, { status: 400 });
  const modules = normalizeModules(parsed.data.modules);

  // On refuse de désactiver un module dont dépendent des comptes actifs.
  const activeRoles = await access.db.appUser.groupBy({ by: ['role'], where: { active: true }, orderBy: { role: 'asc' } });
  const blocked = activeRoles
    .map((row) => row.role)
    .filter((role) => {
      const requiredModule = ROLE_MODULE[role];
      return requiredModule && !modules.includes(requiredModule);
    });
  if (blocked.length)
    return NextResponse.json(
      { error: `Des comptes actifs dépendent des modules que vous désactivez (rôles : ${blocked.join(', ')}). Désactivez d’abord ces comptes.` },
      { status: 409 }
    );

  const before = await rootDb.organization.findUniqueOrThrow({ where: { id: access.organization.id } });
  const updated = await rootDb.$transaction(async (tx) => {
    const organization = await tx.organization.update({
      where: { id: access.organization.id },
      data: {
        name: parsed.data.name,
        sector: parsed.data.sector,
        size: parsed.data.size,
        modules,
        baseCurrency: parsed.data.baseCurrency,
        city: parsed.data.city || null,
        ...(parsed.data.country ? { country: parsed.data.country } : {}),
        vocabulary: cleanVocabulary(parsed.data.vocabulary)
      }
    });
    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        actorId: access.user.id,
        action: 'ORGANIZATION_SETTINGS_UPDATED',
        entity: 'Organization',
        entityId: organization.id,
        beforeData: { name: before.name, sector: before.sector, modules: before.modules, baseCurrency: before.baseCurrency },
        afterData: { name: organization.name, sector: organization.sector, modules: organization.modules, baseCurrency: organization.baseCurrency }
      }
    });
    return organization;
  });
  return NextResponse.json({ organization: updated });
}
