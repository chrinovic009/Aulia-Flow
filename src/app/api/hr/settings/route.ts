import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { payrollSettingsSchema } from '@/lib/payroll/compute';

/** Paramètres de paie de l'entreprise (taux, barème, change). */
export async function PATCH(request: Request) {
  const access = await authorizeApi(['DG'], { anyModule: ['hr'], strictRole: true });
  if ('response' in access) return access.response;
  const parsed = payrollSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Paramètres invalides.' }, { status: 400 });
  await rootDb.organization.update({ where: { id: access.organization.id }, data: { payrollSettings: parsed.data } });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'PAYROLL_SETTINGS_UPDATED', entity: 'Organization', entityId: access.organization.id, afterData: parsed.data } });
  return NextResponse.json({ settings: parsed.data });
}
