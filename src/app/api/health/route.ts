import { NextResponse } from 'next/server';
import { rootDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Sonde de surveillance : application et base de données. */
export async function GET() {
  const started = Date.now();
  try {
    await rootDb.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: 'ok', database: 'ok', latencyMs: Date.now() - started, time: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ status: 'degraded', database: 'unreachable', time: new Date().toISOString() }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
