import PageContainer from '@/components/layout/page-container';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requirePathAccess } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { formatMoney } from '@/lib/organization/catalog';
import { PurchasesBoard, type OrderRow } from './purchases-board';

/** Fournisseurs, bons de commande, réceptions et règlements. */
export async function PurchasesView({ path }: { path: string }) {
  const { db, organization, user } = await requirePathAccess(path);
  const inventory = organization.modules.includes('inventory');
  const [suppliers, orders, materials, products] = await Promise.all([
    db.supplier.findMany({ orderBy: { name: 'asc' } }),
    db.purchaseOrder.findMany({
      include: { supplier: { select: { name: true } }, lines: true, expenses: { select: { amount: true } } },
      orderBy: { orderedAt: 'desc' },
      take: 300
    }),
    inventory ? db.material.findMany({ where: { active: true }, select: { id: true, name: true, unit: true }, orderBy: { name: 'asc' } }) : Promise.resolve([]),
    inventory ? db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true }, orderBy: { name: 'asc' } }) : Promise.resolve([])
  ]);
  const org = await rootDb.organization.findUnique({ where: { id: organization.id }, select: { vatRegistered: true, vatRate: true } });
  const money = (n: number) => formatMoney(n, organization.currency);
  const rows: OrderRow[] = orders.map((order) => ({
    id: order.id,
    code: order.code,
    supplier: order.supplier.name,
    status: order.status,
    orderedAt: order.orderedAt.toISOString(),
    expectedAt: order.expectedAt?.toISOString() ?? null,
    total: order.total.toNumber(),
    paid: order.expenses.reduce((sum, expense) => sum + expense.amount.toNumber(), 0),
    note: order.note ?? '',
    lines: order.lines.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: line.quantity.toNumber(),
      receivedQty: line.receivedQty.toNumber(),
      unitPrice: line.unitPrice.toNumber()
    }))
  }));
  const open = rows.filter((row) => row.status === 'ORDERED' || row.status === 'PARTIALLY_RECEIVED');
  const owed = rows.filter((row) => row.status !== 'CANCELLED').reduce((sum, row) => sum + Math.max(0, row.total - row.paid), 0);
  const late = open.filter((row) => row.expectedAt && new Date(row.expectedAt) < new Date()).length;
  return (
    <PageContainer pageTitle='Fournisseurs & achats' pageDescription='Commandez, réceptionnez et réglez vos fournisseurs. Les réceptions alimentent le stock quand il est suivi.'>
      <div className='w-full min-w-0 space-y-4'>
        <div className='af-stagger grid grid-cols-1 gap-3 sm:grid-cols-3'>
          {[
            ['Commandes en cours', String(open.length), `${late} en retard de livraison`],
            ['Dû aux fournisseurs', money(owed), 'Bons non annulés, hors réglé'],
            ['Fournisseurs actifs', String(suppliers.filter((s) => s.active).length), `${suppliers.length} au total`]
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
        <PurchasesBoard
          role={user.role}
          vat={org?.vatRegistered ? Number(org.vatRate) : 0}
          currency={organization.currency}
          orders={rows}
          suppliers={suppliers.map((s) => ({ id: s.id, name: s.name, category: s.category ?? '', phone: s.phone ?? '', email: s.email ?? '', active: s.active }))}
          items={[
            ...materials.map((m) => ({ value: `m:${m.id}`, label: `${m.name} (${m.unit})` })),
            ...products.map((p) => ({ value: `p:${p.id}`, label: `${p.name} — ${p.format}` }))
          ]}
        />
      </div>
    </PageContainer>
  );
}
