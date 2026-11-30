import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { timeSchema } from '@/lib/payroll/schemas';

/** Pointage d'une journée : une ligne par employé (remplace le pointage existant). */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER'], { action: 'hr.time', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const parsed = timeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Pointage invalide.' }, { status: 400 });
  const date = new Date(`${parsed.data.date}T00:00:00Z`);
  const ids = parsed.data.records.map((r) => r.employeeId);
  const known = await access.db.employee.count({ where: { id: { in: ids } } });
  if (known !== new Set(ids).size) return NextResponse.json({ error: 'Employé inconnu dans le pointage.' }, { status: 400 });
  await access.db.$transaction(async (tx) => {
    for (const record of parsed.data.records) {
      const data = { status: record.status, hours: record.hours ?? null, overtimeHours: record.overtimeHours ?? null, note: record.note || null, recordedById: access.user.id };
      const existing = await tx.timeRecord.findFirst({ where: { employeeId: record.employeeId, date }, select: { id: true } });
      if (existing) await tx.timeRecord.update({ where: { id: existing.id }, data });
      else await tx.timeRecord.create({ data: { ...data, employeeId: record.employeeId, date } });
    }
  });
  return NextResponse.json({ ok: true, count: parsed.data.records.length });
}
