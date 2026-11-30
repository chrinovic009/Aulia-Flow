import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { employeeData, employeeSchema } from '@/lib/payroll/schemas';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG', 'MANAGER'], { action: 'hr.employees', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = employeeSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Fiche employé invalide.' }, { status: 400 });
  const existing = await access.db.employee.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Employé introuvable.' }, { status: 404 });
  const employee = await access.db.employee.update({ where: { id }, data: employeeData(parsed.data) });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'EMPLOYEE_UPDATED', entity: 'Employee', entityId: id, beforeData: { baseSalary: Number(existing.baseSalary), active: existing.active }, afterData: { baseSalary: Number(employee.baseSalary), active: employee.active } }
  });
  return NextResponse.json({ employee });
}
