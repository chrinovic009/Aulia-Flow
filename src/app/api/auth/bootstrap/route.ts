import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { createSessionResponse, hashPassword } from '@/lib/auth/app-access';
const schema = z.object({ username: z.string().trim().toLowerCase().min(3).max(40).regex(/^[a-z0-9._-]+$/), email: z.email().transform((v) => v.trim().toLowerCase()), fullName: z.string().trim().min(2).max(120), password: z.string().min(12).max(200) });
export async function GET() {
  const [users, dg] = await Promise.all([
    db.appUser.count(),
    db.appUser.count({ where: { role: 'DG' } })
  ]);
  return NextResponse.json({ allowed: users === 0, dgExists: dg > 0 });
}
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Nom, e-mail ou mot de passe invalide (12 caractères minimum).' }, { status: 400 });
  try {
    const user = await db.$transaction(async (tx) => {
      if (await tx.appUser.count()) return null;
      return tx.appUser.create({ data: { username: parsed.data.username, email: parsed.data.email, fullName: parsed.data.fullName, role: 'DG', dgSlot: 'DG', active: true, passwordHash: await hashPassword(parsed.data.password) } });
    }, { isolationLevel: 'Serializable' });
    if (!user) return NextResponse.json({ error: 'Le compte initial a déjà été créé.' }, { status: 409 });
    return createSessionResponse(user.id, { user: { id: user.id, username: user.username, email: user.email, fullName: user.fullName, role: user.role } }, 201);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'P2002') return NextResponse.json({ error: 'Le compte initial a déjà été créé.' }, { status: 409 });
    throw error;
  }
}
