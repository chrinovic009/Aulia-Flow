import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { rootDb } from '@/lib/db';
import { tenantDb } from '@/lib/tenant-db';
import { buildOrganizationProfile } from '@/lib/organization/catalog';
import { buildIntelligenceReport, publishInsightNotifications } from '@/lib/intelligence/load';

function authorized(request: Request) {
  const secret = process.env.INTELLIGENCE_CRON_SECRET;
  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!secret || secret.length < 32 || provided.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(secret));
}

/**
 * Analyse planifiée : parcourt les entreprises actives et notifie les alertes
 * importantes, même si personne n'ouvre la page Intelligence.
 * À appeler par une tâche planifiée (cron, Planificateur Windows, Vercel Cron)
 * avec l'en-tête « Authorization: Bearer <INTELLIGENCE_CRON_SECRET> ».
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Accès refusé.' }, { status: 401 });
  const organizations = await rootDb.organization.findMany({ where: { active: true, isPlatform: false } });
  const results: { organization: string; insights: number; notifications: number; error?: string }[] = [];
  for (const organization of organizations) {
    const profile = buildOrganizationProfile(organization);
    const db = tenantDb(organization.id, profile.currency);
    try {
      const report = await buildIntelligenceReport(db, profile);
      const notifications = await publishInsightNotifications(db, report);
      results.push({ organization: organization.slug, insights: report.insights.length, notifications });
    } catch (error) {
      results.push({ organization: organization.slug, insights: 0, notifications: 0, error: error instanceof Error ? error.message : 'Erreur' });
    }
  }
  return NextResponse.json({ scannedAt: new Date().toISOString(), results });
}
