import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rootDb as db } from '@/lib/db';
import { createSessionResponse, hashPassword } from '@/lib/auth/app-access';
import { normalizeModules, SECTOR_KEYS, SECTORS } from '@/lib/organization/catalog';
import { uniqueOrganizationSlug } from '@/lib/organization/slug';

const schema = z.object({
  username: z.string().trim().toLowerCase().min(3).max(40).regex(/^[a-z0-9._-]+$/),
  email: z.email().transform((v) => v.trim().toLowerCase()),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(12).max(200),
  organizationName: z.string().trim().min(2).max(120),
  sector: z.enum(SECTOR_KEYS).default('OTHER')
});

export async function GET() {
  const users = await db.appUser.count();
  return NextResponse.json({ allowed: users === 0, sectors: SECTOR_KEYS.map((key) => ({ value: key, label: SECTORS[key].label })) });
}

/**
 * Première installation : crée la première entreprise et son DG, qui devient
 * aussi administrateur de la plateforme (il pourra créer d'autres entreprises).
 */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Entreprise, nom, e-mail ou mot de passe invalide (12 caractères minimum).' }, { status: 400 });
  const { organizationName, sector, ...account } = parsed.data;
  try {
    const user = await db.$transaction(async (tx) => {
      if (await tx.appUser.count()) return null;
      const organization = await tx.organization.create({
        data: {
          name: organizationName,
          slug: await uniqueOrganizationSlug(tx, organizationName),
          sector,
          modules: normalizeModules(SECTORS[sector].modules)
        }
      });
      return tx.appUser.create({
        data: {
          organizationId: organization.id,
          username: account.username,
          email: account.email,
          fullName: account.fullName,
          role: 'DG',
          dgSlot: 'DG',
          isPlatformAdmin: true,
          active: true,
          passwordHash: await hashPassword(account.password)
        }
      });
    }, { isolationLevel: 'Serializable' });
    if (!user) return NextResponse.json({ error: 'Le compte initial a déjà été créé.' }, { status: 409 });
    return createSessionResponse(user.id, { user: { id: user.id, username: user.username, email: user.email, fullName: user.fullName, role: user.role } }, 201);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'P2002') return NextResponse.json({ error: 'Le compte initial a déjà été créé.' }, { status: 409 });
    throw error;
  }
}
