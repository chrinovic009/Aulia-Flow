import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { db } from '@/lib/db';

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  const notifications = await db.appNotification.findMany({ where: { userId: access.user.id }, orderBy: { createdAt: 'desc' }, take: 200 });
  return NextResponse.json(notifications, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH() {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  await db.appNotification.updateMany({ where: { userId: access.user.id, readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
