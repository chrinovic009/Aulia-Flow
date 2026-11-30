import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { computePayslip, periodBounds, readPayrollSettings } from '@/lib/payroll/compute';
import { PAYROLL_ROLES, periodSchema } from '@/lib/payroll/schemas';

const schema = z.object({ period: periodSchema });
const round = (n: number) => Math.round(n * 100) / 100;

/** Prépare (ou recalcule) la paie d'un mois, en brouillon. */
export async function POST(request: Request) {
  const access = await authorizeApi(PAYROLL_ROLES, { action: 'payroll.compute', anyModule: ['hr'] });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Période invalide.' }, { status: 400 });
  const { period } = parsed.data;
  const { db, organization, user } = access;
  const existing = await db.payrollRun.findFirst({ where: { period } });
  if (existing && existing.status !== 'DRAFT') return NextResponse.json({ error: 'Cette paie est déjà validée : rouvrez-la pour la recalculer.' }, { status: 409 });

  const { start, end } = periodBounds(period);
  const lockedUntil = access.user.organization.lockedUntil;
  if (lockedUntil && start <= lockedUntil) return NextResponse.json({ error: 'Cette période est clôturée en comptabilité.' }, { status: 409 });
  const org = await rootDb.organization.findUnique({ where: { id: organization.id }, select: { payrollSettings: true } });
  const settings = readPayrollSettings(org?.payrollSettings);
  const employees = await db.employee.findMany({ where: { active: true, hireDate: { lt: end } }, orderBy: { fullName: 'asc' } });
  if (!employees.length) return NextResponse.json({ error: 'Aucun employé actif pour cette période.' }, { status: 400 });
  const absences = await db.timeRecord.groupBy({ by: ['employeeId'], where: { status: 'ABSENT', date: { gte: start, lt: end } }, _count: { _all: true }, orderBy: { employeeId: 'asc' } });
  const absentDays = new Map(absences.map((row) => [row.employeeId, row._count._all]));
  const overtime = await db.timeRecord.groupBy({ by: ['employeeId'], where: { date: { gte: start, lt: end }, overtimeHours: { gt: 0 } }, _sum: { overtimeHours: true }, orderBy: { employeeId: 'asc' } });
  const overtimeHours = new Map(overtime.map((row) => [row.employeeId, Number(row._sum.overtimeHours ?? 0)]));
  const advanceRows = await db.salaryAdvance.groupBy({ by: ['employeeId'], where: { deductPeriod: period, status: 'PENDING' }, _sum: { amount: true }, orderBy: { employeeId: 'asc' } });
  const advances = new Map(advanceRows.map((row) => [row.employeeId, Number(row._sum.amount ?? 0)]));

  const slips = employees.map((employee) => ({
    employeeId: employee.id,
    ...computePayslip(
      {
        baseSalary: Number(employee.baseSalary),
        allowances: Number(employee.allowances),
        nonTaxableAllowances: Number(employee.nonTaxableAllowances),
        dependents: employee.dependents,
        absenceDays: absentDays.get(employee.id) ?? 0,
        overtimeHours: overtimeHours.get(employee.id) ?? 0,
        advances: advances.get(employee.id) ?? 0
      },
      settings,
      employees.length
    )
  }));
  const negative = slips.find((slip) => slip.net < 0);
  if (negative) {
    const who = employees.find((e) => e.id === negative.employeeId)?.fullName ?? 'un employé';
    return NextResponse.json({ error: `Les avances de ${who} dépassent son salaire du mois : reportez une partie au mois suivant.` }, { status: 409 });
  }
  const totals = {
    totalGross: round(slips.reduce((s, p) => s + p.gross, 0)),
    totalNet: round(slips.reduce((s, p) => s + p.net, 0)),
    totalEmployee: round(slips.reduce((s, p) => s + p.cnssEmployee, 0)),
    totalTax: round(slips.reduce((s, p) => s + p.ipr, 0)),
    totalEmployer: round(slips.reduce((s, p) => s + p.employerCharges, 0))
  };
  const run = await db.$transaction(async (tx) => {
    const run = existing
      ? await tx.payrollRun.update({ where: { id: existing.id }, data: totals })
      : await tx.payrollRun.create({ data: { period, currency: organization.currency, createdById: user.id, ...totals } });
    await tx.payslip.deleteMany({ where: { runId: run.id } });
    await tx.payslip.createMany({
      data: slips.map((slip) => ({
        runId: run.id,
        employeeId: slip.employeeId,
        gross: slip.gross,
        taxable: slip.taxable,
        cnssEmployee: slip.cnssEmployee,
        ipr: slip.ipr,
        otherDeductions: slip.otherDeductions,
        net: slip.net,
        employerCharges: slip.employerCharges,
        details: slip.details
      }))
    });
    return run;
  });
  return NextResponse.json({ run }, { status: existing ? 200 : 201 });
}
