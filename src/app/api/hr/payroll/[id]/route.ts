import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { PAYROLL_ROLES } from '@/lib/payroll/schemas';

type RouteContext = { params: Promise<{ id: string }> };
const schema = z.object({ action: z.enum(['validate', 'pay', 'reopen']) });

/** Validation (comptabilisation), paiement ou réouverture d'une paie. */
export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(PAYROLL_ROLES, { action: 'payroll.validate', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Action invalide.' }, { status: 400 });
  const run = await access.db.payrollRun.findUnique({ where: { id } });
  if (!run) return NextResponse.json({ error: 'Paie introuvable.' }, { status: 404 });
  const { action } = parsed.data;
  const lockedUntil = access.user.organization.lockedUntil;
  if (action === 'reopen' && lockedUntil && run.validatedAt && run.validatedAt <= lockedUntil)
    return NextResponse.json({ error: 'Cette paie appartient à un exercice clôturé : elle ne peut plus être rouverte.' }, { status: 409 });
  // Rejeu (saisie hors ligne) : l'état visé est déjà atteint.
  if ({ validate: 'VALIDATED', pay: 'PAID', reopen: 'DRAFT' }[action] === run.status) return NextResponse.json({ run, replayed: true });
  const allowed = { validate: run.status === 'DRAFT', pay: run.status === 'VALIDATED', reopen: run.status === 'VALIDATED' }[action];
  if (!allowed) return NextResponse.json({ error: 'Action impossible dans l’état actuel de la paie.' }, { status: 409 });
  if (action === 'reopen' && access.user.role !== 'DG') return NextResponse.json({ error: 'Seul le DG peut rouvrir une paie validée.' }, { status: 403 });
  // Rouvrir : l'écriture de paie sera repassée à la prochaine validation.
  if (action === 'reopen') await access.db.journalEntry.deleteMany({ where: { source: { in: [`payroll:${id}`, `payroll-paid:${id}`] } } });
  const updated = await access.db.payrollRun.update({
    where: { id },
    data:
      action === 'validate'
        ? { status: 'VALIDATED', validatedById: access.user.id, validatedAt: new Date() }
        : action === 'pay'
          ? { status: 'PAID', paidAt: new Date() }
          : { status: 'DRAFT', validatedById: null, validatedAt: null }
  });
  if (action === 'validate') {
    const [pending, retained] = await Promise.all([
      access.db.salaryAdvance.aggregate({ where: { deductPeriod: run.period, status: 'PENDING' }, _sum: { amount: true } }),
      access.db.payslip.aggregate({ where: { runId: id }, _sum: { otherDeductions: true } })
    ]);
    if (Math.round(Number(pending._sum.amount ?? 0) * 100) !== Math.round(Number(retained._sum.otherDeductions ?? 0) * 100))
      return NextResponse.json({ error: 'Des avances sur salaire ont changé depuis le calcul : recalculez la paie avant de la valider.' }, { status: 409 });
  }
  // Avances du mois : retenues à la validation, de nouveau en attente si la paie est rouverte.
  if (action === 'validate') await access.db.salaryAdvance.updateMany({ where: { deductPeriod: run.period, status: 'PENDING' }, data: { status: 'DEDUCTED', payrollRunId: id } });
  if (action === 'reopen') await access.db.salaryAdvance.updateMany({ where: { payrollRunId: id, status: 'DEDUCTED' }, data: { status: 'PENDING', payrollRunId: null } });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: `PAYROLL_${action.toUpperCase()}`, entity: 'PayrollRun', entityId: id, afterData: { period: run.period, status: updated.status } } });
  return NextResponse.json({ run: updated });
}
