import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { db } from '@/lib/db';

export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  const { id } = await params;
  const update = await db.appNotification.updateMany({ where: { id, userId: access.user.id }, data: { readAt: new Date() } });
  if (!update.count) return NextResponse.json({ error: 'Notification introuvable.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
