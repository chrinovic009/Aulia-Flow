import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { advanceSchema, PAYROLL_ROLES } from '@/lib/payroll/schemas';

/** Avance sur salaire : versée maintenant, retenue sur la paie du mois choisi. */
export async function POST(request: Request) {
  const access = await authorizeApi(PAYROLL_ROLES, { anyModule: ['hr'], action: 'hr.advances' });
  if ('response' in access) return access.response;
  const parsed = advanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Avance invalide.' }, { status: 400 });
  const input = parsed.data;
  const employee = await access.db.employee.findFirst({ where: { id: input.employeeId, active: true }, select: { id: true, fullName: true } });
  if (!employee) return NextResponse.json({ error: 'Employé introuvable.' }, { status: 404 });
  const closed = await access.db.payrollRun.findFirst({ where: { period: input.deductPeriod, status: { not: 'DRAFT' } }, select: { id: true } });
  if (closed) return NextResponse.json({ error: 'La paie de ce mois est déjà validée : choisissez un mois suivant.' }, { status: 409 });
  const advance = await access.db.salaryAdvance.create({
    data: { employeeId: employee.id, amount: input.amount, deductPeriod: input.deductPeriod, reason: input.reason || null, createdById: access.user.id }
  });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'SALARY_ADVANCE', entity: 'SalaryAdvance', entityId: advance.id, afterData: { employee: employee.fullName, amount: input.amount, deductPeriod: input.deductPeriod } } });
  return NextResponse.json({ advance }, { status: 201 });
}
