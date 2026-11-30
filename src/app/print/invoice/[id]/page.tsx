import { notFound } from 'next/navigation';
import { hasRole, requireTenant } from '@/lib/auth/app-access';
import { date, loadPrintOrganization, money, PrintShell } from '@/features/print/print-shell';

export const metadata = { title: 'Facture' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function InvoicePrint({ params }: Props) {
  const context = await requireTenant();
  if (!(['DG', 'FINANCE', 'MANAGER', 'MARKETING', 'DEPOT'] as const).some((role) => hasRole(context, role))) notFound();
  const invoice = await context.db.invoice.findUnique({
    where: { id: (await params).id },
    include: { customer: true, lines: true, payments: true, shipment: { include: { items: { include: { product: true } } } } }
  });
  if (!invoice) notFound();
  const organization = await loadPrintOrganization(context.organization.id);
  const lines = invoice.lines.length
    ? invoice.lines.map((l) => ({ description: l.description, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice), amount: Number(l.amount) }))
    : (invoice.shipment?.items ?? []).map((i) => ({ description: `${i.product.name} — ${i.product.format}`, quantity: i.orderedQty, unitPrice: Number(i.unitPrice), amount: i.orderedQty * Number(i.unitPrice) }));
  const total = Number(invoice.subtotal);
  const tax = Number(invoice.taxAmount);
  const paid = Number(invoice.paidAmount);
  const cur = invoice.currency;
  return (
    <PrintShell organization={organization} title='Facture' subtitle={`N° ${invoice.invoiceNo} · ${date(invoice.issuedAt)}`}>
      <section className='mb-6 grid grid-cols-2 gap-6'>
        <div>
          <div className='text-xs uppercase text-neutral-500'>Facturé à</div>
          <div className='font-medium'>{invoice.customer.name}</div>
          <div className='text-neutral-600'>{[invoice.customer.phone, invoice.customer.email].filter(Boolean).join(' · ')}</div>
        </div>
        <div className='text-right'>
          {invoice.dueAt ? <div>Échéance : {date(invoice.dueAt)}</div> : null}
          {invoice.description ? <div className='text-neutral-600'>{invoice.description}</div> : null}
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
          {lines.map((line, index) => (
            <tr key={index} className='border-b border-neutral-200'>
              <td className='py-2'>{line.description}</td>
              <td className='py-2 text-right tabular-nums'>{line.quantity}</td>
              <td className='py-2 text-right tabular-nums'>{money(line.unitPrice, cur)}</td>
              <td className='py-2 text-right tabular-nums'>{money(line.amount, cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <section className='mt-6 ml-auto w-72 space-y-1 tabular-nums'>
        {tax > 0 ? (
          <>
            <div className='flex justify-between'><span>Total HT</span><span>{money(total - tax, cur)}</span></div>
            <div className='flex justify-between'><span>TVA {Number(invoice.taxRate)} %</span><span>{money(tax, cur)}</span></div>
          </>
        ) : null}
        <div className='flex justify-between border-t border-neutral-800 pt-1 text-base font-semibold'><span>Total {tax > 0 ? 'TTC' : ''}</span><span>{money(total, cur)}</span></div>
        <div className='flex justify-between text-neutral-600'><span>Déjà payé</span><span>{money(paid, cur)}</span></div>
        <div className='flex justify-between font-medium'><span>Reste à payer</span><span>{money(Math.max(0, total - paid), cur)}</span></div>
      </section>
      {!organization.vatRegistered ? <p className='mt-8 text-xs text-neutral-500'>Entreprise non assujettie à la TVA.</p> : null}
    </PrintShell>
  );
}
