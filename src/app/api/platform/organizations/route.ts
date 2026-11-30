import { Prisma } from '@prisma/client';
import { starterTemplates } from '@/lib/registers/templates';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rootDb } from '@/lib/db';
import { authorizePlatformApi } from '@/lib/auth/app-access';
import { newTemporaryPin, pinHash } from '@/lib/auth/pin';
import { normalizeModules, type SectorKey } from '@/lib/organization/catalog';
import { cleanVocabulary, organizationSettingsSchema } from '@/lib/organization/settings-schema';
import { uniqueOrganizationSlug } from '@/lib/organization/slug';

/** Liste des entreprises clientes (plateforme AULIA). */
export async function GET() {
  const access = await authorizePlatformApi();
  if ('response' in access) return access.response;
  const organizations = await rootDb.organization.findMany({
    where: { isPlatform: false },
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { appUsers: true, products: true, shipments: true } } }
  });
  return NextResponse.json({ organizations });
}

const createSchema = organizationSettingsSchema.extend({
  dg: z.object({
    username: z.string().trim().toLowerCase().min(3).max(40).regex(/^[a-z0-9._-]+$/),
    email: z.email().transform((value) => value.trim().toLowerCase()),
    fullName: z.string().trim().min(2).max(120)
  })
});

/** Crée une entreprise cliente et le compte de son DG (PIN provisoire à communiquer). */
export async function POST(request: Request) {
  const access = await authorizePlatformApi();
  if ('response' in access) return access.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = createSchema.safeParse(
    body && { ...body, dg: { username: body.dgUsername, email: body.dgEmail, fullName: body.dgFullName } }
  );
  if (!parsed.success) return NextResponse.json({ error: 'Informations de l’entreprise ou du DG invalides.', details: parsed.error.flatten() }, { status: 400 });
  const { dg, ...settings } = parsed.data;
  if (await rootDb.appUser.findFirst({ where: { OR: [{ username: dg.username }, { email: dg.email }] }, select: { id: true } }))
    return NextResponse.json({ error: 'Cet identifiant ou cette adresse e-mail est déjà utilisé sur la plateforme.' }, { status: 409 });
  const temporaryPin = newTemporaryPin();
  try {
    const result = await rootDb.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: settings.name,
          slug: await uniqueOrganizationSlug(tx, settings.name),
          sector: settings.sector,
          size: settings.size,
          modules: normalizeModules(settings.modules),
          baseCurrency: settings.baseCurrency,
          city: settings.city || null,
          ...(settings.country ? { country: settings.country } : {}),
          vocabulary: cleanVocabulary(settings.vocabulary)
        }
      });
      const director = await tx.appUser.create({
        data: {
          organizationId: organization.id,
          username: dg.username,
          email: dg.email,
          fullName: dg.fullName,
          role: 'DG',
          dgSlot: 'DG',
          active: true,
          passwordHash: null,
          temporaryPinHash: pinHash(dg.username, temporaryPin),
          mustChangePassword: true
        }
      });
      // Registres de départ adaptés au secteur (modifiables ensuite par le DG).
      const starters = organization.modules.includes('registers') ? starterTemplates(organization.sector as SectorKey) : [];
      if (starters.length)
        await tx.recordType.createMany({
          data: starters.map((template) => ({
            organizationId: organization.id,
            slug: template.key,
            name: template.name,
            description: template.description,
            icon: template.icon,
            fields: template.fields as unknown as Prisma.InputJsonValue,
            viewRoles: [],
            editRoles: [],
            createdById: director.id
          }))
        });
      await tx.auditLog.create({
        data: {
          organizationId: organization.id,
          actorId: access.user.id,
          action: 'ORGANIZATION_CREATED',
          entity: 'Organization',
          entityId: organization.id,
          afterData: { name: organization.name, sector: organization.sector, modules: organization.modules, dg: dg.username }
        }
      });
      return { organization, director };
    });
    return NextResponse.json(
      {
        organization: result.organization,
        temporaryPin,
        message: `Entreprise créée. Communiquez à ${dg.fullName} l’identifiant « ${dg.username} » et son PIN provisoire.`
      },
      { status: 201 }
    );
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
      return NextResponse.json({ error: 'Cet identifiant ou cette adresse e-mail est déjà utilisé.' }, { status: 409 });
    throw error;
  }
}
