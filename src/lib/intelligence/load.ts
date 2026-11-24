import type { TenantDb } from '@/lib/tenant-db';
import type { OrganizationProfile } from '@/lib/organization/catalog';
import { analyze, notificationKey, type IntelligenceReport, type Role } from './engine';
import { addDays } from './stats';

const num = (value: { toNumber(): number } | number | null | undefined) =>
  value === null || value === undefined ? 0 : typeof value === 'number' ? value : value.toNumber();

/** Charge les données utiles d'une entreprise et produit son rapport d'intelligence. */
export async function buildIntelligenceReport(db: TenantDb, organization: OrganizationProfile, now = new Date()): Promise<IntelligenceReport> {
  const has = (key: string) => organization.modules.includes(key as never);
  const since28 = addDays(now, -28);
  const since35 = addDays(now, -35);
  const since84 = addDays(now, -84);
  const since14 = addDays(now, -14);
  const since180 = addDays(now, -180);
  const expensesSince = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const none = <T,>() => Promise.resolve([] as T[]);

  const [
    products,
    materials,
    productBalances,
    materialBalances,
    outflows,
    deliveries,
    lots,
    downtimes,
    qualityChecks,
    invoices,
    customers,
    shipmentsForCadence,
    cashClosures,
    inventoryCounts,
    expenses
  ] = await Promise.all([
    has('inventory') ? db.product.findMany({ where: { active: true }, select: { id: true, name: true, unit: true, minimumStock: true } }) : none<{ id: string; name: string; unit: string; minimumStock: number }>(),
    has('inventory') ? db.material.findMany({ where: { active: true }, select: { id: true, name: true, unit: true, minimumStock: true } }) : none<{ id: string; name: string; unit: string; minimumStock: { toNumber(): number } }>(),
    has('inventory')
      ? db.stockMovement.groupBy({ by: ['productId'], where: { kind: 'FINISHED_PRODUCT', productId: { not: null } }, orderBy: { productId: 'asc' }, _sum: { quantity: true } })
      : none<{ productId: string | null; _sum: { quantity: { toNumber(): number } | null } }>(),
    has('inventory')
      ? db.stockMovement.groupBy({ by: ['materialId'], where: { kind: 'RAW_MATERIAL', materialId: { not: null } }, orderBy: { materialId: 'asc' }, _sum: { quantity: true } })
      : none<{ materialId: string | null; _sum: { quantity: { toNumber(): number } | null } }>(),
    has('inventory')
      ? db.stockMovement.findMany({
          where: { createdAt: { gte: since28 }, quantity: { lt: 0 }, kind: { in: ['FINISHED_PRODUCT', 'RAW_MATERIAL'] } },
          select: { kind: true, productId: true, materialId: true, quantity: true, createdAt: true },
          take: 50_000
        })
      : none<{ kind: string; productId: string | null; materialId: string | null; quantity: { toNumber(): number }; createdAt: Date }>(),
    has('sales')
      ? db.shipmentItem.findMany({
          where: { loadedQty: { gt: 0 }, shipment: { status: 'DELIVERED', departureAt: { gte: since84 } } },
          select: { productId: true, loadedQty: true, product: { select: { name: true, unit: true } }, shipment: { select: { departureAt: true } } },
          take: 50_000
        })
      : none<{ productId: string; loadedQty: number; product: { name: string; unit: string }; shipment: { departureAt: Date | null } }>(),
    has('production')
      ? db.productionLot.findMany({ where: { startedAt: { gte: since35 }, status: { not: 'CANCELLED' } }, select: { lineName: true, startedAt: true, quantity: true, rejected: true } })
      : none<{ lineName: string; startedAt: Date; quantity: number; rejected: number }>(),
    has('maintenance')
      ? db.machineDowntime.findMany({ where: { startedAt: { gte: since35 } }, select: { lineName: true, reason: true, startedAt: true, durationMin: true } })
      : none<{ lineName: string; reason: string; startedAt: Date; durationMin: number }>(),
    has('quality')
      ? db.qualityCheck.findMany({ where: { checkedAt: { gte: since14 } }, select: { checkedAt: true, subject: true, result: true } })
      : none<{ checkedAt: Date; subject: string; result: 'PENDING' | 'CONFORMING' | 'NON_CONFORMING' }>(),
    has('finance') || has('sales')
      ? db.invoice.findMany({
          where: { issuedAt: { gte: addDays(now, -730) } },
          select: { customerId: true, subtotal: true, paidAmount: true, dueAt: true, customer: { select: { name: true } }, payments: { select: { amount: true } } },
          take: 20_000
        })
      : none<{ customerId: string; subtotal: { toNumber(): number }; paidAmount: { toNumber(): number }; dueAt: Date | null; customer: { name: string }; payments: { amount: { toNumber(): number } }[] }>(),
    has('sales') ? db.customer.findMany({ where: { active: true }, select: { id: true, name: true, creditLimit: true } }) : none<{ id: string; name: string; creditLimit: { toNumber(): number } }>(),
    has('sales')
      ? db.shipment.findMany({ where: { createdAt: { gte: since180 }, status: { notIn: ['CANCELLED', 'REJECTED'] } }, select: { customerId: true, createdAt: true }, take: 50_000 })
      : none<{ customerId: string; createdAt: Date }>(),
    has('finance') ? db.cashClosure.findMany({ where: { businessDate: { gte: since14 } }, select: { businessDate: true, paymentMode: true, variance: true } }) : none<{ businessDate: Date; paymentMode: string; variance: { toNumber(): number } }>(),
    has('inventory')
      ? db.inventoryCount.findMany({
          where: { countedAt: { gte: since14 } },
          select: { countedAt: true, theoreticalQty: true, variance: true, product: { select: { name: true } }, material: { select: { name: true } } }
        })
      : none<{ countedAt: Date; theoreticalQty: { toNumber(): number }; variance: { toNumber(): number }; product: { name: string } | null; material: { name: string } | null }>(),
    has('finance') ? db.expense.findMany({ where: { spentAt: { gte: expensesSince } }, select: { spentAt: true, category: true, amount: true } }) : none<{ spentAt: Date; category: string; amount: { toNumber(): number } }>()
  ]);

  const productStock = new Map(productBalances.map((row) => [row.productId as string, num(row._sum.quantity)]));
  const materialStock = new Map(materialBalances.map((row) => [row.materialId as string, num(row._sum.quantity)]));
  const outflowsFor = (kind: 'FINISHED_PRODUCT' | 'RAW_MATERIAL', id: string) =>
    outflows
      .filter((row) => row.kind === kind && (kind === 'FINISHED_PRODUCT' ? row.productId === id : row.materialId === id))
      .map((row) => ({ date: row.createdAt, quantity: -num(row.quantity) }));

  const balances = invoices.map((invoice) => {
    const paid = Math.max(num(invoice.paidAmount), invoice.payments.reduce((total, payment) => total + num(payment.amount), 0));
    return { customerId: invoice.customerId, customerName: invoice.customer.name, balance: Math.max(0, num(invoice.subtotal) - paid), dueAt: invoice.dueAt };
  });
  const outstanding = new Map<string, number>();
  for (const row of balances) outstanding.set(row.customerId, (outstanding.get(row.customerId) ?? 0) + row.balance);
  const orderDates = new Map<string, Date[]>();
  for (const shipment of shipmentsForCadence) orderDates.set(shipment.customerId, [...(orderDates.get(shipment.customerId) ?? []), shipment.createdAt]);

  return analyze({
    now,
    modules: organization.modules,
    vocabulary: organization.vocabulary,
    currency: organization.currency,
    stockItems: [
      ...products.map((product) => ({
        id: product.id,
        kind: 'product' as const,
        name: product.name,
        unit: product.unit,
        minimum: product.minimumStock,
        quantity: productStock.get(product.id) ?? 0,
        outflows: outflowsFor('FINISHED_PRODUCT', product.id)
      })),
      ...materials.map((material) => ({
        id: material.id,
        kind: 'material' as const,
        name: material.name,
        unit: material.unit,
        minimum: num(material.minimumStock),
        quantity: materialStock.get(material.id) ?? 0,
        outflows: outflowsFor('RAW_MATERIAL', material.id)
      }))
    ],
    deliveries: deliveries
      .filter((item) => item.shipment.departureAt)
      .map((item) => ({ productId: item.productId, productName: item.product.name, unit: item.product.unit, date: item.shipment.departureAt as Date, quantity: item.loadedQty })),
    lots: lots.map((lot) => ({ line: lot.lineName, date: lot.startedAt, quantity: lot.quantity, rejected: lot.rejected })),
    downtimes: downtimes.map((stop) => ({ line: stop.lineName, reason: stop.reason, startedAt: stop.startedAt, durationMin: stop.durationMin })),
    qualityChecks,
    openInvoices: balances.filter((row) => row.balance > 0),
    customers: customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      creditLimit: num(customer.creditLimit),
      outstanding: outstanding.get(customer.id) ?? 0,
      orderDates: orderDates.get(customer.id) ?? []
    })),
    cashClosures: cashClosures.map((row) => ({ businessDate: row.businessDate, mode: row.paymentMode, variance: num(row.variance) })),
    inventoryCounts: inventoryCounts.map((row) => ({ date: row.countedAt, name: row.product?.name ?? row.material?.name ?? 'Référence', theoretical: num(row.theoreticalQty), variance: num(row.variance) })),
    expenses: expenses.map((row) => ({ spentAt: row.spentAt, category: row.category, amount: num(row.amount) }))
  });
}

/**
 * Transforme les alertes critiques et à surveiller en notifications pour les
 * comptes concernés. Une même situation n'est notifiée qu'une fois par jour.
 */
export async function publishInsightNotifications(db: TenantDb, report: IntelligenceReport, now = new Date()) {
  const important = report.insights.filter((insight) => insight.severity !== 'info');
  if (!important.length) return 0;
  const roles = [...new Set(important.flatMap((insight) => insight.audience))];
  const users = await db.appUser.findMany({ where: { active: true, role: { in: roles } }, select: { id: true, role: true } });
  const rows = important.flatMap((insight) =>
    users
      .filter((user) => insight.audience.includes(user.role as Role))
      .map((user) => ({
        userId: user.id,
        eventKey: notificationKey(insight, user.id, now),
        title: insight.severity === 'critical' ? `Alerte : ${insight.title}` : insight.title,
        body: `${insight.detail} ${insight.recommendation}`.slice(0, 1000),
        href: '/dashboard/intelligence'
      }))
  );
  if (!rows.length) return 0;
  const created = await db.appNotification.createMany({ data: rows, skipDuplicates: true });
  return created.count;
}
