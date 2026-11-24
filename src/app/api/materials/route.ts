import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { withDatabaseReadRetry } from '@/lib/db';

export async function GET(request: Request) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const includeArchived = new URL(request.url).searchParams.get('includeArchived') === '1';
  const items = await withDatabaseReadRetry(() => db.material.findMany({
    where: includeArchived ? {} : { active: true },
    orderBy: [{ active: 'desc' }, { category: 'asc' }, { name: 'asc' }],
    take: 500
  }));
  return NextResponse.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
}

