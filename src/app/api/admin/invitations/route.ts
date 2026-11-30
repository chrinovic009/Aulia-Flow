import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { newTemporaryPin, pinHash } from '@/lib/auth/pin';
import { ROLE_MODULE } from '@/lib/organization/catalog';

const bodySchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9._-]+$/),
  email: z.email().transform((v) => v.trim().toLowerCase()),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']),
  // Intitulé réel du poste dans l'entreprise (Infirmière, Enseignant, Réceptionniste…).
  jobTitle: z.string().trim().max(80).optional()
});

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER'], { strictRole: true });
  if ('response' in access) return access.response;
  const { db } = access;
  const users = await db.appUser.findMany({
    where:
      access.user.role === 'DG'
        ? { id: { not: access.user.id } }
        : { id: { not: access.user.id }, role: { not: 'DG' } },
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      jobTitle: true,
      role: true,
      active: true,
      mustChangePassword: true,
      createdAt: true
    },
    orderBy: { createdAt: 'asc' }
  });
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER'], { strictRole: true });
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: 'Identifiant, nom, e-mail ou rôle invalide.' },
      { status: 400 }
    );
  const { username, email, fullName, role, jobTitle } = parsed.data;
  if (
    (access.user.role === 'DG' && role !== 'MANAGER') ||
    (access.user.role === 'MANAGER' && role === 'MANAGER')
  )
    return NextResponse.json(
      { error: 'Ce rôle ne peut pas créer cet autre rôle.' },
      { status: 403 }
    );
  if (
    role === 'MANAGER' &&
    (await db.appUser.findFirst({ where: { role: 'MANAGER' }, select: { id: true } }))
  )
    return NextResponse.json({ error: 'Un compte Manager existe déjà.' }, { status: 409 });
  // Identifiants et e-mails sont uniques sur toute la plateforme : on vérifie hors cloisonnement.
  if (
    await rootDb.appUser.findFirst({ where: { OR: [{ username }, { email }] }, select: { id: true } })
  )
    return NextResponse.json(
      { error: 'Cet identifiant ou cette adresse e-mail est déjà utilisé.' },
      { status: 409 }
    );
  const requiredModule = ROLE_MODULE[role];
  if (requiredModule && !access.organization.modules.includes(requiredModule))
    return NextResponse.json({ error: 'Ce rôle dépend d’un module qui n’est pas activé pour votre entreprise.' }, { status: 409 });
  const temporaryPin = newTemporaryPin();
  try {
    const user = await db.$transaction(async (tx) => {
      const created = await tx.appUser.create({
        data: {
          username,
          email,
          fullName,
          jobTitle: jobTitle || null,
          role,
          active: true,
          passwordHash: null,
          temporaryPinHash: pinHash(username, temporaryPin),
          mustChangePassword: true
        }
      });
      await tx.auditLog.create({
        data: {
          actorId: access.user.id,
          action: 'USER_CREATED_WITH_TEMP_PIN',
          entity: 'AppUser',
          entityId: created.id,
          afterData: { username, email, role }
        }
      });
      return created;
    });
    return NextResponse.json(
      {
        user: { id: user.id, username, email, fullName, role },
        temporaryPin,
        message: `Compte créé. Communiquez à ${fullName} son identifiant et son PIN provisoire à 4 chiffres.`
      },
      { status: 201 }
    );
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
      return NextResponse.json(
        { error: 'Cet identifiant, cette adresse ou ce rôle unique est déjà utilisé.' },
        { status: 409 }
      );
    throw error;
  }
}
