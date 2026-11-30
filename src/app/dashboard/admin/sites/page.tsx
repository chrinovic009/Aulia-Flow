import PageContainer from '@/components/layout/page-container';
import { requirePathAccess } from '@/lib/auth/app-access';
import { roleLabel } from '@/lib/organization/catalog';
import { SitesManager } from '@/features/sites/components/sites-manager';
import { PricesEditor } from '@/features/sites/components/prices-editor';

export const metadata = { title: 'Sites & points de vente' };
export const dynamic = 'force-dynamic';

export default async function SitesPage() {
  const { db, organization } = await requirePathAccess('/dashboard/admin/sites');
  const inventory = organization.modules.includes('inventory');
  const [sites, users, products, materials, sales] = await Promise.all([
    db.site.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], include: { _count: { select: { users: true, employees: true } } } }),
    db.appUser.findMany({ where: { role: { not: 'AULIA' }, active: true }, select: { id: true, fullName: true, role: true, jobTitle: true, siteId: true }, orderBy: { fullName: 'asc' } }),
    inventory || organization.modules.includes('pos') ? db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true }, orderBy: { name: 'asc' } }) : Promise.resolve([]),
    inventory ? db.material.findMany({ where: { active: true }, select: { id: true, name: true, unit: true }, orderBy: { name: 'asc' } }) : Promise.resolve([]),
    db.invoice.groupBy({ by: ['siteId'], where: { issuedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }, _sum: { subtotal: true }, _count: { _all: true }, orderBy: { siteId: 'asc' } })
  ]);
  const tariffs = organization.modules.includes('pos')
    ? await db.tariff.findMany({ where: { customerId: null, OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }] }, orderBy: { validFrom: 'desc' }, select: { productId: true, siteId: true, unitPrice: true } })
    : [];
  const general = new Map<string, number>();
  const sitePrices: Record<string, Record<string, number>> = {};
  for (const t of tariffs) {
    if (t.siteId) {
      sitePrices[t.siteId] ??= {};
      sitePrices[t.siteId][t.productId] ??= Number(t.unitPrice);
    } else if (!general.has(t.productId)) general.set(t.productId, Number(t.unitPrice));
  }
  const today = new Map(sales.map((row) => [row.siteId ?? '', { total: Number(row._sum.subtotal ?? 0), count: row._count._all }]));
  return (
    <PageContainer pageTitle='Sites & points de vente' pageDescription='Usines, dépôts, points de vente et agences : chaque site a ses opérations, son stock et ses équipes.'>
      <SitesManager
        currency={organization.currency}
        inventory={inventory}
        sites={sites.map((site) => ({ id: site.id, name: site.name, code: site.code ?? '', kind: site.kind, city: site.city ?? '', address: site.address ?? '', phone: site.phone ?? '', active: site.active, users: site._count.users, employees: site._count.employees, todaySales: today.get(site.id)?.total ?? 0, todayTickets: today.get(site.id)?.count ?? 0 }))}
        users={users.map((u) => ({ id: u.id, name: u.fullName, role: u.jobTitle || roleLabel(u.role, organization.vocabulary), siteId: u.siteId, isDg: u.role === 'DG' }))}
        items={[...products.map((p) => ({ value: `p:${p.id}`, label: `${p.name} — ${p.format}` })), ...materials.map((m) => ({ value: `m:${m.id}`, label: `${m.name} (${m.unit})` }))]}
      />
      {organization.modules.includes('pos') ? (
        <div className='mt-6'>
          <PricesEditor
            currency={organization.currency}
            sites={sites.filter((s) => s.active && s.kind === 'POINT_OF_SALE').map((s) => ({ id: s.id, name: s.name }))}
            products={products.map((p) => ({ id: p.id, name: `${p.name} — ${p.format}`, general: general.get(p.id) ?? null }))}
            prices={sitePrices}
          />
        </div>
      ) : null}
    </PageContainer>
  );
}
