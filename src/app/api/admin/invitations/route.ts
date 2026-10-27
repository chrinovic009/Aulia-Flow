import { createHmac, randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { authorizeApi, hashPassword } from '@/lib/auth/app-access';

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
  role: z.enum(['MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'])
});
function pinHash(username: string, pin: string) {
  const secret = process.env.APP_INVITATION_PIN_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('APP_INVITATION_PIN_SECRET doit contenir au moins 32 caractères.');
  return createHmac('sha256', secret).update(`${username}:${pin}`).digest('hex');
}

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER']);
  if ('response' in access) return access.response;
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
  const access = await authorizeApi(['DG', 'MANAGER']);
  if ('response' in access) return access.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: 'Identifiant, nom, e-mail ou rôle invalide.' },
      { status: 400 }
    );
  const { username, email, fullName, role } = parsed.data;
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
  if (
    await db.appUser.findFirst({ where: { OR: [{ username }, { email }] }, select: { id: true } })
  )
    return NextResponse.json(
      { error: 'Cet identifiant ou cette adresse e-mail est déjà utilisé.' },
      { status: 409 }
    );
  const temporaryPin = randomInt(0, 10_000).toString().padStart(4, '0');
  try {
    const user = await db.$transaction(async (tx) => {
      const created = await tx.appUser.create({
        data: {
          username,
          email,
          fullName,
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
