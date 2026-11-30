import { notFound } from 'next/navigation';
import { hasRole, requireTenant } from '@/lib/auth/app-access';
import { date, loadPrintOrganization, money, PrintShell } from '@/features/print/print-shell';

export const metadata = { title: 'Bon de commande' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function PurchaseOrderPrint({ params }: Props) {
  const context = await requireTenant();
  if (!(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS'] as const).some((role) => hasRole(context, role))) notFound();
  const order = await context.db.purchaseOrder.findUnique({ where: { id: (await params).id }, include: { supplier: true, lines: true } });
  if (!order) notFound();
  const organization = await loadPrintOrganization(context.organization.id);
  const cur = order.currency;
  return (
    <PrintShell organization={organization} title='Bon de commande' subtitle={`N° ${order.code} · ${date(order.orderedAt)}`}>
      <section className='mb-6 grid grid-cols-2 gap-6'>
        <div>
          <div className='text-xs uppercase text-neutral-500'>Fournisseur</div>
          <div className='font-medium'>{order.supplier.name}</div>
          <div className='text-neutral-600'>{[order.supplier.address, order.supplier.phone, order.supplier.email].filter(Boolean).join(' · ')}</div>
          {order.supplier.taxId ? <div className='text-neutral-600'>NIF {order.supplier.taxId}</div> : null}
        </div>
        <div className='text-right'>
          {order.expectedAt ? <div>Livraison attendue : {date(order.expectedAt)}</div> : null}
          {order.note ? <div className='text-neutral-600'>{order.note}</div> : null}
        </div>
      </section>
      <table className='w-full border-collapse'>
        <thead>
          <tr className='border-b-2 border-neutral-800 text-left text-xs uppercase'>
            <th className='py-2'>Désignation</th>
            <th className='py-2 text-right'>Qté</th>
            <th className='py-2 text-right'>Prix unitaire</th>
            <th className='py-2 text-right'>Montant</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.id} className='border-b border-neutral-200'>
              <td className='py-2'>{line.description}</td>
              <td className='py-2 text-right tabular-nums'>{Number(line.quantity)}</td>
              <td className='py-2 text-right tabular-nums'>{money(Number(line.unitPrice), cur)}</td>
              <td className='py-2 text-right tabular-nums'>{money(Number(line.quantity) * Number(line.unitPrice), cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {Number(order.taxAmount) > 0 ? (
        <div className='mt-6 ml-auto w-72 space-y-1 tabular-nums'>
          <div className='flex justify-between'><span>Total HT</span><span>{money(Number(order.total) - Number(order.taxAmount), cur)}</span></div>
          <div className='flex justify-between'><span>TVA {Number(order.taxRate)} %</span><span>{money(Number(order.taxAmount), cur)}</span></div>
        </div>
      ) : null}
      <div className='mt-2 ml-auto flex w-72 justify-between border-t border-neutral-800 pt-1 text-base font-semibold tabular-nums'>
        <span>Total{Number(order.taxAmount) > 0 ? ' TTC' : ''}</span>
        <span>{money(Number(order.total), cur)}</span>
      </div>
      <div className='mt-16 grid grid-cols-2 gap-10 text-center text-xs text-neutral-600'>
        <div className='border-t border-neutral-400 pt-1'>Pour l’entreprise (signature et cachet)</div>
        <div className='border-t border-neutral-400 pt-1'>Pour le fournisseur</div>
      </div>
    </PrintShell>
  );
}
