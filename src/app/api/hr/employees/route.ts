import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { employeeData, employeeSchema, HR_ROLES } from '@/lib/payroll/schemas';

export async function GET() {
  const access = await authorizeApi(HR_ROLES, { anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const employees = await access.db.employee.findMany({ orderBy: [{ active: 'desc' }, { fullName: 'asc' }] });
  return NextResponse.json({ employees });
}

export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER'], { action: 'hr.employees', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const parsed = employeeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Fiche employé invalide.' }, { status: 400 });
  const input = parsed.data;
  try {
    const employee = await access.db.employee.create({
      data: { ...employeeData(input), matricule: input.matricule, fullName: input.fullName, hireDate: new Date(`${input.hireDate}T00:00:00Z`), baseSalary: input.baseSalary, siteId: access.siteId ?? input.siteId ?? null }
    });
    await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'EMPLOYEE_CREATED', entity: 'Employee', entityId: employee.id, afterData: { matricule: employee.matricule, fullName: employee.fullName } } });
    return NextResponse.json({ employee }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'Ce matricule existe déjà.' }, { status: 409 });
    throw error;
  }
}
