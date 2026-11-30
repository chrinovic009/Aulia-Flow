import PageContainer from '@/components/layout/page-container';
import { requirePathAccess } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { readPayrollSettings } from '@/lib/payroll/compute';
import { HrBoard, type HrTab } from './hr-board';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Ressources humaines : personnel, présences, congés, paie et paramètres. */
export async function HrView({ path, tabs, searchParams }: { path: string; tabs: HrTab[]; searchParams: { date?: string } }) {
  const { db, organization, user } = await requirePathAccess(path);
  const date = searchParams.date && ISO.test(searchParams.date) ? searchParams.date : new Date().toISOString().slice(0, 10);
  const [employees, sites, time, leaves, runs, org] = await Promise.all([
    db.employee.findMany({ orderBy: [{ active: 'desc' }, { fullName: 'asc' }], include: { site: { select: { name: true } } } }),
    db.site.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    tabs.includes('time') ? db.timeRecord.findMany({ where: { date: new Date(`${date}T00:00:00Z`) } }) : Promise.resolve([]),
    tabs.includes('leaves') ? db.leaveRequest.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }) : Promise.resolve([]),
    tabs.includes('payroll')
      ? db.payrollRun.findMany({ orderBy: { period: 'desc' }, take: 24, include: { payslips: { include: { employee: { select: { fullName: true, matricule: true } } } } } })
      : Promise.resolve([]),
    rootDb.organization.findUnique({ where: { id: organization.id }, select: { payrollSettings: true } })
  ]);
  const advances = tabs.includes('payroll')
    ? await db.salaryAdvance.findMany({ where: { status: { not: 'CANCELLED' } }, include: { employee: { select: { fullName: true } } }, orderBy: { paidAt: 'desc' }, take: 100 })
    : [];
  return (
    <PageContainer pageTitle='RH & paie' pageDescription='Personnel, présences, congés et paie conforme RDC (CNSS, IPR, INPP, ONEM), avec bulletins imprimables.'>
      <HrBoard
        tabs={tabs}
        role={user.role}
        currency={organization.currency}
        date={date}
        sites={sites}
        employees={employees.map((e) => ({
          id: e.id,
          matricule: e.matricule,
          fullName: e.fullName,
          jobTitle: e.jobTitle ?? '',
          department: e.department ?? '',
          siteId: e.siteId,
          site: e.site?.name ?? '',
          hireDate: e.hireDate.toISOString().slice(0, 10),
          contractType: e.contractType,
          baseSalary: Number(e.baseSalary),
          allowances: Number(e.allowances),
          nonTaxableAllowances: Number(e.nonTaxableAllowances),
          dependents: e.dependents,
          cnssNumber: e.cnssNumber ?? '',
          phone: e.phone ?? '',
          annualLeaveDays: Number(e.annualLeaveDays),
          active: e.active
        }))}
        time={Object.fromEntries(time.map((t) => [t.employeeId, { status: t.status, hours: t.hours ? Number(t.hours) : null, overtime: t.overtimeHours ? Number(t.overtimeHours) : 0 }]))}
        leaves={leaves.map((l) => ({ id: l.id, employee: l.employee.fullName, kind: l.kind, start: l.startDate.toISOString(), end: l.endDate.toISOString(), days: Number(l.days), status: l.status, reason: l.reason ?? '' }))}
        runs={runs.map((r) => ({
          id: r.id,
          period: r.period,
          status: r.status,
          totalGross: Number(r.totalGross),
          totalNet: Number(r.totalNet),
          totalTax: Number(r.totalTax),
          totalEmployee: Number(r.totalEmployee),
          totalEmployer: Number(r.totalEmployer),
          payslips: r.payslips.map((p) => ({ id: p.id, employee: p.employee.fullName, matricule: p.employee.matricule, gross: Number(p.gross), cnss: Number(p.cnssEmployee), ipr: Number(p.ipr), net: Number(p.net), employer: Number(p.employerCharges) }))
        }))}
        settings={readPayrollSettings(org?.payrollSettings)}
        advances={advances.map((a) => ({ id: a.id, employee: a.employee.fullName, amount: Number(a.amount), paidAt: a.paidAt.toISOString(), deductPeriod: a.deductPeriod, status: a.status, reason: a.reason ?? '' }))}
      />
    </PageContainer>
  );
}
