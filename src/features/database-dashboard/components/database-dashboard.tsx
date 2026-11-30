import PageContainer from '@/components/layout/page-container';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { requireAppRole, type AppRole } from '@/lib/auth/app-access';
import { withDatabaseReadRetry } from '@/lib/db';
import type { TenantDb } from '@/lib/tenant-db';
import { capitalize, CURRENCIES, formatMoney, type ModuleKey, type Vocabulary } from '@/lib/organization/catalog';
import { CatalogManager } from './catalog-manager';
import { EntryForms } from './entry-forms';
import { SupplyRequestsPanel, type SupplyRequestRow } from './supply-requests-panel';
import Link from 'next/link';
import { insightsForRole, type Insight, type Role } from '@/lib/intelligence/engine';
import { buildIntelligenceReport } from '@/lib/intelligence/load';
import { InsightList } from '@/features/intelligence/components/intelligence-view';

type Section = { title: string; headers: string[]; rows: string[][] };
type Metric = { label: string; value: string; detail: string };
type DashboardData = { metrics: Metric[]; sections: Section[] };
type SectionKey =
  | 'overview'
  | 'production'
  | 'logistics'
  | 'finance'
  | 'commercial'
  | 'operations'
  | 'approvals'
  | 'stock'
  | 'catalog'
  | 'teams'
  | 'lots'
  | 'inputs'
  | 'quality'
  | 'maintenance'
  | 'performance'
  | 'cash'
  | 'sales'
  | 'receivables'
  | 'expenses'
  | 'reports'
  | 'orders'
  | 'clients'
  | 'pricing'
  | 'zones'
  | 'analytics'
  | 'finished-goods'
  | 'dispatch'
  | 'returns'
  | 'inventory'
  | 'receipts'
  | 'loading'
  | 'closing';

const sectionTitle = (section: SectionKey, t: Vocabulary): string => ({
  overview: 'Cockpit global',
  production: `${t.operations} & rendement`,
  logistics: 'Stocks & expéditions',
  finance: 'Trésorerie & créances',
  commercial: 'Commercial & réseau',
  operations: 'Pilotage opérationnel',
  approvals: 'Approbations & bons de sortie',
  stock: `Stocks & ${t.depot.toLowerCase()}`,
  catalog: 'Catalogue & références',
  teams: 'Équipes & présences',
  lots: capitalize(t.lots),
  inputs: capitalize(t.materials),
  quality: 'Rebuts, pertes & qualité',
  maintenance: 'Arrêts & maintenance',
  performance: 'Rendement & objectifs du jour',
  cash: 'Caisses & encaissements',
  sales: 'Ventes & bons de sortie',
  receivables: `Créances & comptes ${t.customers.toLowerCase()}`,
  expenses: 'Dépenses & achats',
  reports: 'Bilan & rapports financiers',
  orders: 'Saisie & commandes',
  clients: `${capitalize(t.customers)} & réseau de distribution`,
  pricing: 'Tarification & offres',
  zones: 'Zones de vente & couverture',
  analytics: 'Analyses commerciales & tendances',
  'finished-goods': capitalize(t.finishedGoods),
  dispatch: 'Bons de sortie & expéditions',
  returns: `${capitalize(t.containers)} & retours`,
  inventory: 'Mouvements & inventaires',
  receipts: `Réception & entrées en stock`,
  loading: 'Chargement & contrôle au quai',
  closing: 'Inventaire de fin de poste'
})[section];

