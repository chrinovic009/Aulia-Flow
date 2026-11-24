import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { rootDb as db } from '@/lib/db';
import { SESSION_COOKIE, tokenHash } from '@/lib/auth/app-access';
export async function POST() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.authSession.deleteMany({ where: { tokenHash: tokenHash(token) } });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
  return response;
}
