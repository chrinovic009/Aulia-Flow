import { notFound } from 'next/navigation';
import { hasRole, requireTenant } from '@/lib/auth/app-access';
import { loadPrintOrganization, money, PrintShell } from '@/features/print/print-shell';

export const metadata = { title: 'Bulletin de paie' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };
type Details = { baseSalary: number; absenceDays: number; absenceDeduction: number; overtimeHours?: number; overtimePay?: number; advances?: number; allowances: number; nonTaxableAllowances: number; contributory: number; cnssEmployer: number; inpp: number; onem: number; dependents: number };

export default async function PayslipPrint({ params }: Props) {
  const context = await requireTenant();
  if (!(['DG', 'FINANCE'] as const).some((role) => hasRole(context, role))) notFound();
  const slip = await context.db.payslip.findUnique({ where: { id: (await params).id }, include: { employee: true, run: true } });
  if (!slip) notFound();
  const organization = await loadPrintOrganization(context.organization.id);
  const d = slip.details as Details;
  const cur = slip.run.currency;
  const [year, month] = slip.run.period.split('-').map(Number);
  const period = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  const row = (label: string, gain?: number, deduction?: number) => (
    <tr className='border-b border-neutral-200'>
      <td className='py-1.5'>{label}</td>
      <td className='py-1.5 text-right tabular-nums'>{gain ? money(gain, cur) : ''}</td>
      <td className='py-1.5 text-right tabular-nums'>{deduction ? money(deduction, cur) : ''}</td>
    </tr>
  );
  return (
    <PrintShell organization={organization} title='Bulletin de paie' subtitle={period}>
      <section className='mb-6 grid grid-cols-2 gap-6'>
        <div>
          <div className='font-medium'>{slip.employee.fullName}</div>
          <div className='text-neutral-600'>Matricule {slip.employee.matricule}{slip.employee.jobTitle ? ` · ${slip.employee.jobTitle}` : ''}</div>
          {slip.employee.cnssNumber ? <div className='text-neutral-600'>N° CNSS {slip.employee.cnssNumber}</div> : null}
        </div>
        <div className='text-right text-neutral-600'>
          <div>Contrat {slip.employee.contractType}</div>
          <div>Personnes à charge : {d.dependents}</div>
          {d.absenceDays ? <div>Absences non justifiées : {d.absenceDays} j</div> : null}
        </div>
      </section>
      <table className='w-full border-collapse'>
        <thead>
          <tr className='border-b-2 border-neutral-800 text-left text-xs uppercase'>
            <th className='py-2'>Rubrique</th>
            <th className='py-2 text-right'>Gains</th>
            <th className='py-2 text-right'>Retenues</th>
          </tr>
        </thead>
        <tbody>
          {row('Salaire de base', d.baseSalary)}
          {d.absenceDeduction ? row('Retenue pour absence', undefined, d.absenceDeduction) : null}
          {d.overtimePay ? row(`Heures supplémentaires (${d.overtimeHours ?? 0} h)`, d.overtimePay) : null}
          {d.allowances ? row('Primes et indemnités imposables', d.allowances) : null}
          {d.nonTaxableAllowances ? row('Indemnités non imposables (transport, logement)', d.nonTaxableAllowances) : null}
          {row('Cotisation CNSS (part salariale)', undefined, Number(slip.cnssEmployee))}
          {row('Impôt professionnel sur les rémunérations (IPR)', undefined, Number(slip.ipr))}
          {d.advances ? row('Avance sur salaire', undefined, d.advances) : null}
          {Number(slip.otherDeductions) - (d.advances ?? 0) > 0.005 ? row('Autres retenues', undefined, Number(slip.otherDeductions) - (d.advances ?? 0)) : null}
        </tbody>
      </table>
      <section className='mt-6 ml-auto w-80 space-y-1 tabular-nums'>
        <div className='flex justify-between'><span>Salaire brut</span><span>{money(Number(slip.gross), cur)}</span></div>
        <div className='flex justify-between'><span>Revenu imposable</span><span>{money(Number(slip.taxable), cur)}</span></div>
        <div className='flex justify-between border-t border-neutral-800 pt-1 text-base font-semibold'><span>Net à payer</span><span>{money(Number(slip.net), cur)}</span></div>
      </section>
      <p className='mt-6 text-xs text-neutral-500'>
        Charges patronales (non retenues sur le salaire) : CNSS {money(d.cnssEmployer, cur)}, INPP {money(d.inpp, cur)}, ONEM {money(d.onem, cur)}.
      </p>
      <div className='mt-14 grid grid-cols-2 gap-10 text-center text-xs text-neutral-600'>
        <div className='border-t border-neutral-400 pt-1'>L’employeur</div>
        <div className='border-t border-neutral-400 pt-1'>Le salarié (pour acquit)</div>
      </div>
    </PrintShell>
  );
}