const fmtInt = (n: number) => new Intl.NumberFormat('fr-FR').format(n);
const fmtLiters = (n: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n)} L`;
type VolumeProduct = { name: string; format?: string; unit?: string; litersPerUnit?: { toNumber(): number } | number | string | null };
type LoadedVolumeItem = { loadedQty: number; product: VolumeProduct };
function litersPerStockUnit(product: VolumeProduct): number | null {
  const saved = product.litersPerUnit;
  const explicit = typeof saved === 'object' && saved !== null && 'toNumber' in saved
    ? saved.toNumber()
    : Number(saved);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const normalizedUnit = (product.unit ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (!['unite', 'piece', 'bidon', 'bonbonne', 'bouteille', 'sachet', 'flacon', 'litre'].includes(normalizedUnit)) return null;
  const match = `${product.format ?? ''} ${product.name}`.match(/(\d+(?:[.,]\d+)?)\s*(ml|cl|l|litres?)\b/i);
  if (!match) return null;
  const amount = Number(match[1].replace(',', '.'));
  const unit = match[2].toLowerCase();
  return unit === 'ml' ? amount / 1000 : unit === 'cl' ? amount / 100 : amount;
}
function deliveredVolume(items: LoadedVolumeItem[]) {
  let liters = 0;
  let unconfiguredUnits = 0;
  for (const item of items) {
    const litersPerUnit = litersPerStockUnit(item.product);
    if (litersPerUnit === null) unconfiguredUnits += item.loadedQty;
    else liters += item.loadedQty * litersPerUnit;
  }
  return { liters, unconfiguredUnits };
}
const volumeDetail = (volume: ReturnType<typeof deliveredVolume>) => volume.unconfiguredUnits
  ? `${fmtInt(volume.unconfiguredUnits)} unité(s) ignorée(s) : volume à renseigner dans le catalogue Manager`
  : 'Quantités chargées multipliées par le volume de chaque unité de stock';
const volumeLabel = (volume: ReturnType<typeof deliveredVolume>) => volume.unconfiguredUnits
  ? `${fmtLiters(volume.liters)} · incomplet`
  : fmtLiters(volume.liters);
const dateLabel = (date: Date | null | undefined) =>
  date
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
    : '—';
const shipmentStatusLabel = (status: string) => ({
  DRAFT: 'Brouillon',
  PENDING_FINANCE: 'En attente de décision Finance',
  AUTHORIZED: 'Autorisé',
  LOADING: 'Chargement en cours',
  DELIVERED: 'Livré',
  REJECTED: 'Rejeté',
  CANCELLED: 'Annulé'
}[status] ?? status);
const orderLineLabel = (line: { product: { name: string; format?: string; returnableContainer?: boolean }; quantity?: number; orderedQty?: number; containerMode?: string }) => {
  const quantity = line.quantity ?? line.orderedQty ?? 0;
  const operation = line.product.returnableContainer
    ? line.containerMode === 'REFILL' ? 'remplissage de l’emballage du client' : 'achat avec emballage'
    : '';
  return `${line.product.name}: ${fmtInt(quantity)}${operation ? ` (${operation})` : ''}`;
};
const returnConditionLabel = (condition: string) => ({
  REUSABLE: 'Réutilisable',
  DAMAGED: 'Endommagé',
  NON_CONFORMING: 'Non conforme'
}[condition] ?? condition);
const stockKindLabel = (kind: string, t: Vocabulary) => ({
  FINISHED_PRODUCT: t.product,
  RAW_MATERIAL: t.material,
  RETURNABLE_CONTAINER: t.container
}[kind] ?? kind);
const paymentModeLabel = (mode: string) => ({
  CASH: 'Espèces',
  BANK_TRANSFER: 'Virement',
  MPESA: 'M-Pesa',
  ORANGE_MONEY: 'Orange Money',
  AIRTEL_MONEY: 'Airtel Money',
  CREDIT: 'Crédit'
}[mode] ?? mode);
const qualityResultLabel = (result: string) => ({
  PENDING: 'À évaluer',
  CONFORMING: 'Conforme',
  NON_CONFORMING: 'Non conforme'
}[result] ?? result);
function formatQualityParameters(parameters: unknown): string {
  if (!Array.isArray(parameters) || parameters.length === 0) return '—';
  return parameters
    .map((entry) => {
      const item = (entry ?? {}) as { name?: unknown; value?: unknown; unit?: unknown };
      const unit = typeof item.unit === 'string' && item.unit ? ` ${item.unit}` : '';
      return `${String(item.name ?? '?')} : ${String(item.value ?? '—')}${unit}`;
    })
    .join(' · ');
}
const metric = (label: string, value: string, detail: string): Metric => ({ label, value, detail });
const table = (title: string, headers: string[], rows: string[][]): Section => ({
  title,
  headers,
  rows
});

/**
 * Les volumes en litres n'ont de sens que si l'entreprise a renseigné le volume
 * de ses articles (eau, boissons, carburant…). Sinon, on retire ces indicateurs
 * plutôt que d'afficher des valeurs incomplètes.
 */
function withoutVolume(data: DashboardData): DashboardData {
  const isVolume = (label: string) => /volume/i.test(label);
  return {
    metrics: data.metrics.filter((item) => !isVolume(item.label)),
    sections: data.sections
      .filter((section) => !isVolume(section.title))
      .map((section) => {
        const keep = section.headers.map((header) => !isVolume(header));
        return {
          ...section,
          headers: section.headers.filter((_, index) => keep[index]),
          rows: section.rows.map((row) => row.filter((_, index) => keep[index]))
        };
      })
  };
}

async function settleReadQueries<T extends readonly unknown[]>(
  queries: { [Index in keyof T]: Promise<T[Index]> }
): Promise<T> {
  const results = await Promise.allSettled(queries);
  const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failed) throw failed.reason;
  return results.map((result) => (result as PromiseFulfilledResult<unknown>).value) as unknown as T;
}

type LoadContext = {
  db: TenantDb;
  t: Vocabulary;
  modules: ModuleKey[];
  fmtMoney: (n: number) => string;
  currencySymbol: string;
};

async function loadData(ctx: LoadContext, role: AppRole, section: SectionKey): Promise<DashboardData> {
  const { db, t, modules, fmtMoney, currencySymbol } = ctx;
  const has = (key: ModuleKey) => modules.includes(key);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (role === 'DG' && section === 'overview') {
    const [production, sales, cash, stocks, products, tariffs, shipments, deliveredToday, lots, lastClosure, containerFlows] = await settleReadQueries([
      db.productionLot.aggregate({
        where: { startedAt: { gte: today, lt: tomorrow } },
        _sum: { quantity: true, rejected: true },
        _count: true
      }),
      db.invoice.aggregate({
        where: { shipment: { departureAt: { gte: today, lt: tomorrow } } },
        _sum: { subtotal: true }
      }),
      db.payment.aggregate({ where: { receivedAt: { gte: today, lt: tomorrow } }, _sum: { amount: true } }),
      db.stockMovement.groupBy({ by: ['productId'], where: { kind: 'FINISHED_PRODUCT', productId: { not: null } }, orderBy: { productId: 'asc' }, _sum: { quantity: true } }),
      db.product.findMany({ where: { active: true }, select: { id: true, name: true, format: true, unit: true } }),
      db.tariff.findMany({ where: { customerId: null, validFrom: { lte: new Date() }, OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }], customerType: { in: ['DETAIL', 'Détail', 'TOUS'], mode: 'insensitive' } }, orderBy: { validFrom: 'desc' }, select: { productId: true, customerType: true, unitPrice: true } }),
      db.shipment.findMany({
        include: { customer: true, items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50
      }),
      db.shipment.findMany({ where: { departureAt: { gte: today, lt: tomorrow } }, include: { invoice: true, items: { include: { product: true } } } }),
      db.productionLot.findMany({
        include: { product: true },
        orderBy: { startedAt: 'desc' },
        take: 10
      }),
      db.operationalClosure.findFirst({ orderBy: { businessDate: 'desc' } }),
      db.consignmentFlow.groupBy({ by: ['customerId', 'containerProductId'], where: { containerProductId: { not: null }, condition: 'REUSABLE' }, orderBy: [{ customerId: 'asc' }, { containerProductId: 'asc' }], _sum: { quantity: true } })
    ]);
    const tariffByProduct = new Map<string, { price: number; priority: number }>();
    for (const tariff of tariffs) {
      const category = tariff.customerType.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      const priority = category === 'TOUS' ? 1 : 2;
      const current = tariffByProduct.get(tariff.productId);
      if (!current || priority > current.priority) tariffByProduct.set(tariff.productId, { price: tariff.unitPrice.toNumber(), priority });
    }
    const stockRows = stocks.flatMap((row) => {
      if (!row.productId) return [];
      const product = products.find((item) => item.id === row.productId);
      const qty = row._sum?.quantity?.toNumber() ?? 0;
      return product ? [{ product, qty, price: tariffByProduct.get(product.id)?.price }] : [];
    });
    const valuedStock = stockRows.reduce((sum, row) => sum + Math.max(0, row.qty) * (row.price ?? 0), 0);
    const unpriced = stockRows.filter((row) => row.qty > 0 && row.price === undefined).length;
    const closedSummary = lastClosure?.summary && typeof lastClosure.summary === 'object' ? lastClosure.summary as Record<string, unknown> : null;
    const dailyCostKnown = deliveredToday.length > 0 && deliveredToday.every((shipment) => shipment.invoice && shipment.items.every((item) => item.costBase !== null));
    const dailyRevenue = deliveredToday.reduce((sum, shipment) => sum + (shipment.invoice?.subtotal.toNumber() ?? 0), 0);
    const dailyCost = deliveredToday.reduce((sum, shipment) => sum + shipment.items.reduce((itemSum, item) => itemSum + (item.costBase?.toNumber() ?? 0), 0), 0);
    const deliveredTodayVolume = deliveredVolume(deliveredToday.flatMap((shipment) => shipment.items));
    const circulation = new Map<string, { client: string; product: string; quantity: number }>();
    const [circulationCustomers, circulationProducts] = await settleReadQueries([
      db.customer.findMany({ where: { id: { in: containerFlows.map((flow) => flow.customerId) } }, select: { id: true, name: true } }),
      db.product.findMany({ where: { id: { in: containerFlows.flatMap((flow) => flow.containerProductId ? [flow.containerProductId] : []) } }, select: { id: true, name: true } })
    ]);
    for (const flow of containerFlows) {
      if (!flow.containerProductId) continue;
      circulation.set(`${flow.customerId}:${flow.containerProductId}`, {
        client: circulationCustomers.find((customer) => customer.id === flow.customerId)?.name ?? 'Client',
        product: circulationProducts.find((product) => product.id === flow.containerProductId)?.name ?? t.container,
        quantity: Math.max(0, -(flow._sum?.quantity ?? 0))
      });
    }
    return {
      metrics: [
        ...(has('production') ? [
          metric(
            `${t.lots} enregistrés aujourd’hui`,
            fmtInt(production._count),
            `D’après les ${t.lots.toLowerCase()} saisis`
          ),
          metric(
            'Unités produites aujourd’hui',
            fmtInt(production._sum.quantity ?? 0),
            `Quantité saisie dans les ${t.lots.toLowerCase()}`
          )
        ] : []),
        metric(
          'Facturation du jour',
          fmtMoney(sales._sum.subtotal?.toNumber() ?? 0),
          'Factures émises aujourd’hui'
        ),
        metric(
          'Encaissements du jour',
          fmtMoney(cash._sum.amount?.toNumber() ?? 0),
          'Paiements reçus aujourd’hui'
        ),
        metric('Marge brute du jour', deliveredToday.length === 0 ? '—' : dailyCostKnown ? fmtMoney(dailyRevenue - dailyCost) : 'Non calculable', deliveredToday.length === 0 ? 'Aucune livraison enregistrée aujourd’hui' : dailyCostKnown ? 'Ventes sorties moins coût des lots livrés' : 'Coût inconnu sur au moins un lot livré'),
        metric('Volume livré aujourd’hui', volumeLabel(deliveredTodayVolume), volumeDetail(deliveredTodayVolume)),
        metric('Valeur estimée du stock', fmtMoney(valuedStock), `Au tarif courant détail/TOUS${unpriced ? ` · ${unpriced} référence(s) sans tarif` : ''}`),
        metric('Dernière clôture', lastClosure ? dateLabel(lastClosure.businessDate) : 'Aucune', lastClosure ? `Écart stock ${lastClosure.inventoryVariance.toString()} · caisse ${lastClosure.cashVariance.toString()}` : 'Aucune journée clôturée')
      ],
      sections: [
        ...(has('production') ? [table(
          `${t.operations} récente`,
          [t.lot, t.product, t.line, 'Quantité', 'Rebuts', 'Date'],
          lots.map((x) => [
            x.lotCode,
            x.product.name,
            x.lineName,
            fmtInt(x.quantity),
            fmtInt(x.rejected),
            dateLabel(x.startedAt)
          ])
        )] : []),
        table(
          'Bons de sortie récents',
          ['Bon', t.customer, 'Statut', t.products, 'Volume livré (L)', 'Créé le'],
          shipments.map((x) => [
            x.slipCode,
            x.customer.name,
            shipmentStatusLabel(x.status),
            x.items.map(orderLineLabel).join(', '),
            x.status === 'DELIVERED' ? volumeLabel(deliveredVolume(x.items)) : '—',
            dateLabel(x.createdAt)
          ])
        ),
        table(
          'Stock théorique & valorisation au tarif courant',
          [t.product, 'Quantité nette', `Prix unitaire (${currencySymbol})`, `Valeur estimée (${currencySymbol})`],
          stockRows.map((x) => [x.product.name, fmtInt(x.qty), x.price === undefined ? 'Tarif manquant' : fmtMoney(x.price), x.price === undefined ? 'Non valorisée' : fmtMoney(Math.max(0, x.qty) * x.price)])
        ),
        table(
          'Synthèse de la dernière clôture validée',
          ['Indicateur', 'Valeur'],
          closedSummary ? Object.entries(closedSummary).map(([key, value]) => [key, String(value ?? '—')]) : []
        ),
        ...(has('consignment') ? [table(
          `${capitalize(t.containers)} en circulation par ${t.customer.toLowerCase()}`,
          [t.customer, 'Référence', 'Quantité estimée chez le client'],
          [...circulation.values()].filter((item) => item.quantity > 0).map((item) => [item.client, item.product, fmtInt(item.quantity)])
        )] : [])
      ]
    };
  }
  if (role === 'MANAGER') {
    if (section === 'catalog') {
      return { metrics: [], sections: [] };
    }
    if (section === 'operations' || section === 'production') {
      const [lots, stops, pending, targets, dailyLots, dailyShipments, recentCounts, recentClosures] = await settleReadQueries([
        db.productionLot.findMany({
          include: { product: true },
          orderBy: { startedAt: 'desc' },
          take: 100
        }),
        db.machineDowntime.findMany({ orderBy: { startedAt: 'desc' }, take: 50 }),
        db.shipment.count({ where: { status: { in: ['PENDING_FINANCE', 'AUTHORIZED'] } } }),
        db.productionTarget.findMany({
          include: { product: true },
          orderBy: { businessDate: 'desc' },
          take: 100
        }),
        db.productionLot.findMany({ where: { startedAt: { gte: today, lt: tomorrow } }, select: { productId: true, quantity: true, rejected: true } }),
        db.shipment.findMany({ where: { departureAt: { gte: today, lt: tomorrow } }, include: { items: { include: { product: true } } } }),
        db.inventoryCount.findMany({ where: { kind: 'FINISHED_PRODUCT' }, include: { product: true }, orderBy: { countedAt: 'desc' }, take: 50 }),
        db.operationalClosure.findMany({ orderBy: { businessDate: 'desc' }, take: 10 })
      ]);
      const producedByProduct = new Map<string, number>();
      for (const lot of dailyLots) producedByProduct.set(lot.productId, (producedByProduct.get(lot.productId) ?? 0) + lot.quantity - lot.rejected);
      const shippedByProduct = new Map<string, number>();
      const unconfiguredShippedProducts = new Set<string>();
      for (const shipment of dailyShipments) for (const item of shipment.items) {
        const liters = litersPerStockUnit(item.product);
        if (liters !== null) shippedByProduct.set(item.productId, (shippedByProduct.get(item.productId) ?? 0) + item.loadedQty * liters);
        else unconfiguredShippedProducts.add(item.productId);
      }
      const todayShippedVolume = deliveredVolume(dailyShipments.flatMap((shipment) => shipment.items));
      const todayTargets = targets.filter((target) => target.businessDate >= today && target.businessDate < tomorrow);
      return {
        metrics: [
          metric(`${t.lots} enregistrés`, fmtInt(lots.length), `Source : registre ${t.operations.toLowerCase()}`),
          metric(
            'Unités produites',
            fmtInt(lots.reduce((sum, x) => sum + x.quantity, 0)),
            'Somme des lots chargés'
          ),
          metric('Bons en attente de traitement', fmtInt(pending), 'Statuts de sortie en base'),
          metric('Arrêts consignés', fmtInt(stops.length), 'Journal des arrêts et pannes'),
          metric('Quantité conforme aujourd’hui', fmtInt([...producedByProduct.values()].reduce((sum, qty) => sum + qty, 0)), 'Quantités moins rebuts'),
          metric('Volume livré aujourd’hui', volumeLabel(todayShippedVolume), volumeDetail(todayShippedVolume))
        ],
        sections: [
          table(
            'Objectifs planifiés',
            ['Date', t.product, 'Objectif', 'Quantité conforme', 'Expédié', 'Réalisation', t.line, 'Quart'],
            todayTargets.map((x) => [
              dateLabel(x.businessDate),
              x.product.name,
              fmtInt(x.quantity),
              fmtInt(producedByProduct.get(x.productId) ?? 0),
              unconfiguredShippedProducts.has(x.productId) ? 'À configurer' : fmtLiters(shippedByProduct.get(x.productId) ?? 0),
              `${Math.round(((producedByProduct.get(x.productId) ?? 0) / x.quantity) * 100)}%`,
              x.lineName ?? '—',
              x.shiftName ?? '—'
            ])
          ),
          table(
            capitalize(t.lots),
            [t.lot, t.product, t.line, 'Quart', 'Quantité', 'Rebuts', 'Date'],
            lots.map((x) => [
              x.lotCode,
              x.product.name,
              x.lineName,
              x.shiftName,
              fmtInt(x.quantity),
              fmtInt(x.rejected),
              dateLabel(x.startedAt)
            ])
          ),
          table(
            'Arrêts & pannes',
            [t.line, 'Motif', 'Durée (min)', 'Début', 'Note'],
            stops.map((x) => [
              x.lineName,
              x.reason,
              fmtInt(x.durationMin),
              dateLabel(x.startedAt),
              x.note ?? '—'
            ])
          ),
          table(
            `Comptages ${t.depot.toLowerCase()} et justifications à contrôler`,
            ['Date', t.product, 'Théorique', 'Physique', 'Écart', 'Justification'],
            recentCounts.map((x) => [dateLabel(x.businessDate), x.product?.name ?? '—', x.theoreticalQty.toString(), x.physicalQty.toString(), x.variance.toString(), x.note ?? '—'])
          ),
          table(
            'Clôtures journalières',
            ['Date', 'Écart stock', 'Écart caisse', 'Justification Manager'],
            recentClosures.map((x) => [dateLabel(x.businessDate), x.inventoryVariance.toString(), fmtMoney(x.cashVariance.toNumber()), x.justification ?? '—'])
          )
        ]
      };
    }
    if (section === 'approvals') {
      const shipments = await db.shipment.findMany({
        where: { status: { in: ['PENDING_FINANCE', 'AUTHORIZED', 'LOADING'] } },
        include: { customer: true, items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100
      });
      return {
        metrics: [
          metric(
            'Bons à contrôler',
            fmtInt(shipments.length),
            'Bons présents dans les statuts actifs'
          ),
          metric(
            'Autorisés par la Finance',
            fmtInt(shipments.filter((x) => x.financeApproved).length),
            'Champ financeApproved en base'
          )
        ],
        sections: [
          table(
            'Bons de sortie',
            ['Bon', t.customer, 'Statut', 'Autorisation Finance', 'Chargement', 'Lignes'],
            shipments.map((x) => [
              x.slipCode,
              x.customer.name,
              shipmentStatusLabel(x.status),
              x.financeApproved ? 'Oui' : 'Non',
              x.vehicle ?? '—',
              x.items.map(orderLineLabel).join(', ')
            ])
          )
        ]
      };
    }
    if (section === 'teams') {
      const [users, shifts] = await settleReadQueries([
        db.appUser.findMany({
          where: { active: true },
          select: { username: true, fullName: true, role: true },
          orderBy: { fullName: 'asc' }
        }),
        db.teamShift.findMany({
          include: { attendance: true },
          orderBy: { startsAt: 'desc' },
          take: 100
        })
      ]);
      return {
        metrics: [
          metric('Comptes actifs', fmtInt(users.length), 'Comptes applicatifs actifs'),
          metric('Quarts planifiés', fmtInt(shifts.length), 'Équipes enregistrées')
        ],
        sections: [
          table(
            'Utilisateurs',
            ['Nom', 'Identifiant', 'Rôle'],
            users.map((x) => [x.fullName, x.username, x.role])
          ),
          table(
            'Quarts & présences',
            ['Quart', t.line, 'Début', 'Fin', 'Présents', 'Effectif saisi'],
            shifts.map((x) => [
              x.name,
              x.lineName ?? '—',
              dateLabel(x.startsAt),
              dateLabel(x.endsAt),
              fmtInt(x.attendance.filter((a) => a.present).length),
              fmtInt(x.attendance.length)
            ])
          )
        ]
      };
    }
    const products = await db.product.findMany({
      where: { active: true },
      include: { stockMovements: { where: { kind: 'FINISHED_PRODUCT' } } },
      orderBy: { name: 'asc' }
    });
    return {
      metrics: [
        metric('Références actives', fmtInt(products.length), `Catalogue ${t.products.toLowerCase()}`),
        metric(
          'Mouvements de stock',
          fmtInt(products.reduce((sum, x) => sum + x.stockMovements.length, 0)),
          `Mouvements ${t.finishedGoods.toLowerCase()}`
        )
      ],
      sections: [
        table(
          `Stock théorique — ${t.finishedGoods.toLowerCase()}`,
          [t.product, 'Unité', 'Quantité nette', 'Seuil minimal', 'Alerte'],
          products.map((x) => {
            const qty = x.stockMovements.reduce((sum, m) => sum + m.quantity.toNumber(), 0);
            return [
              x.name,
              x.unit,
              qty.toLocaleString('fr-FR'),
              fmtInt(x.minimumStock),
              qty <= x.minimumStock ? 'Seuil atteint' : '—'
            ];
          })
        ),
        table(
          'Mouvements récents',
          [t.product, 'Quantité', 'Référence', 'Emplacement'],
          products
            .flatMap((x) =>
              x.stockMovements.map((m) => [
                x.name,
                m.quantity.toString(),
                m.reference ?? '—',
                m.location ?? '—'
              ])
            )
            .slice(0, 100)
        )
      ]
    };
  }
  if (role === 'PRODUCTION') {
    if (section === 'quality') {
      const checks = await db.qualityCheck.findMany({
        include: { lot: true },
        orderBy: { checkedAt: 'desc' },
        take: 100
      });
      const nonConforming = checks.filter((x) => x.result === 'NON_CONFORMING').length;
      return {
        metrics: [
          metric(`${t.qualityCheck}s`, fmtInt(checks.length), 'Contrôles enregistrés'),
          metric('Non conformes', fmtInt(nonConforming), checks.length ? `${Math.round((nonConforming / checks.length) * 100)} % des contrôles` : 'Aucun contrôle')
        ],
        sections: [
          table(
            'Contrôles de qualité',
            ['Date', 'Objet', t.lot, 'Mesures', 'Résultat', 'Note'],
            checks.map((x) => [
              dateLabel(x.checkedAt),
              x.subject,
              x.lot?.lotCode ?? '—',
              formatQualityParameters(x.parameters),
              qualityResultLabel(x.result),
              x.note ?? '—'
            ])
          )
        ]
      };
    }
    if (section === 'maintenance') {
      const stops = await db.machineDowntime.findMany({
        orderBy: { startedAt: 'desc' },
        take: 100
      });
      return {
        metrics: [metric('Arrêts enregistrés', fmtInt(stops.length), 'Journal des arrêts')],
        sections: [
          table(
            'Arrêts & interventions',
            [t.line, 'Motif', 'Durée (min)', 'Début', 'Fin', 'Note'],
            stops.map((x) => [
              x.lineName,
              x.reason,
              fmtInt(x.durationMin),
              dateLabel(x.startedAt),
              dateLabel(x.endedAt),
              x.note ?? '—'
            ])
          )
        ]
      };
    }
    if (section === 'inputs') {
      const [materials, requests, movements] = await settleReadQueries([
        db.material.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
        db.supplyRequest.findMany({
          include: { material: true },
          orderBy: { requestedAt: 'desc' },
          take: 100
        }),
        db.stockMovement.findMany({
          where: { kind: 'RAW_MATERIAL' },
          include: { material: true },
          orderBy: { createdAt: 'desc' },
          take: 100
        })
      ]);
      return {
        metrics: [
          metric(`${capitalize(t.materials.split(' (')[0])} suivis`, fmtInt(materials.length), 'Références actives'),
          metric('Demandes de réapprovisionnement', fmtInt(requests.length), 'Demandes en base')
        ],
        sections: [
          table(
            capitalize(t.materials),
            [t.material, 'Unité', 'Seuil minimum'],
            materials.map((x) => [x.name, x.unit, x.minimumStock.toString()])
          ),
          table(
            'Mouvements récents',
            ['Date', t.material, 'Quantité', 'Note'],
            movements.map((x) => [
              dateLabel(x.createdAt),
              x.material?.name ?? '—',
              x.quantity.toString(),
              x.note ?? '—'
            ])
          )
        ]
      };
    }
    const lots = await db.productionLot.findMany({
      include: { product: true },
      orderBy: { startedAt: 'desc' },
      take: 200
    });
    const totals = lots.reduce(
      (a, x) => ({ quantity: a.quantity + x.quantity, rejected: a.rejected + x.rejected }),
      { quantity: 0, rejected: 0 }
    );
    return {
      metrics: [
        metric(t.lots, fmtInt(lots.length), 'Lignes du registre'),
        metric('Quantité produite', fmtInt(totals.quantity), `Somme des quantités des ${t.lots.toLowerCase()}`),
        metric('Rebuts déclarés', fmtInt(totals.rejected), 'Somme des rebuts saisis'),
        metric(
          'Taux de rebuts',
          totals.quantity
            ? `${((totals.rejected / totals.quantity) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`
            : '—',
          `Calculé à partir des ${t.lots.toLowerCase()} en base`
        )
      ],
      sections: [
        table(
          `Registre — ${t.operations.toLowerCase()}`,
          [t.lot, t.product, t.line, 'Quart', 'Quantité', 'Rebuts', 'Date'],
          lots.map((x) => [
            x.lotCode,
            x.product.name,
            x.lineName,
            x.shiftName,
            fmtInt(x.quantity),
            fmtInt(x.rejected),
            dateLabel(x.startedAt)
          ])
        )
      ]
    };
  }
  if (role === 'FINANCE') {
    if (section === 'expenses') {
      const rows = await db.expense.findMany({ orderBy: { spentAt: 'desc' }, take: 200 });
      return {
        metrics: [
          metric('Dépenses enregistrées', fmtInt(rows.length), 'Lignes en base'),
          metric(
            'Total des dépenses',
            fmtMoney(rows.reduce((sum, x) => sum + x.amount.toNumber(), 0)),
            `Somme des montants (${currencySymbol})`
          )
        ],
        sections: [
          table(
            'Dépenses',
            ['Date', 'Catégorie', 'Description', 'Fournisseur', 'Montant'],
            rows.map((x) => [
              dateLabel(x.spentAt),
              x.category,
              x.description,
              x.supplier ?? '—',
              fmtMoney(x.amount.toNumber())
            ])
          )
        ]
      };
    }
    if (section === 'receivables') {
      const invoices = await db.invoice.findMany({
        include: { customer: true },
        orderBy: { issuedAt: 'desc' },
        take: 200
      });
      return {
        metrics: [
          metric('Factures', fmtInt(invoices.length), 'Factures en base'),
          metric(
            'Solde à recevoir',
            fmtMoney(
              invoices.reduce(
                (sum, x) => sum + Math.max(0, x.subtotal.toNumber() - x.paidAmount.toNumber()),
                0
              )
            ),
            'Calculé facture par facture'
          )
        ],
        sections: [
          table(
            `Comptes ${t.customers.toLowerCase()}`,
            ['Facture', t.customer, 'Émise le', 'Échéance', 'Montant', 'Payé', 'Solde'],
            invoices.map((x) => [
              x.invoiceNo,
              x.customer.name,
              dateLabel(x.issuedAt),
              dateLabel(x.dueAt),
              fmtMoney(x.subtotal.toNumber()),
              fmtMoney(x.paidAmount.toNumber()),
              fmtMoney(Math.max(0, x.subtotal.toNumber() - x.paidAmount.toNumber()))
            ])
          )
        ]
      };
    }
    if (section === 'reports') {
      const [payments, invoices, expenses, containerFlows, deliveredItems] = await settleReadQueries([
        db.payment.findMany({ orderBy: { receivedAt: 'desc' }, take: 500 }),
        db.invoice.findMany({ orderBy: { issuedAt: 'desc' }, take: 500 }),
        db.expense.findMany({ orderBy: { spentAt: 'desc' }, take: 500 }),
        db.consignmentFlow.groupBy({ by: ['customerId', 'containerProductId'], where: { containerProductId: { not: null }, condition: 'REUSABLE' }, orderBy: [{ customerId: 'asc' }, { containerProductId: 'asc' }], _sum: { quantity: true } }),
        db.shipmentItem.findMany({ where: { shipment: { status: 'DELIVERED' } }, include: { product: true } })
      ]);
      const [containerCustomers, containerProducts] = await settleReadQueries([
        db.customer.findMany({ where: { id: { in: containerFlows.map((flow) => flow.customerId) } }, select: { id: true, name: true } }),
        db.product.findMany({ where: { id: { in: containerFlows.flatMap((flow) => flow.containerProductId ? [flow.containerProductId] : []) } }, select: { id: true, name: true } })
      ]);
      return {
        metrics: [
          metric(
            'Chiffre d’affaires facturé',
            fmtMoney(invoices.reduce((sum, x) => sum + x.subtotal.toNumber(), 0)),
            'Factures présentes en base'
          ),
          metric(
            'Encaissements',
            fmtMoney(payments.reduce((sum, x) => sum + x.amount.toNumber(), 0)),
            'Paiements présents en base'
          ),
          metric(
            'Dépenses',
            fmtMoney(expenses.reduce((sum, x) => sum + x.amount.toNumber(), 0)),
            'Dépenses présentes en base'
          ),
          metric('Volume livré', volumeLabel(deliveredVolume(deliveredItems)), volumeDetail(deliveredVolume(deliveredItems)))
        ],
        sections: [
          table(
            'Factures récentes',
            ['Référence', 'Date', 'Montant', 'Payé'],
            invoices
              .slice(0, 100)
              .map((x) => [
                x.invoiceNo,
                dateLabel(x.issuedAt),
                fmtMoney(x.subtotal.toNumber()),
                fmtMoney(x.paidAmount.toNumber())
              ])
          ),
          ...(has('consignment') ? [table(
            `${capitalize(t.containers)} en circulation`,
            [t.customer, 'Référence', 'Quantité chez le client'],
            containerFlows.map((flow) => [containerCustomers.find((customer) => customer.id === flow.customerId)?.name ?? t.customer, containerProducts.find((product) => product.id === flow.containerProductId)?.name ?? t.container, fmtInt(Math.max(0, -(flow._sum?.quantity ?? 0)))])
          )] : [])
        ]
      };
    }
    if (section === 'sales') {
      const shipments = await db.shipment.findMany({
        include: { customer: true, invoice: true, items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200
      });
      return {
        metrics: [
          metric('Bons de sortie', fmtInt(shipments.length), 'Bons en base'),
          metric(
            'En attente de paiement',
            fmtInt(shipments.filter((x) => x.status === 'PENDING_FINANCE').length),
            'D’après le statut de validation finance'
          )
        ],
        sections: [
          table(
            'Ventes & bons',
            ['Bon', t.customer, 'Statut', 'Décision Finance', 'Facture', 'Articles'],
            shipments.map((x) => [
              x.slipCode,
              x.customer.name,
              x.authorizationScheduledFor ? `Autorisation planifiée le ${dateLabel(x.authorizationScheduledFor)}` : shipmentStatusLabel(x.status),
              x.financeApproved ? 'Autorisé' : x.authorizationScheduledFor ? 'Planifiée' : 'En attente',
              x.invoice?.invoiceNo ?? '—',
            x.items.map(orderLineLabel).join(', ')
            ])
          )
        ]
      };
    }
    const [payments, closures] = await settleReadQueries([
      db.payment.findMany({
        include: { customer: true },
        orderBy: { receivedAt: 'desc' },
        take: 200
      }),
      db.cashClosure.findMany({ orderBy: { businessDate: 'desc' }, take: 100 })
    ]);
    return {
      metrics: [
        metric('Encaissements enregistrés', fmtInt(payments.length), 'Lignes de paiement'),
        metric(
          'Total encaissé',
          fmtMoney(payments.reduce((sum, x) => sum + x.amount.toNumber(), 0)),
          'Montants de paiement en base'
        ),
        metric('Clôtures de caisse', fmtInt(closures.length), 'Clôtures enregistrées')
      ],
      sections: [
        table(
          'Encaissements',
          ['Date', t.customer, 'Mode', 'Montant', 'Référence'],
          payments.map((x) => [
            dateLabel(x.receivedAt),
            x.customer.name,
            paymentModeLabel(x.mode),
            fmtMoney(x.amount.toNumber()),
            x.reference ?? '—'
          ])
        ),
        table(
          'Clôtures',
          ['Date métier', 'Mode', 'Attendu', 'Compté', 'Écart'],
          closures.map((x) => [
            dateLabel(x.businessDate),
            paymentModeLabel(x.paymentMode),
            fmtMoney(x.expectedAmount.toNumber()),
            fmtMoney(x.countedAmount.toNumber()),
            fmtMoney(x.variance.toNumber())
          ])
        )
      ]
    };
  }
  if (role === 'MARKETING') {
    if (section === 'clients') {
      const customers = await db.customer.findMany({ orderBy: { name: 'asc' }, take: 500 });
      return {
        metrics: [
          metric(
            `${capitalize(t.customers)} actifs`,
            fmtInt(customers.filter((x) => x.active).length),
            'Fiches enregistrées'
          ),
          metric(
            'Zones renseignées',
            fmtInt(new Set(customers.map((x) => x.zone).filter(Boolean)).size),
            'Valeurs de zone distinctes'
          )
        ],
        sections: [
          table(
            `Portefeuille ${t.customers.toLowerCase()}`,
            [t.customer, 'Catégorie', 'Téléphone', 'Zone', 'Limite de crédit', 'Actif'],
            customers.map((x) => [
              x.name,
              x.category,
              x.phone ?? '—',
              x.zone ?? '—',
              fmtMoney(x.creditLimit.toNumber()),
              x.active ? 'Oui' : 'Non'
            ])
          )
        ]
      };
    }
    if (section === 'pricing') {
      const [tariffs, campaigns] = await settleReadQueries([
        db.tariff.findMany({
          include: { product: true, customer: true },
          orderBy: { validFrom: 'desc' },
          take: 500
        }),
        db.campaign.findMany({ orderBy: { startsAt: 'desc' }, take: 200 })
      ]);
      return {
        metrics: [
          metric('Tarifs enregistrés', fmtInt(tariffs.length), 'Grilles tarifaires en base'),
          metric(
            'Campagnes enregistrées',
            fmtInt(campaigns.length),
            'Campagnes commerciales saisies'
          )
        ],
        sections: [
          table(
            'Tarification',
            [t.product, 'Opération', t.customer, 'Catégorie', 'Prix unitaire', 'Valide depuis', 'Fin'],
            tariffs.map((x) => [
              x.product.name,
              x.product.returnableContainer
                ? x.containerMode === 'REFILL'
                  ? 'Remplissage de l’emballage du client'
                  : 'Achat avec emballage'
                : 'Vente',
              x.customer?.name ?? `Tous les ${t.customers.toLowerCase()}`,
              x.customerType,
              fmtMoney(x.unitPrice.toNumber()),
              dateLabel(x.validFrom),
              dateLabel(x.validUntil)
            ])
          ),
          table(
            'Promotions & campagnes',
            ['Campagne', 'Zone', 'Début', 'Fin', 'Budget', 'Volume cible'],
            campaigns.map((x) => [
              x.name,
              x.zone ?? '—',
              dateLabel(x.startsAt),
              dateLabel(x.endsAt),
              fmtMoney(x.budget.toNumber()),
              x.targetQty === null ? '—' : fmtInt(x.targetQty)
            ])
          )
        ]
      };
    }
    if (section === 'zones') {
      const customers = await db.customer.findMany({
        include: { shipments: { where: { status: 'DELIVERED' }, include: { items: { include: { product: true } } } } },
        orderBy: { zone: 'asc' }
      });
      const zones = new Map<string, { customers: number; liters: number; unconfiguredUnits: number }>();
      for (const c of customers) {
        const key = c.zone ?? 'Zone non renseignée';
        const prev = zones.get(key) ?? { customers: 0, liters: 0, unconfiguredUnits: 0 };
        const volume = deliveredVolume(c.shipments.flatMap((shipment) => shipment.items));
        zones.set(key, {
          customers: prev.customers + 1,
          liters: prev.liters + volume.liters,
          unconfiguredUnits: prev.unconfiguredUnits + volume.unconfiguredUnits
        });
      }
      return {
        metrics: [metric('Zones distinctes', fmtInt(zones.size), `Déduites des fiches ${t.customers.toLowerCase()}`)],
        sections: [
          table(
            'Couverture commerciale',
            ['Zone', capitalize(t.customers), 'Volume livré (L)'],
            [...zones].map(([zone, x]) => [zone, fmtInt(x.customers), volumeLabel(x)])
          )
        ]
      };
    }
    if (section === 'analytics') {
      const [invoices, shippedItems, customers] = await settleReadQueries([
        db.invoice.findMany({ orderBy: { issuedAt: 'desc' }, take: 500 }),
        db.shipmentItem.findMany({
          where: { shipment: { status: 'DELIVERED' } },
          include: { product: true }
        }),
        db.customer.findMany({
          include: { shipments: { where: { status: 'DELIVERED' }, include: { items: { include: { product: true } } } } }
        })
      ]);
      const byProduct = new Map<string, number>();
      const unconfiguredProductNames = new Set<string>();
      for (const item of shippedItems) {
        const liters = litersPerStockUnit(item.product);
        if (liters === null) unconfiguredProductNames.add(item.product.name);
        else byProduct.set(item.product.name, (byProduct.get(item.product.name) ?? 0) + item.loadedQty * liters);
      }
      const topCustomers = customers
        .map((x) => ({
          name: x.name,
          ...deliveredVolume(x.shipments.flatMap((shipment) => shipment.items))
        }))
        .sort((a, b) => b.liters - a.liters)
        .slice(0, 20);
      const totalDeliveredVolume = deliveredVolume(shippedItems);
      return {
        metrics: [
          metric(
            'Chiffre d’affaires facturé',
            fmtMoney(invoices.reduce((sum, x) => sum + x.subtotal.toNumber(), 0)),
            'Somme des factures en base'
          ),
          metric(
            `${capitalize(t.customers)} facturés`,
            fmtInt(new Set(invoices.map((x) => x.customerId)).size),
            'Clients distincts'
          ),
          metric(
            'Volume livré',
            volumeLabel(totalDeliveredVolume),
            volumeDetail(totalDeliveredVolume)
          )
        ],
        sections: [
          table(
            `Volumes livrés par ${t.product.toLowerCase()}`,
            [t.product, 'Volume livré (L)'],
            [...new Set([...byProduct.keys(), ...unconfiguredProductNames])].map((name) => [name, unconfiguredProductNames.has(name) ? 'À configurer' : fmtLiters(byProduct.get(name) ?? 0)])
          ),
          table(
            `${capitalize(t.customers)} par volume livré`,
            [t.customer, 'Volume livré (L)'],
            topCustomers.map((x) => [x.name, volumeLabel(x)])
          )
        ]
      };
    }
    const preorders = await db.preorder.findMany({
      include: { customer: true, items: { include: { product: true } } },
      orderBy: { requestedAt: 'desc' },
      take: 300
    });
    return {
      metrics: [
        metric('Précommandes', fmtInt(preorders.length), 'Enregistrements dans la base'),
        metric(
          'Unités demandées',
          fmtInt(preorders.flatMap((x) => x.items).reduce((sum, x) => sum + x.quantity, 0)),
          'Somme des articles saisis'
        ),
        metric(
          'Commandes ouvertes',
          fmtInt(
            preorders.filter((x) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(x.status))
              .length
          ),
          'D’après leur statut enregistré'
        )
      ],
      sections: [
        table(
          'Commandes & précommandes',
          ['Référence', t.customer, 'Destinataire', 'Contact destinataire', 'Lieu de livraison', 'Statut', 'Expédition', 'Articles', 'Demandée le'],
          preorders.map((x) => [
            x.orderCode,
            x.customer.name,
            x.recipientName ?? '—',
            x.recipientPhone ?? '—',
            x.recipientAddress ?? '—',
            shipmentStatusLabel(x.status),
            x.shippingMode === 'PICKUP'
              ? 'Enlèvement client'
              : x.shippingMode === 'DELIVERY'
                ? 'Livraison'
                : '—',
            x.items.map(orderLineLabel).join(', '),
            dateLabel(x.requestedAt)
          ])
        )
      ]
    };
  }
  if (role === 'LOGISTICS') {
    if (section === 'finished-goods') {
      const products = await db.product.findMany({
        where: { active: true },
        include: { stockMovements: { where: { kind: 'FINISHED_PRODUCT' } } },
        orderBy: { name: 'asc' }
      });
      const stock = products.map((x) => ({
        name: x.name,
        unit: x.unit,
        minimum: x.minimumStock,
        quantity: x.stockMovements.reduce((sum, m) => sum + m.quantity.toNumber(), 0)
      }));
      return {
        metrics: [
          metric('Références actives', fmtInt(products.length), `Catalogue ${t.products.toLowerCase()}`),
          metric(
            'Stock net suivi',
            fmtInt(stock.reduce((sum, x) => sum + x.quantity, 0)),
            'Calculé par mouvements enregistrés'
          )
        ],
        sections: [
          table(
            capitalize(t.finishedGoods),
            [t.product, 'Unité', 'Stock net', 'Seuil minimal', 'État'],
            stock.map((x) => [
              x.name,
              x.unit,
              x.quantity.toLocaleString('fr-FR'),
              fmtInt(x.minimum),
              x.quantity <= x.minimum ? 'Seuil atteint' : 'Disponible'
            ])
          )
        ]
      };
    }
    if (section === 'inputs') {
      const materials = await db.material.findMany({
        where: { active: true },
        include: { stockMovements: true },
        orderBy: { name: 'asc' }
      });
      return {
        metrics: [metric('Références actives', fmtInt(materials.length), capitalize(t.materials))],
        sections: [
          table(
            `Stock calculé — ${t.materials.toLowerCase()}`,
            [t.material, 'Unité', 'Mouvements nets', 'Seuil minimum'],
            materials.map((x) => [
              x.name,
              x.unit,
              x.stockMovements.reduce((sum, m) => sum + m.quantity.toNumber(), 0).toString(),
              x.minimumStock.toString()
            ])
          )
        ]
      };
    }
    if (section === 'returns') {
      const flows = await db.consignmentFlow.findMany({
        include: { customer: true },
        orderBy: { recordedAt: 'desc' },
        take: 200
      });
      return {
        metrics: [
          metric('Retours/consignes', fmtInt(flows.length), 'Flux enregistrés'),
          metric(
            'Contenants comptés',
            fmtInt(flows.reduce((sum, x) => sum + x.quantity, 0)),
            'Quantités en base'
          )
        ],
        sections: [
          table(
            'Retours consignés',
            ['Date', t.customer, 'Quantité', 'État', 'Référence'],
            flows.map((x) => [
              dateLabel(x.recordedAt),
              x.customer.name,
              fmtInt(x.quantity),
              returnConditionLabel(x.condition),
              x.reference ?? '—'
            ])
          )
        ]
      };
    }
    if (section === 'inventory') {
      const counts = await db.inventoryCount.findMany({
        include: { product: true, material: true },
        orderBy: { countedAt: 'desc' },
        take: 200
      });
      return {
        metrics: [
          metric('Comptages', fmtInt(counts.length), 'Inventaires enregistrés'),
          metric(
            'Écarts nets',
            counts.reduce((sum, x) => sum + x.variance.toNumber(), 0).toLocaleString('fr-FR'),
            'Somme des écarts saisis'
          )
        ],
        sections: [
          table(
            'Inventaires physiques',
            ['Date', 'Type', 'Référence', 'Théorique', 'Physique', 'Écart'],
            counts.map((x) => [
              dateLabel(x.businessDate),
              stockKindLabel(x.kind, t),
              x.product?.name ?? x.material?.name ?? '—',
              x.theoreticalQty.toString(),
              x.physicalQty.toString(),
              x.variance.toString()
            ])
          )
        ]
      };
    }
    const [shipments, vehicles, transfers] = await settleReadQueries([
      db.shipment.findMany({
        include: { customer: true, items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
        take: 300
      }),
      db.fleetVehicle.findMany({
        where: { active: true },
        orderBy: { createdAt: 'desc' },
        take: 200
      }),
      db.depotTransfer.findMany({
        include: { product: true },
        orderBy: { plannedAt: 'desc' },
        take: 200
      })
    ]);
    return {
      metrics: [
        metric('Bons de sortie', fmtInt(shipments.length), 'Sorties en base'),
        metric(
          'En attente de chargement',
          fmtInt(shipments.filter((x) => ['AUTHORIZED', 'LOADING'].includes(x.status)).length),
          'Statuts de chargement actifs'
        ),
        metric(
          'Départs enregistrés',
          fmtInt(shipments.filter((x) => x.departureAt).length),
          'Véhicules avec heure de départ'
        )
      ],
      sections: [
        table(
          'Expéditions',
          ['Bon', t.customer, 'Statut', 'Véhicule', 'Chauffeur', 'Départ', 'Articles', 'Volume livré (L)'],
          shipments.map((x) => [
            x.slipCode,
            x.customer.name,
            shipmentStatusLabel(x.status),
            x.vehicle ?? '—',
            x.driver ?? '—',
            dateLabel(x.departureAt),
            x.items
              .map((i) => `${i.product.name}: ${fmtInt(i.loadedQty)}/${fmtInt(i.orderedQty)}`)
              .join(', '),
            x.status === 'DELIVERED' ? volumeLabel(deliveredVolume(x.items)) : '—'
          ])
        ),
        table(
          'Véhicules & chauffeurs',
          ['Plaque', 'Chauffeur', 'Téléphone'],
          vehicles.map((x) => [x.plate, x.driverName, x.phone ?? '—'])
        ),
        table(
          'Transferts entre sites',
          ['Référence', t.product, 'Quantité', 'Départ', 'Destination', 'Date', 'Statut'],
          transfers.map((x) => [
            x.transferCode,
            x.product.name,
            fmtInt(x.quantity),
            x.fromLocation,
            x.toLocation,
            dateLabel(x.plannedAt),
            x.status
          ])
        )
      ]
    };
  }
  if (role === 'DEPOT') {
    if (section === 'receipts') {
      const receipts = await db.depotReceipt.findMany({
        include: { lot: { include: { product: true } } },
        orderBy: { receivedAt: 'desc' },
        take: 300
      });
      return {
        metrics: [
          metric('Réceptions enregistrées', fmtInt(receipts.length), `Bons de réception — ${t.depot.toLowerCase()}`),
          metric(
            'Unités acceptées',
            fmtInt(receipts.reduce((sum, x) => sum + x.acceptedQty, 0)),
            'Quantité acceptée en base'
          ),
          metric(
            'Rejets réceptionnés',
            fmtInt(receipts.reduce((sum, x) => sum + x.rejectedQty, 0)),
            'Avaries déclarées'
          )
        ],
        sections: [
          table(
            `Réceptions — ${t.lots.toLowerCase()}`,
            ['Date', t.lot, t.product, 'Accepté', 'Rejeté', 'Emplacement'],
            receipts.map((x) => [
              dateLabel(x.receivedAt),
              x.lot.lotCode,
              x.lot.product.name,
              fmtInt(x.acceptedQty),
              fmtInt(x.rejectedQty),
              x.location
            ])
          )
        ]
      };
    }
    if (section === 'returns') {
      const flows = await db.consignmentFlow.findMany({
        include: { customer: true },
        orderBy: { recordedAt: 'desc' },
        take: 300
      });
      return {
        metrics: [
          metric('Retours enregistrés', fmtInt(flows.length), 'Registre de consignes'),
          metric(
            `${capitalize(t.containers)} comptés`,
            fmtInt(flows.reduce((sum, x) => sum + x.quantity, 0)),
            'Toutes conditions confondues'
          )
        ],
        sections: [
          table(
            `${capitalize(t.containers)} retournés`,
            ['Date', t.customer, 'Quantité', 'État', 'Note'],
            flows.map((x) => [
              dateLabel(x.recordedAt),
              x.customer.name,
              fmtInt(x.quantity),
              returnConditionLabel(x.condition),
              x.note ?? '—'
            ])
          )
        ]
      };
    }
    if (section === 'closing') {
      const counts = await db.inventoryCount.findMany({
        orderBy: { countedAt: 'desc' },
        take: 300
      });
      return {
        metrics: [
          metric('Comptages enregistrés', fmtInt(counts.length), 'Inventaires dépôt'),
          metric(
            'Écarts déclarés',
            counts.reduce((sum, x) => sum + x.variance.toNumber(), 0).toLocaleString('fr-FR'),
            'Somme des écarts signés'
          )
        ],
        sections: [
          table(
            'Clôture physique',
            ['Date métier', 'Type', 'Théorique', 'Compté', 'Écart'],
            counts.map((x) => [
              dateLabel(x.businessDate),
              stockKindLabel(x.kind, t),
              x.theoreticalQty.toString(),
              x.physicalQty.toString(),
              x.variance.toString()
            ])
          )
        ]
      };
    }
    const shipments = await db.shipment.findMany({
      include: { customer: true, items: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300
    });
    const receipts = await db.depotReceipt.findMany({
      include: { lot: { include: { product: true } } },
      orderBy: { receivedAt: 'desc' },
      take: 300
    });
    const [products, materials] = await settleReadQueries([
      db.product.findMany({
        where: { active: true },
        include: { stockMovements: { where: { kind: 'FINISHED_PRODUCT' } } },
        orderBy: { name: 'asc' }
      }),
      db.material.findMany({
        where: { active: true },
        include: { stockMovements: { where: { kind: 'RAW_MATERIAL' } } },
        orderBy: { name: 'asc' }
      })
    ]);
    const productStock = products.map((item) => ({
      name: item.name,
      format: item.format,
      unit: item.unit,
      minimum: item.minimumStock,
      quantity: item.stockMovements.reduce((sum, movement) => sum + movement.quantity.toNumber(), 0)
    }));
    const materialStock = materials.map((item) => ({
      name: item.name,
      category: item.category,
      unit: item.unit,
      minimum: item.minimumStock,
      quantity: item.stockMovements.reduce((sum, movement) => sum + movement.quantity.toNumber(), 0)
    }));
    const totalProductQty = productStock.reduce((sum, item) => sum + item.quantity, 0);
    const totalMaterialQty = materialStock.reduce((sum, item) => sum + item.quantity, 0);
    return {
      metrics: [
        ...(has('production') ? [metric(`${t.lots} reçus`, fmtInt(receipts.length), 'Réceptions physiques validées')] : []),
        metric(
          'Bons de chargement',
          fmtInt(shipments.filter((x) => x.status === 'LOADING').length),
          'Sorties actuellement en chargement'
        ),
        metric(
          'Références catalogue',
          fmtInt(products.length + materials.length),
          `${capitalize(t.products)} et ${t.materials.toLowerCase()} actifs`
        ),
        metric(
          `Quantité — ${t.finishedGoods.toLowerCase()}`,
          fmtInt(totalProductQty),
          'Somme des stocks nets par mouvements'
        ),
        metric(
          `Quantité — ${t.materials.toLowerCase()}`,
          fmtInt(totalMaterialQty),
          'Somme des stocks nets par mouvements'
        )
      ],
      sections: [
        table(
          capitalize(t.finishedGoods),
          [t.product, 'Format', 'Unité', 'Quantité réelle', 'Seuil', 'État'],
          productStock.map((item) => [
            item.name,
            item.format,
            item.unit,
            item.quantity.toLocaleString('fr-FR'),
            fmtInt(item.minimum),
            item.quantity <= item.minimum ? 'Seuil atteint' : 'Disponible'
          ])
        ),
        table(
          capitalize(t.materials),
          ['Référence', 'Catégorie', 'Unité', 'Quantité réelle', 'Seuil', 'État'],
          materialStock.map((item) => [
            item.name,
            item.category,
            item.unit,
            item.quantity.toLocaleString('fr-FR'),
            item.minimum.toNumber().toLocaleString('fr-FR'),
            item.quantity <= item.minimum.toNumber() ? 'Seuil atteint' : 'Disponible'
          ])
        ),
        table(
          'Chargements au quai',
          ['Bon', t.customer, 'Statut', 'Véhicule', 'Articles'],
          shipments
            .filter((x) => ['AUTHORIZED', 'LOADING'].includes(x.status))
            .map((x) => [
              x.slipCode,
              x.customer.name,
              shipmentStatusLabel(x.status),
              x.vehicle ?? '—',
              x.items
                .map((i) => `${i.product.name}: ${fmtInt(i.loadedQty)}/${fmtInt(i.orderedQty)}`)
                .join(', ')
            ])
        )
      ]
    };
  }
  if (role === 'DG' && section !== 'overview') {
    if (section === 'production') return loadData(ctx, 'PRODUCTION', 'performance');
    if (section === 'logistics') return loadData(ctx, 'LOGISTICS', 'finished-goods');
    if (section === 'finance') return loadData(ctx, 'FINANCE', 'reports');
    if (section === 'commercial') return loadData(ctx, 'MARKETING', 'analytics');
  }
  return { metrics: [], sections: [] };
}

export async function DatabaseRoleDashboard({
  requiredRole,
  section
}: {
  requiredRole: AppRole;
  section: SectionKey;
}) {
  const { db, organization } = await requireAppRole(requiredRole);
  const t = organization.vocabulary;
  const ctx: LoadContext = {
    db,
    t,
    modules: organization.modules,
    fmtMoney: (n: number) => formatMoney(n, organization.currency),
    currencySymbol: CURRENCIES[organization.currency].symbol
  };
  const fmtMoney = ctx.fmtMoney;
  const needsEntryForms = [
    'operations',
    'approvals',
    'sales',
    'stock',
    'teams',
    'cash',
    'receivables',
    'expenses',
    'lots',
    'inputs',
    'quality',
    'maintenance',
    'finished-goods',
    'dispatch',
    'orders',
    'clients',
    'pricing',
    'receipts',
    'loading',
    'returns',
    'closing'
  ].includes(section);
  const canViewSupplyRequests =
    (requiredRole === 'DG' && section === 'overview') ||
    (requiredRole === 'MANAGER' && section === 'operations') ||
    (requiredRole === 'PRODUCTION' && section === 'inputs') ||
    (requiredRole === 'FINANCE' && section === 'expenses') ||
    (requiredRole === 'LOGISTICS' && section === 'inputs') ||
    (requiredRole === 'MARKETING' && section === 'orders') ||
    (requiredRole === 'DEPOT' && section === 'stock');
  const [rawData, volumeProducts, products, materials, customers, lots, shipments, invoices, preorders] =
    await withDatabaseReadRetry(() =>
      settleReadQueries([
        loadData(ctx, requiredRole, section),
        db.product.count({ where: { litersPerUnit: { not: null } } }),
        needsEntryForms
          ? db.product.findMany({
              where: { active: true },
              select: { id: true, name: true, format: true, returnableContainer: true },
              orderBy: { name: 'asc' }
            })
          : Promise.resolve([]),
        needsEntryForms
          ? db.material.findMany({
              where: { active: true },
              select: { id: true, name: true },
              orderBy: { name: 'asc' }
            })
          : Promise.resolve([]),
        needsEntryForms
          ? db.customer.findMany({
              where: { active: true },
              select: { id: true, name: true },
              orderBy: { name: 'asc' }
            })
          : Promise.resolve([]),
        section === 'receipts'
          ? db.productionLot.findMany({
              where: { status: 'COMPLETED', receipt: null },
              include: { product: true },
              orderBy: { startedAt: 'asc' },
              take: 500
            })
          : Promise.resolve([]),
        ['cash', 'sales', 'loading', 'approvals'].includes(section)
          ? db.shipment.findMany({
              where: {
                status: section === 'sales'
                  ? 'PENDING_FINANCE'
                  : section === 'loading'
                    ? { in: ['AUTHORIZED', 'LOADING'] }
                    : { in: ['PENDING_FINANCE', 'AUTHORIZED', 'LOADING'] },
                ...(section === 'sales' ? { financeApprovedAt: null, departureAt: null } : {}),
                ...(section === 'loading' ? {
                  departureAt: null,
                  OR: [{ financeApproved: true }, { managerApprovedById: { not: null } }]
                } : {})
              },
              include: { customer: true, invoice: { include: { payments: true } }, payments: true, items: { include: { product: true } } },
              orderBy: { createdAt: 'desc' },
              take: 500
            })
          : Promise.resolve([]),
        section === 'cash'
          ? db.invoice.findMany({
              include: { customer: true, payments: true, shipment: { include: { payments: true } } },
              orderBy: { issuedAt: 'asc' },
              take: 500
            })
          : Promise.resolve([]),
        section === 'sales'
          ? db.preorder.findMany({ where: { status: 'PENDING_FINANCE', shipmentId: null }, include: { customer: true, items: { include: { product: true } } }, orderBy: { requestedAt: 'asc' }, take: 500 })
          : Promise.resolve([])
      ])
    );
  const data = volumeProducts > 0 ? rawData : withoutVolume(rawData);
  // Les tableaux de pilotage affichent en tête les alertes les plus importantes.
  let priorityInsights: Insight[] = [];
  if (['overview', 'operations'].includes(section)) {
    const report = await buildIntelligenceReport(db, organization).catch(() => null);
    priorityInsights = report ? insightsForRole(report, requiredRole as Role).filter((item) => item.severity !== 'info').slice(0, 4) : [];
  }
  const entryOptions = {
    products: products.map((item) => ({
      value: item.id,
      label: `${item.name} — ${item.format}`,
      refillable: organization.modules.includes('consignment') && item.returnableContainer
    })),
    materials: materials.map((item) => ({ value: item.id, label: item.name })),
    customers: customers.map((item) => ({ value: item.id, label: item.name })),
    lots: lots.map((item) => ({
      value: item.id,
      label: `${item.lotCode} — ${item.product.name} · ${item.product.format} · ${fmtInt(item.quantity)} ${item.product.unit}`
    })),
    shipments: shipments.map((item) => {
      const payments = new Map([...item.payments, ...(item.invoice?.payments ?? [])].map((payment) => [payment.id, payment]));
      const paidAmount = Math.max(item.invoice?.paidAmount.toNumber() ?? 0, [...payments.values()].reduce((sum, payment) => sum + payment.amount.toNumber(), 0));
      const dueAmount = Math.max(0, (item.invoice?.subtotal.toNumber() ?? 0) - paidAmount);
      return {
        value: item.id,
        label: `${item.slipCode} — ${item.customer.name} — ${item.items.map(orderLineLabel).join(', ')} (${item.financeApproved ? 'autorisé par la Finance' : item.managerApprovedById ? 'dérogation Manager autorisée' : 'à autoriser'} · ${item.creditSale ? 'crédit' : 'comptant'})`,
        customerId: item.customerId,
        creditSale: item.creditSale,
        paidAmount: paidAmount.toFixed(2),
        dueAmount: dueAmount.toFixed(2),
        items: item.items.map((line) => ({
          productId: line.productId,
          productName: line.product.name,
          orderedQty: line.orderedQty
        }))
      };
    }),
    invoices: invoices.flatMap((item) => {
      const payments = new Map([...item.payments, ...(item.shipment?.payments ?? [])].map((payment) => [payment.id, payment]));
      const amountRecorded = [...payments.values()].reduce((total, payment) => total + payment.amount.toNumber(), 0);
      const effectivePaid = Math.max(item.paidAmount.toNumber(), amountRecorded);
      const due = Math.max(0, item.subtotal.toNumber() - effectivePaid);
      return due > 0
        ? [{
            value: item.id,
            dueAmount: due.toFixed(2),
            paidAmount: effectivePaid.toFixed(2),
            previousPaymentAmounts: [...payments.values()].map((payment) => payment.amount.toNumber()),
            label: `${item.invoiceNo} — ${item.customer.name} (${fmtMoney(due)} dus)`,
            customerId: item.customerId
          }]
        : [];
    }),
    paymentModes: [
      { value: 'CASH', label: 'Espèces' },
      { value: 'BANK_TRANSFER', label: 'Virement bancaire' },
      { value: 'MPESA', label: 'M-Pesa' },
      { value: 'ORANGE_MONEY', label: 'Orange Money' },
      { value: 'AIRTEL_MONEY', label: 'Airtel Money' }
    ],
    returnConditions: [
      { value: 'REUSABLE', label: 'Réutilisable' },
      { value: 'DAMAGED', label: 'Endommagée / cassée' },
      { value: 'NON_CONFORMING', label: 'Non conforme' }
    ],
    stockKinds: [
      { value: 'FINISHED_PRODUCT', label: t.product },
      { value: 'RAW_MATERIAL', label: t.material }
    ],
    preorders: preorders.map((item) => ({ value: item.id, label: `${item.orderCode} — ${item.customer.name} — ${item.items.map(orderLineLabel).join(', ')} (${item.creditSale ? 'crédit' : 'comptant'})` }))
  };
  let supplyRequestRows: SupplyRequestRow[] = [];
  if (canViewSupplyRequests) {
    const requests = await withDatabaseReadRetry(() => db.supplyRequest.findMany({
      include: { material: true },
      orderBy: { requestedAt: 'desc' },
      take: 200
    }));
    const materialIds = [...new Set(requests.map((request) => request.materialId))];
    const requesterIds = [...new Set(requests.map((request) => request.requestedById))];
    const [stockRows, requesters] = await withDatabaseReadRetry(() => settleReadQueries([
      db.stockMovement.groupBy({
        by: ['materialId'],
        where: { kind: 'RAW_MATERIAL', materialId: { in: materialIds } },
        orderBy: { materialId: 'asc' },
        _sum: { quantity: true }
      }),
      db.appUser.findMany({ where: { id: { in: requesterIds } }, select: { id: true, fullName: true, username: true } })
    ]));
    supplyRequestRows = requests.map((request) => ({
      id: request.id,
      material: request.material.name,
      unit: request.material.unit,
      quantity: request.quantity.toString(),
      availableQuantity: (stockRows.find((row) => row.materialId === request.materialId)?._sum?.quantity ?? 0).toString(),
      requestedBy: (() => {
        const requester = requesters.find((user) => user.id === request.requestedById);
        return requester?.fullName ?? requester?.username ?? 'Utilisateur';
      })(),
      requestedAt: dateLabel(request.requestedAt),
      status: request.status,
      note: request.note ?? '',
      resolutionNote: request.status === 'REJECTED'
        ? `Demande refusée par le responsable ${t.depot.toLowerCase()}.`
        : request.status === 'DELIVERED'
          ? `Quantité remise à l’équipe ${t.operationsTeam.toLowerCase()}.`
          : ''
    }));
  }
  return (
    <PageContainer
      pageTitle={sectionTitle(section, t)}
      pageDescription={`Indicateurs et enregistrements de ${organization.name}.`}
    >
      <div className='w-full min-w-0 space-y-4'>
        {priorityInsights.length > 0 && (
          <Card className='min-w-0'>
            <CardHeader>
              <CardTitle>Alertes prioritaires</CardTitle>
              <CardDescription>
                Détectées automatiquement sur les données récentes.{' '}
                <Link href='/dashboard/intelligence' className='text-primary underline-offset-4 hover:underline'>Voir toute l’analyse</Link>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InsightList insights={priorityInsights} vocabulary={t} compact />
            </CardContent>
          </Card>
        )}
        {section === 'catalog' ? (
          <CatalogManager vocabulary={t} modules={organization.modules} currencySymbol={ctx.currencySymbol} />
        ) : (
          <EntryForms section={section} appRole={requiredRole} options={entryOptions} vocabulary={t} modules={organization.modules} currencySymbol={ctx.currencySymbol} />
        )}
        {canViewSupplyRequests && (
          <SupplyRequestsPanel requests={supplyRequestRows} canManage={requiredRole === 'DEPOT'} vocabulary={t} />
        )}
        <div className='af-stagger grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4'>
          {data.metrics.map((item) => (
            <Card key={item.label} className='af-metric min-w-0'>
              <CardHeader>
                <CardDescription>{item.label}</CardDescription>
                <CardTitle className='font-serif text-2xl font-semibold break-words tabular-nums sm:text-[1.7rem]'>{item.value}</CardTitle>
              </CardHeader>
              <CardContent className='text-muted-foreground break-words text-sm'>{item.detail}</CardContent>
            </Card>
          ))}
        </div>
        {data.sections.map((item) => (
          <Card key={item.title} className='min-w-0'>
            <CardHeader>
              <CardTitle className='font-serif text-lg'>{item.title}</CardTitle>
              <CardDescription>{item.rows.length ? `${item.rows.length} enregistrement(s)` : 'Aucun enregistrement'}</CardDescription>
            </CardHeader>
            <CardContent className='min-w-0 px-3 sm:px-6'>
              <div className='space-y-3 lg:hidden'>
                {item.rows.map((row, index) => (
                  <div key={`${item.title}-mobile-${index}`} className='divide-y rounded-md border'>
                    {row.map((value, cellIndex) => (
                      <div key={`${item.title}-${index}-${cellIndex}`} className='grid grid-cols-[minmax(5.5rem,0.8fr)_minmax(0,1.2fr)] gap-3 px-3 py-2.5 text-sm'>
                        <span className='text-muted-foreground break-words font-medium'>{item.headers[cellIndex]}</span>
                        <span className='min-w-0 break-words'>{value || '—'}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className='hidden w-full min-w-0 overflow-x-auto lg:block'>
                <Table className='min-w-max'>
                  <TableHeader className='bg-muted/60'>
                    <TableRow>
                      {item.headers.map((header) => (
                        <TableHead key={header}>{header}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {item.rows.map((row, index) => (
                      <TableRow key={`${item.title}-${index}`}>
                        {row.map((value, cellIndex) => (
                          <TableCell key={`${index}-${cellIndex}`} className={cellIndex === 0 ? 'font-medium' : undefined}>{value || '—'}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {item.rows.length === 0 && (
                <p className='text-muted-foreground py-6 text-center text-sm'>
                  Aucun enregistrement dans la base pour ce module.
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </PageContainer>
  );
}
