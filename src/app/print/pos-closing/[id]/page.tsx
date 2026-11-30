import { notFound } from 'next/navigation';
import { hasRole, requireTenant } from '@/lib/auth/app-access';
import { date, loadPrintOrganization, money, PrintShell } from '@/features/print/print-shell';

export const metadata = { title: 'Rapport de caisse' };
export const dynamic = 'force-dynamic';

const MODES: Record<string, string> = { CASH: 'Espèces', MPESA: 'M-Pesa', ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money', BANK_TRANSFER: 'Carte / virement' };

/** Rapport Z : clôture de caisse d'une journée. */
export default async function PosClosingPrint({ params }: { params: Promise<{ id: string }> }) {
  const context = await requireTenant();
  if (!(['DG', 'FINANCE', 'MARKETING', 'DEPOT'] as const).some((role) => hasRole(context, role))) notFound();
  const closing = await context.db.posClosing.findUnique({ where: { id: (await params).id } });
  if (!closing) notFound();
  const [organization, site, cashier] = await Promise.all([
    loadPrintOrganization(context.organization.id),
    closing.siteId ? context.db.site.findFirst({ where: { id: closing.siteId }, select: { name: true } }) : null,
    context.db.appUser.findUnique({ where: { id: closing.closedById }, select: { fullName: true } })
  ]);
  const cur = context.organization.currency;
  const difference = Number(closing.difference);
  return (
    <PrintShell organization={organization} title='Rapport de caisse (Z)' subtitle={`${site?.name ?? 'Caisse centrale'} · ${date(closing.businessDate)}`} narrow>
      <div className='space-y-1 tabular-nums'>
        <div className='flex justify-between'><span>Tickets</span><span>{closing.tickets}</span></div>
        <div className='flex justify-between'><span>Annulations</span><span>{closing.refunds}</span></div>
        <div className='mt-2 border-t border-dashed border-neutral-400 pt-2' />
        {Object.entries(closing.byMode as Record<string, number>).map(([mode, amount]) => (
          <div key={mode} className='flex justify-between'><span>{MODES[mode] ?? mode}</span><span>{money(amount, cur)}</span></div>
        ))}
        <div className='flex justify-between font-semibold'><span>Total encaissé</span><span>{money(Number(closing.total), cur)}</span></div>
        <div className='mt-2 border-t border-dashed border-neutral-400 pt-2' />
        <div className='flex justify-between'><span>Espèces attendues</span><span>{money(Number(closing.expectedCash), cur)}</span></div>
        <div className='flex justify-between'><span>Espèces comptées</span><span>{money(Number(closing.countedCash), cur)}</span></div>
        <div className='flex justify-between font-semibold'><span>{difference < 0 ? 'Manquant' : difference > 0 ? 'Excédent' : 'Écart'}</span><span>{money(Math.abs(difference), cur)}</span></div>
        {closing.note ? <p className='pt-2'>{closing.note}</p> : null}
        <p className='pt-3 text-center'>Clôturé par {cashier?.fullName ?? '—'}</p>
        <div className='mt-8 border-t border-neutral-400 pt-1 text-center text-[10px]'>Signature du caissier</div>
      </div>
    </PrintShell>
  );
}
