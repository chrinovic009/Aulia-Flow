import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { leaveDays } from '@/lib/payroll/compute';
import { leaveSchema } from '@/lib/payroll/schemas';

export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER'], { action: 'hr.leaves', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const parsed = leaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Demande invalide.' }, { status: 400 });
  const input = parsed.data;
  if (!(await access.db.employee.findUnique({ where: { id: input.employeeId }, select: { id: true } }))) return NextResponse.json({ error: 'Employé introuvable.' }, { status: 404 });
  const startDate = new Date(`${input.startDate}T00:00:00Z`);
  const endDate = new Date(`${input.endDate}T00:00:00Z`);
  const leave = await access.db.leaveRequest.create({
    data: { employeeId: input.employeeId, kind: input.kind, startDate, endDate, days: leaveDays(startDate, endDate), reason: input.reason || null, createdById: access.user.id }
  });
  return NextResponse.json({ leave }, { status: 201 });
}
