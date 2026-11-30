import PageContainer from '@/components/layout/page-container';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requirePathAccess } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { formatMoney } from '@/lib/organization/catalog';
import { InvoiceComposer, type InvoiceRow } from './invoice-composer';
import { RatesCard } from '@/features/finance/components/rates-card';
import { latestRates } from '@/lib/finance/rates';

/** Facturation : factures de services et de ventes, soldes, nouvelle facture. */
export async function InvoicesView({ path }: { path: string }) {
  const { db, organization, user } = await requirePathAccess(path);
  const rates = await latestRates(db);
  const [invoices, customers, products] = await Promise.all([
    db.invoice.findMany({ include: { customer: { select: { name: true } }, lines: true }, orderBy: { issuedAt: 'desc' }, take: 300 }),
    db.customer.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 2000 }),
    organization.modules.includes('inventory') || organization.modules.includes('sales')
      ? db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true }, orderBy: { name: 'asc' } })
      : Promise.resolve([])
  ]);
  const org = await rootDb.organization.findUnique({ where: { id: organization.id }, select: { vatRegistered: true, vatRate: true } });
  const money = (n: number) => formatMoney(n, organization.currency);
  const billed = invoices.reduce((sum, invoice) => sum + invoice.subtotal.toNumber(), 0);
  const due = invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.subtotal.toNumber() - invoice.paidAmount.toNumber()), 0);
  const overdue = invoices.filter((invoice) => invoice.dueAt && invoice.dueAt < new Date() && invoice.subtotal.greaterThan(invoice.paidAmount)).length;
  const rows: InvoiceRow[] = invoices.map((invoice) => ({
    id: invoice.id,
    invoiceNo: invoice.invoiceNo,
    kind: invoice.kind,
    customer: invoice.customer.name,
    description: invoice.description ?? invoice.lines.map((line) => line.description).join(', '),
    issuedAt: invoice.issuedAt.toISOString(),
    dueAt: invoice.dueAt?.toISOString() ?? null,
    total: invoice.subtotal.toNumber(),
    paid: invoice.paidAmount.toNumber()
  }));
  return (
    <PageContainer
      pageTitle='Facturation'
      pageDescription='Facturez des prestations, des services ou des ventes sans bon de sortie. Les encaissements se rattachent ensuite depuis la caisse.'
    >
      <div className='w-full min-w-0 space-y-4'>
        <div className='af-stagger grid grid-cols-1 gap-3 sm:grid-cols-3'>
          {[
            ['Facturé', money(billed), `${invoices.length} factures récentes`],
            ['Reste à encaisser', money(due), 'Toutes factures confondues'],
            ['En retard', String(overdue), 'Échéance dépassée avec solde dû']
          ].map(([label, value, hint]) => (
            <Card key={label} className='af-metric'>
              <CardHeader>
                <CardDescription>{label}</CardDescription>
                <CardTitle className='text-2xl tabular-nums'>{value}</CardTitle>
                <CardDescription className='text-xs'>{hint}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
        <RatesCard base={organization.currency} rates={rates} canEdit={user.role === 'DG' || user.role === 'FINANCE'} />
        <InvoiceComposer
          invoices={rows}
          customers={customers.map((customer) => ({ value: customer.id, label: customer.name }))}
          products={products.map((product) => ({ value: product.id, label: `${product.name} — ${product.format}` }))}
          currency={organization.currency}
          vat={org?.vatRegistered ? Number(org.vatRate) : 0}
        />
      </div>
    </PageContainer>
  );
}
