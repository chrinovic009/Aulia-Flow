import { notFound } from 'next/navigation';
import { hasRole, requireTenant } from '@/lib/auth/app-access';
import { loadPrintOrganization, money, PrintShell } from '@/features/print/print-shell';

export const metadata = { title: 'Déclaration sociale et fiscale' };
export const dynamic = 'force-dynamic';

type Details = { contributory?: number; cnssEmployer?: number; inpp?: number; onem?: number };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string }> };

/**
 * Bordereaux mensuels à partir d'une paie validée : CNSS (cotisations salariales et
 * patronales), IPR (impôt retenu à la source), INPP et ONEM. Base pour les
 * déclarations à déposer ; vérifiez le format exigé par chaque organisme.
 */
export default async function DeclarationPrint({ params, searchParams }: Props) {
  const context = await requireTenant();
  if (!(['DG', 'FINANCE'] as const).some((role) => hasRole(context, role))) notFound();
  const kind = (await searchParams).kind === 'ipr' ? 'ipr' : (await searchParams).kind === 'inpp' ? 'inpp' : 'cnss';
  const run = await context.db.payrollRun.findUnique({
    where: { id: (await params).id },
    include: { payslips: { include: { employee: { select: { fullName: true, matricule: true, cnssNumber: true } } }, orderBy: { employee: { fullName: 'asc' } } } }
  });
  if (!run || run.status === 'DRAFT') notFound();
  const organization = await loadPrintOrganization(context.organization.id);
  const cur = run.currency;
  const [year, month] = run.period.split('-').map(Number);
  const period = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  const rows = run.payslips.map((p) => {
    const d = p.details as Details;
    return { ...p, contributory: d.contributory ?? Number(p.gross), cnssEmployer: d.cnssEmployer ?? 0, inpp: d.inpp ?? 0, onem: d.onem ?? 0 };
  });
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + pick(r), 0);
  const titles = { cnss: 'Bordereau de cotisations CNSS', ipr: 'Relevé de l’IPR retenu', inpp: 'Relevé INPP et ONEM' } as const;
  const th = 'py-2 text-right';
  const td = 'py-1.5 text-right tabular-nums';
  return (
    <PrintShell organization={organization} title={titles[kind]} subtitle={`Période : ${period}`}>
      <table className='w-full border-collapse text-xs'>
        <thead>
          <tr className='border-b-2 border-neutral-800 text-left uppercase'>
            <th className='py-2'>Matricule</th>
            <th className='py-2'>Nom</th>
            {kind === 'cnss' ? (
              <>
                <th className='py-2'>N° CNSS</th>
                <th className={th}>Base cotisable</th>
                <th className={th}>Part salariale</th>
                <th className={th}>Part patronale</th>
                <th className={th}>Total</th>
              </>
            ) : kind === 'ipr' ? (
              <>
                <th className={th}>Brut</th>
                <th className={th}>Imposable</th>
                <th className={th}>IPR retenu</th>
              </>
            ) : (
              <>
                <th className={th}>Base</th>
                <th className={th}>INPP</th>
                <th className={th}>ONEM</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className='border-b border-neutral-200'>
              <td className='py-1.5'>{r.employee.matricule}</td>
              <td className='py-1.5'>{r.employee.fullName}</td>
              {kind === 'cnss' ? (
                <>
                  <td className='py-1.5'>{r.employee.cnssNumber ?? '—'}</td>
                  <td className={td}>{money(r.contributory, cur)}</td>
                  <td className={td}>{money(Number(r.cnssEmployee), cur)}</td>
                  <td className={td}>{money(r.cnssEmployer, cur)}</td>
                  <td className={td}>{money(Number(r.cnssEmployee) + r.cnssEmployer, cur)}</td>
                </>
              ) : kind === 'ipr' ? (
                <>
                  <td className={td}>{money(Number(r.gross), cur)}</td>
                  <td className={td}>{money(Number(r.taxable), cur)}</td>
                  <td className={td}>{money(Number(r.ipr), cur)}</td>
                </>
              ) : (
                <>
                  <td className={td}>{money(r.contributory, cur)}</td>
                  <td className={td}>{money(r.inpp, cur)}</td>
                  <td className={td}>{money(r.onem, cur)}</td>
                </>
              )}
            </tr>
          ))}
          <tr className='border-t-2 border-neutral-800 font-semibold'>
            <td className='py-2' colSpan={kind === 'cnss' ? 3 : 2}>Total · {rows.length} salarié{rows.length > 1 ? 's' : ''}</td>
            {kind === 'cnss' ? (
              <>
                <td className={td}>{money(sum((r) => r.contributory), cur)}</td>
                <td className={td}>{money(sum((r) => Number(r.cnssEmployee)), cur)}</td>
                <td className={td}>{money(sum((r) => r.cnssEmployer), cur)}</td>
                <td className={td}>{money(sum((r) => Number(r.cnssEmployee) + r.cnssEmployer), cur)}</td>
              </>
            ) : kind === 'ipr' ? (
              <>
                <td className={td}>{money(sum((r) => Number(r.gross)), cur)}</td>
                <td className={td}>{money(sum((r) => Number(r.taxable)), cur)}</td>
                <td className={td}>{money(sum((r) => Number(r.ipr)), cur)}</td>
              </>
            ) : (
              <>
                <td className={td}>{money(sum((r) => r.contributory), cur)}</td>
                <td className={td}>{money(sum((r) => r.inpp), cur)}</td>
                <td className={td}>{money(sum((r) => r.onem), cur)}</td>
              </>
            )}
          </tr>
        </tbody>
      </table>
      <p className='mt-6 text-xs text-neutral-500'>Montants calculés par Aulia Flow à partir de la paie validée. À reporter sur les formulaires officiels de l’organisme concerné.</p>
      <div className='mt-14 ml-auto w-64 border-t border-neutral-400 pt-1 text-center text-xs text-neutral-600'>Pour l’employeur (signature et cachet)</div>
    </PrintShell>
  );
}
