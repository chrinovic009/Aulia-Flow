import PageContainer from '@/components/layout/page-container';
import { requirePathAccess } from '@/lib/auth/app-access';
import { roleLabel } from '@/lib/organization/catalog';
import { SitesManager } from '@/features/sites/components/sites-manager';

export const metadata = { title: 'Sites & points de vente' };
export const dynamic = 'force-dynamic';

export default async function SitesPage() {
  const { db, organization } = await requirePathAccess('/dashboard/admin/sites');
  const inventory = organization.modules.includes('inventory');
  const [sites, users, products, materials, sales] = await Promise.all([
    db.site.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], include: { _count: { select: { users: true, employees: true } } } }),
    db.appUser.findMany({ where: { role: { not: 'AULIA' }, active: true }, select: { id: true, fullName: true, role: true, jobTitle: true, siteId: true }, orderBy: { fullName: 'asc' } }),
    inventory ? db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true }, orderBy: { name: 'asc' } }) : Promise.resolve([]),
    inventory ? db.material.findMany({ where: { active: true }, select: { id: true, name: true, unit: true }, orderBy: { name: 'asc' } }) : Promise.resolve([]),
    db.invoice.groupBy({ by: ['siteId'], where: { issuedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }, _sum: { subtotal: true }, _count: { _all: true }, orderBy: { siteId: 'asc' } })
  ]);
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
    </PageContainer>
  );
}
