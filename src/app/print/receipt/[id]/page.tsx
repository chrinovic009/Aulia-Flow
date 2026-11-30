import { notFound } from 'next/navigation';
import { hasRole, requireTenant } from '@/lib/auth/app-access';
import { loadPrintOrganization, money, PrintShell } from '@/features/print/print-shell';

export const metadata = { title: 'Ticket de caisse' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

/** Ticket 80 mm pour imprimante de caisse. */
export default async function ReceiptPrint({ params }: Props) {
  const context = await requireTenant();
  if (!(['DG', 'FINANCE', 'MARKETING', 'DEPOT'] as const).some((role) => hasRole(context, role))) notFound();
  const sale = await context.db.invoice.findUnique({ where: { id: (await params).id }, include: { lines: true, payments: true, customer: true } });
  if (!sale) notFound();
  const organization = await loadPrintOrganization(context.organization.id);
  const site = sale.siteId ? await context.db.site.findFirst({ where: { id: sale.siteId }, select: { name: true } }) : null;
  const cur = sale.currency;
  const tax = Number(sale.taxAmount);
  const modes: Record<string, string> = { CASH: 'Espèces', BANK_TRANSFER: 'Virement', MPESA: 'M-Pesa', ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money', CREDIT: 'Crédit' };
  return (
    <PrintShell organization={organization} title='Ticket de caisse' subtitle={sale.invoiceNo} narrow>
      <div className='mb-2 text-center text-neutral-600'>
        {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(sale.issuedAt)}
        {site ? ` · ${site.name}` : ''}
      </div>
      <table className='w-full'>
        <tbody>
          {sale.lines.map((line) => (
            <tr key={line.id} className='align-top'>
              <td className='py-0.5'>
                {line.description}
                <div className='text-neutral-500'>{Number(line.quantity)} × {money(Number(line.unitPrice), cur)}</div>
              </td>
              <td className='py-0.5 text-right tabular-nums'>{money(Number(line.amount), cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className='mt-2 border-t border-dashed border-neutral-400 pt-2 tabular-nums'>
        {tax > 0 ? <div className='flex justify-between'><span>dont TVA {Number(sale.taxRate)} %</span><span>{money(tax, cur)}</span></div> : null}
        <div className='flex justify-between text-sm font-semibold'><span>TOTAL</span><span>{money(Number(sale.subtotal), cur)}</span></div>
        {sale.payments.map((p) => (
          <div key={p.id} className='flex justify-between'><span>{modes[p.mode] ?? p.mode}</span><span>{money(Number(p.amount), cur)}</span></div>
        ))}
      </div>
      <p className='mt-3 text-center'>Merci de votre visite !</p>
    </PrintShell>
  );
}
