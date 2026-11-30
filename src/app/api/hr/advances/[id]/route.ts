import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { PAYROLL_ROLES } from '@/lib/payroll/schemas';

type RouteContext = { params: Promise<{ id: string }> };

/** Annule une avance pas encore retenue (versement annulé ou remboursé en espèces). */
export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(PAYROLL_ROLES, { anyModule: ['hr'], action: 'hr.advances' });
  if ('response' in access) return access.response;
  const { id } = await params;
  const advance = await access.db.salaryAdvance.findUnique({ where: { id } });
  if (!advance) return NextResponse.json({ error: 'Avance introuvable.' }, { status: 404 });
  if (advance.status !== 'PENDING') return NextResponse.json({ error: 'Cette avance a déjà été retenue sur une paie.' }, { status: 409 });
  await access.db.salaryAdvance.update({ where: { id }, data: { status: 'CANCELLED' } });
  // L'écriture de versement est contre-passée.
  await access.db.journalEntry.deleteMany({ where: { source: `advance:${id}` } });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'SALARY_ADVANCE_CANCELLED', entity: 'SalaryAdvance', entityId: id } });
  return NextResponse.json({ ok: true });
}
