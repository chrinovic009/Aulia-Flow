import PageContainer from '@/components/layout/page-container';
import { canDo, requirePathAccess } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { PosTerminal } from './pos-terminal';
import { latestRates } from '@/lib/finance/rates';

/** Caisse : vente au comptoir rapide, par point de vente. */
export async function PosView({ path }: { path: string }) {
  const context = await requirePathAccess(path);
  const { db, organization, siteId } = context;
  const inventory = organization.modules.includes('inventory');
  const startOfDay = new Date(new Date().setHours(0, 0, 0, 0));
  const [products, tariffs, stock, sites, org, tickets] = await Promise.all([
    db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true }, orderBy: { name: 'asc' } }),
    db.tariff.findMany({ where: { customerId: null, validFrom: { lte: new Date() }, OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }] }, orderBy: { validFrom: 'desc' }, select: { productId: true, unitPrice: true, siteId: true } }),
    inventory ? db.stockMovement.groupBy({ by: ['productId', 'siteId'], where: { kind: 'FINISHED_PRODUCT', productId: { not: null } }, _sum: { quantity: true }, orderBy: { productId: 'asc' } }) : Promise.resolve([]),
    siteId ? Promise.resolve([]) : db.site.findMany({ where: { active: true }, select: { id: true, name: true, kind: true }, orderBy: { name: 'asc' } }),
    rootDb.organization.findUnique({ where: { id: organization.id }, select: { vatRegistered: true, vatRate: true } }),
    db.invoice.findMany({ where: { kind: 'POS', issuedAt: { gte: startOfDay } }, select: { id: true, invoiceNo: true, subtotal: true, issuedAt: true, siteId: true, refundOfId: true }, orderBy: { issuedAt: 'desc' }, take: 200 })
  ]);
  // Prix général (sans site) et prix propres à chaque point de vente.
  const price = new Map<string, number>();
  const bySite: Record<string, Record<string, number>> = {};
  for (const tariff of tariffs) {
    if (tariff.siteId) {
      bySite[tariff.siteId] ??= {};
      bySite[tariff.siteId][tariff.productId] ??= Number(tariff.unitPrice);
    } else if (!price.has(tariff.productId)) price.set(tariff.productId, Number(tariff.unitPrice));
  }
  const rates = await latestRates(db);
  const stockBySite: Record<string, Record<string, number>> = {};
  for (const row of stock) {
    if (!row.productId) continue;
    const key = row.siteId ?? '';
    stockBySite[key] ??= {};
    stockBySite[key][row.productId] = Number(row._sum.quantity ?? 0);
  }
  return (
    <PageContainer pageTitle='Caisse' pageDescription='Vente au comptoir : touchez les articles, encaissez, imprimez le ticket. Fonctionne aussi sans réseau.'>
      <PosTerminal
        currency={organization.currency}
        products={products.map((p) => ({ id: p.id, name: p.name, format: p.format, price: price.get(p.id) ?? 0 }))}
        sitePrices={bySite}
        rates={rates}
        stockBySite={inventory ? stockBySite : null}
        fixedSite={siteId}
        sites={sites.filter((s) => s.kind === 'POINT_OF_SALE' || s.kind === 'WAREHOUSE' || s.kind === 'OTHER').map((s) => ({ id: s.id, name: s.name }))}
        vat={org?.vatRegistered ? Number(org.vatRate) : 0}
        tickets={tickets.map((t) => ({ id: t.id, no: t.invoiceNo, total: Number(t.subtotal), at: t.issuedAt.toISOString(), siteId: t.siteId, isRefund: Boolean(t.refundOfId), refunded: tickets.some((r) => r.refundOfId === t.id) }))}
        canRefund={(context.grants.roles.includes('DG') || context.grants.roles.includes('FINANCE')) && canDo(context, 'pos.refund')}
        canClose={canDo(context, 'pos.close')}
      />
    </PageContainer>
  );
}
