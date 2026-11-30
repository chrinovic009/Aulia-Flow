/**
 * ANIMA dans Aulia Flow — outils de lecture. Chaque outil lit les données de l'entreprise
 * avec le client cloisonné (`db` du contexte) et renvoie un résumé compact, chiffré et
 * daté. Aucun outil n'écrit dans la base.
 */
import { randomUUID } from 'node:crypto';
import type { TenantDb } from '@/lib/tenant-db';
import { capitalize, formatMoney, MODULES, type OrganizationProfile } from '@/lib/organization/catalog';
import { notificationsPathForRole, WORKSPACES, type WorkspaceRole } from '@/config/workspaces';
import { daysOfCover, insightsForRole, type IntelligenceReport, type Role } from '@/lib/intelligence/engine';
import { buildIntelligenceReport } from '@/lib/intelligence/load';
import { safeInternalPath, TOOL_RULES, toolsFor, type AnimaRole, type ToolName, type Vault } from './scope';
import { ACTIONS, actionsFor } from './actions';
import { describe, prepare, search, type Proposal } from './prepare';

export type AnimaContext = {
  db: TenantDb;
  organization: OrganizationProfile;
  role: AnimaRole;
  userId: string;
  now: Date;
  /** coordonnées masquées pour le moteur de langage, restaurées dans les actions */
  vault?: Vault;
  /** actions préparées pendant cette question, à confirmer par l'utilisateur */
  proposals?: Proposal[];
  /** rapport d'intelligence calculé une seule fois par question */
  report?: Promise<IntelligenceReport>;
};

type Num = { toNumber(): number } | number | null | undefined;
const num = (value: Num) => (value === null || value === undefined ? 0 : typeof value === 'number' ? value : value.toNumber());
const round = (value: number, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const DAY = 86_400_000;
const since = (now: Date, days: number) => new Date(now.getTime() - days * DAY);
const dateFr = (d: Date) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
const match = (name: string, query?: string) => !query || name.toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr').trim());
const periode = (raw: unknown) => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= 1 ? Math.min(365, n) : 30;
};

export function toolSpecs(ctx: Pick<AnimaContext, 'role' | 'organization'>) {
  const actions = actionsFor(ctx.role, ctx.organization.modules);
  return toolsFor(ctx.role, ctx.organization.modules)
    .filter((name) => actions.length || (name !== 'decrire_action' && name !== 'proposer_action'))
    .map((name) => {
      let parameters = TOOL_RULES[name].parameters;
      if (name === 'decrire_action' || name === 'proposer_action') {
        // seules les actions de ce rôle sont proposées au moteur de langage
        const props = (parameters as { properties: Record<string, unknown> }).properties;
        parameters = {
          ...parameters,
          properties: { ...props, action: { type: 'string', enum: actions, description: actions.map((a) => `${a} = ${ACTIONS[a].label}`).join(' ; ') } }
        };
      }
      return { type: 'function' as const, function: { name, description: TOOL_RULES[name].description, parameters } };
    });
}

function report(ctx: AnimaContext) {
  ctx.report ??= buildIntelligenceReport(ctx.db, ctx.organization, ctx.now);
  return ctx.report;
}

const HANDLERS: Record<ToolName, (ctx: AnimaContext, args: Record<string, unknown>) => Promise<Record<string, unknown>>> = {
  async alertes(ctx, args) {
    const r = await report(ctx);
    let list = ctx.role === 'DG' ? r.insights : insightsForRole(r, ctx.role as Role);
    if (typeof args.categorie === 'string') list = list.filter((i) => i.category === args.categorie);
    if (typeof args.gravite === 'string') list = list.filter((i) => i.severity === args.gravite);
    return {
      calcule_le: dateFr(r.generatedAt),
      nombre: list.length,
      alertes: list.slice(0, 15).map((i) => ({ gravite: i.severity, categorie: i.category, titre: i.title, constat: i.detail, recommandation: i.recommendation, page: i.href ?? '/dashboard/intelligence' })),
      limites: r.limits,
      page_complete: '/dashboard/intelligence'
    };
  },

  async previsions_demande(ctx, args) {
    const r = await report(ctx);
    const list = r.forecasts.filter((f) => match(f.productName, typeof args.produit === 'string' ? args.produit : undefined));
    return {
      methode: 'Livraisons hebdomadaires sur 12 semaines, prévision à 4 semaines (lissage exponentiel de Holt).',
      previsions: list.slice(0, 12).map((f) => ({
        reference: f.productName,
        unite: f.unit,
        historique_hebdo: f.history.map((x) => round(x, 0)),
        prevision_4_semaines: f.forecast.map((x) => round(x, 0)),
        tendance_pct: f.trendPct === null ? null : round(f.trendPct * 100, 0),
        stock: f.stock,
        semaines_de_couverture: f.weeksOfCover === null ? null : round(f.weeksOfCover, 1)
      })),
      sans_prevision: list.length ? undefined : 'Pas assez d’historique de livraisons (au moins 4 semaines actives) pour cette demande.',
      page: '/dashboard/intelligence'
    };
  },

  async etat_stocks(ctx, args) {
    const { db, now } = ctx;
    const query = typeof args.recherche === 'string' ? args.recherche : undefined;
    // l'équipe commerciale ne voit que les produits finis
    const type = ctx.role === 'MARKETING' ? 'produits' : args.type === 'produits' || args.type === 'intrants' ? args.type : 'tous';
    const from = since(now, 28);
    const [products, materials, pBal, mBal, outflows] = await Promise.all([
      type !== 'intrants' ? db.product.findMany({ where: { active: true }, select: { id: true, name: true, unit: true, minimumStock: true } }) : Promise.resolve([]),
      type !== 'produits' ? db.material.findMany({ where: { active: true }, select: { id: true, name: true, unit: true, minimumStock: true } }) : Promise.resolve([]),
      db.stockMovement.groupBy({ by: ['productId'], where: { kind: 'FINISHED_PRODUCT', productId: { not: null } }, orderBy: { productId: 'asc' }, _sum: { quantity: true } }),
      db.stockMovement.groupBy({ by: ['materialId'], where: { kind: 'RAW_MATERIAL', materialId: { not: null } }, orderBy: { materialId: 'asc' }, _sum: { quantity: true } }),
      db.stockMovement.findMany({ where: { createdAt: { gte: from }, quantity: { lt: 0 }, kind: { in: ['FINISHED_PRODUCT', 'RAW_MATERIAL'] } }, select: { productId: true, materialId: true, quantity: true }, take: 50_000 })
    ]);
    const stock = new Map<string, number>();
    for (const row of pBal) stock.set(`p:${row.productId}`, num(row._sum.quantity));
    for (const row of mBal) stock.set(`m:${row.materialId}`, num(row._sum.quantity));
    const used = new Map<string, number>();
    for (const row of outflows) {
      const key = row.productId ? `p:${row.productId}` : `m:${row.materialId}`;
      used.set(key, (used.get(key) ?? 0) - num(row.quantity));
    }
    const t = ctx.organization.vocabulary;
    const items = [
      ...products.map((p) => ({ key: `p:${p.id}`, nature: capitalize(t.product), name: p.name, unit: p.unit, min: num(p.minimumStock) })),
      ...materials.map((m) => ({ key: `m:${m.id}`, nature: capitalize(t.material), name: m.name, unit: m.unit, min: num(m.minimumStock) }))
    ]
      .filter((i) => match(i.name, query))
      .map((i) => {
        const qty = stock.get(i.key) ?? 0;
        const daily = (used.get(i.key) ?? 0) / 28;
        const cover = daysOfCover(qty, daily);
        return { reference: i.name, nature: i.nature, quantite: round(qty, 2), unite: i.unit, seuil: i.min, conso_jour_moyenne: round(daily, 2), jours_de_couverture: cover === null ? null : round(cover, 1), sous_seuil: qty <= i.min };
      })
      .filter((i) => !args.sous_seuil || i.sous_seuil || (i.jours_de_couverture !== null && i.jours_de_couverture < 7))
      .sort((a, b) => (a.jours_de_couverture ?? 9e9) - (b.jours_de_couverture ?? 9e9));
    return { au: dateFr(now), nombre: items.length, references: items.slice(0, 25), tronque: items.length > 25 || undefined };
  },

  async ventes_periode(ctx, args) {
    const { db, now, organization } = ctx;
    const days = periode(args.jours);
    const from = since(now, days);
    const [items, pending] = await Promise.all([
      db.shipmentItem.findMany({
        where: { loadedQty: { gt: 0 }, shipment: { status: 'DELIVERED', departureAt: { gte: from } } },
        select: { loadedQty: true, unitPrice: true, product: { select: { name: true, unit: true } }, shipment: { select: { id: true, customer: { select: { name: true } } } } },
        take: 50_000
      }),
      db.shipment.groupBy({ by: ['status'], where: { status: { in: ['DRAFT', 'PENDING_FINANCE', 'AUTHORIZED', 'LOADING'] } }, orderBy: { status: 'asc' }, _count: { _all: true } })
    ]);
    const byProduct = new Map<string, { unit: string; qty: number; amount: number }>();
    const byCustomer = new Map<string, number>();
    const shipments = new Set<string>();
    let total = 0;
    for (const it of items) {
      const amount = it.loadedQty * num(it.unitPrice);
      total += amount;
      shipments.add(it.shipment.id);
      const p = byProduct.get(it.product.name) ?? { unit: it.product.unit, qty: 0, amount: 0 };
      p.qty += it.loadedQty;
      p.amount += amount;
      byProduct.set(it.product.name, p);
      byCustomer.set(it.shipment.customer.name, (byCustomer.get(it.shipment.customer.name) ?? 0) + amount);
    }
    const STATUS: Record<string, string> = { DRAFT: 'brouillon', PENDING_FINANCE: 'en attente de la finance', AUTHORIZED: 'autorisée', LOADING: 'en chargement' };
    return {
      periode: `du ${dateFr(from)} au ${dateFr(now)} (${days} jours)`,
      livraisons: shipments.size,
      chiffre_livre: formatMoney(total, organization.currency),
      par_reference: [...byProduct.entries()].sort((a, b) => b[1].amount - a[1].amount).slice(0, 12).map(([name, p]) => ({ reference: name, quantite: p.qty, unite: p.unit, montant: formatMoney(p.amount, organization.currency) })),
      meilleurs_clients: [...byCustomer.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, a]) => ({ client: name, montant: formatMoney(a, organization.currency) })),
      commandes_en_cours: pending.map((row) => ({ etape: STATUS[row.status] ?? row.status, nombre: row._count._all }))
    };
  },

  async creances_clients(ctx, args) {
    const { db, now, organization } = ctx;
    const [invoices, customers] = await Promise.all([
      db.invoice.findMany({
        where: { issuedAt: { gte: since(now, 730) } },
        select: { customerId: true, subtotal: true, paidAmount: true, dueAt: true, customer: { select: { name: true } }, payments: { select: { amount: true } } },
        take: 20_000
      }),
      db.customer.findMany({ where: { active: true }, select: { id: true, name: true, creditLimit: true } })
    ]);
    const rows = new Map<string, { name: string; balance: number; overdue: number; maxLate: number; count: number }>();
    for (const inv of invoices) {
      const paid = Math.max(num(inv.paidAmount), inv.payments.reduce((t, p) => t + num(p.amount), 0));
      const balance = Math.max(0, num(inv.subtotal) - paid);
      if (balance <= 0) continue;
      const r = rows.get(inv.customerId) ?? { name: inv.customer.name, balance: 0, overdue: 0, maxLate: 0, count: 0 };
      r.balance += balance;
      r.count += 1;
      if (inv.dueAt && inv.dueAt < now) {
        r.overdue += balance;
        r.maxLate = Math.max(r.maxLate, Math.floor((now.getTime() - inv.dueAt.getTime()) / DAY));
      }
      rows.set(inv.customerId, r);
    }
    const limit = new Map(customers.map((c) => [c.id, num(c.creditLimit)]));
    const list = [...rows.entries()]
      .filter(([, r]) => match(r.name, typeof args.client === 'string' ? args.client : undefined))
      .sort((a, b) => b[1].overdue - a[1].overdue || b[1].balance - a[1].balance);
    const m = (n: number) => formatMoney(n, organization.currency);
    return {
      au: dateFr(now),
      total_ouvert: m(list.reduce((t, [, r]) => t + r.balance, 0)),
      total_echu: m(list.reduce((t, [, r]) => t + r.overdue, 0)),
      clients: list.slice(0, 15).map(([id, r]) => {
        const plafond = limit.get(id) ?? 0;
        return { client: r.name, factures_ouvertes: r.count, solde: m(r.balance), echu: m(r.overdue), retard_max_jours: r.maxLate || undefined, au_dela_du_plafond: plafond > 0 && r.balance > plafond ? m(r.balance - plafond) : undefined };
      }),
      page: ctx.role === 'FINANCE' ? '/dashboard/finance-team/receivables' : ctx.role === 'DG' ? '/dashboard/finance' : undefined
    };
  },

  async tresorerie_periode(ctx, args) {
    const { db, now, organization } = ctx;
    const days = periode(args.jours);
    const from = since(now, days);
    const [payments, expenses, closures] = await Promise.all([
      db.payment.groupBy({ by: ['mode'], where: { receivedAt: { gte: from }, mode: { not: 'CREDIT' } }, orderBy: { mode: 'asc' }, _sum: { amount: true }, _count: { _all: true } }),
      db.expense.groupBy({ by: ['category'], where: { spentAt: { gte: from } }, orderBy: { category: 'asc' }, _sum: { amount: true } }),
      db.cashClosure.findMany({ where: { businessDate: { gte: from } }, select: { variance: true } })
    ]);
    const MODE: Record<string, string> = { CASH: 'Espèces', BANK_TRANSFER: 'Banque', MPESA: 'M-Pesa', ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money' };
    const m = (n: number) => formatMoney(n, organization.currency);
    const inTotal = payments.reduce((t, p) => t + num(p._sum.amount), 0);
    const outTotal = expenses.reduce((t, e) => t + num(e._sum.amount), 0);
    const gaps = closures.filter((c) => num(c.variance) !== 0);
    return {
      periode: `du ${dateFr(from)} au ${dateFr(now)} (${days} jours)`,
      encaissements: m(inTotal),
      par_mode: payments.map((p) => ({ mode: MODE[p.mode] ?? p.mode, montant: m(num(p._sum.amount)), operations: p._count._all })),
      depenses: m(outTotal),
      depenses_par_categorie: expenses.sort((a, b) => num(b._sum.amount) - num(a._sum.amount)).slice(0, 10).map((e) => ({ categorie: e.category, montant: m(num(e._sum.amount)) })),
      solde_net: m(inTotal - outTotal),
      clotures_de_caisse: closures.length,
      clotures_avec_ecart: gaps.length,
      ecart_cumule: gaps.length ? m(gaps.reduce((t, c) => t + num(c.variance), 0)) : undefined,
      page: ctx.role === 'FINANCE' ? '/dashboard/finance-team/reports' : '/dashboard/finance'
    };
  },

  async operations_periode(ctx, args) {
    const { db, now, organization } = ctx;
    const days = periode(args.jours);
    const from = since(now, days);
    const has = (k: 'production' | 'maintenance' | 'quality') => organization.modules.includes(k);
    const [lots, stops, checks] = await Promise.all([
      has('production') ? db.productionLot.findMany({ where: { startedAt: { gte: from }, status: { not: 'CANCELLED' } }, select: { lineName: true, quantity: true, rejected: true } }) : Promise.resolve([]),
      has('maintenance') ? db.machineDowntime.findMany({ where: { startedAt: { gte: from } }, select: { lineName: true, reason: true, durationMin: true } }) : Promise.resolve([]),
      has('quality') ? db.qualityCheck.groupBy({ by: ['result'], where: { checkedAt: { gte: from } }, orderBy: { result: 'asc' }, _count: { _all: true } }) : Promise.resolve([])
    ]);
    const lines = new Map<string, { qty: number; rej: number; lots: number }>();
    for (const l of lots) {
      const r = lines.get(l.lineName) ?? { qty: 0, rej: 0, lots: 0 };
      r.qty += l.quantity;
      r.rej += l.rejected;
      r.lots += 1;
      lines.set(l.lineName, r);
    }
    const reasons = new Map<string, { min: number; n: number }>();
    for (const s of stops) {
      const key = `${s.lineName} — ${s.reason}`;
      const r = reasons.get(key) ?? { min: 0, n: 0 };
      r.min += s.durationMin;
      r.n += 1;
      reasons.set(key, r);
    }
    const t = organization.vocabulary;
    const RESULT: Record<string, string> = { CONFORMING: 'conformes', NON_CONFORMING: 'non conformes', PENDING: 'en attente' };
    return {
      periode: `du ${dateFr(from)} au ${dateFr(now)} (${days} jours)`,
      [t.lots.toLowerCase()]: has('production')
        ? [...lines.entries()].map(([line, r]) => ({ [t.line.toLowerCase()]: line, nombre: r.lots, quantite: r.qty, rebuts: r.rej, taux_rebut_pct: r.qty + r.rej ? round((r.rej / (r.qty + r.rej)) * 100, 1) : 0 }))
        : undefined,
      arrets: has('maintenance')
        ? { total_minutes: stops.reduce((tt, s) => tt + s.durationMin, 0), principaux: [...reasons.entries()].sort((a, b) => b[1].min - a[1].min).slice(0, 8).map(([k, r]) => ({ motif: k, minutes: r.min, fois: r.n })) }
        : undefined,
      controles_qualite: has('quality') ? checks.map((c) => ({ resultat: RESULT[c.result] ?? c.result, nombre: c._count._all })) : undefined
    };
  },

  rechercher: (ctx, args) => search(ctx, args),

  decrire_action: (ctx, args) => describe(ctx, String(args.action ?? '')),

  async proposer_action(ctx, args) {
    const restore = (v: unknown) => (ctx.vault ? ctx.vault.restore(v) : v);
    const r = await prepare(ctx, args, restore);
    if (!r.ok) return { ...r, consigne: 'Demande à l’utilisateur ce qui manque ou ce qu’il faut préciser, puis repropose.' };
    ctx.proposals ??= [];
    if (ctx.proposals.length >= 3) return { ok: false, erreur: 'Trois actions au plus par réponse.' };
    ctx.proposals.push(r.proposition);
    return {
      statut: 'préparée, en attente de la confirmation de l’utilisateur (rien n’est encore fait)',
      recapitulatif: r.proposition.lignes,
      consigne: 'Dis en une phrase ce qui va être fait et invite à confirmer avec le bouton « Confirmer ». Ne dis jamais que c’est fait.'
    };
  },

  async ouvrir_page(ctx, args) {
    const path = safeInternalPath(String(args.lien ?? ''));
    if (!path) return { ok: false, erreur: 'Lien inconnu : utilise pages_utiles.' };
    ctx.proposals ??= [];
    ctx.proposals.push({ id: randomUUID(), action: 'ouvrir_page', titre: `Ouvrir « ${String(args.titre ?? path).slice(0, 80)} »`, danger: false, lignes: [], method: 'GET', path });
    return { statut: 'bouton « Ouvrir » proposé à l’utilisateur' };
  },

  async pages_utiles(ctx) {
    const ws = WORKSPACES[ctx.role as WorkspaceRole];
    const enabled = (p: { anyModule?: string[]; allModules?: string[] }) =>
      (!p.anyModule?.length || p.anyModule.some((k) => ctx.organization.modules.includes(k as never))) &&
      (!p.allModules?.length || p.allModules.every((k) => ctx.organization.modules.includes(k as never)));
    return {
      espace: ws.label(ctx.organization),
      pages: ws.pages.filter(enabled).map((p) => ({ titre: p.title(ctx.organization), lien: p.url })),
      communes: [
        { titre: 'Intelligence (alertes et prévisions)', lien: '/dashboard/intelligence' },
        { titre: 'Notifications', lien: notificationsPathForRole(ctx.role as WorkspaceRole) }
      ],
      modules_actifs: ctx.organization.modules.filter((k) => k !== 'anima').map((k) => MODULES[k].label)
    };
  }
};

/** Exécute un outil, uniquement s'il est autorisé pour ce rôle et ces modules. */
export async function runTool(ctx: AnimaContext, name: string, rawArgs: string): Promise<Record<string, unknown>> {
  if (!toolsFor(ctx.role, ctx.organization.modules).includes(name as ToolName)) {
    return { ok: false, erreur: 'Cette information ne fait pas partie de votre espace : indiquez quel rôle la consulte dans Aulia Flow.' };
  }
  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
  } catch {
    args = {};
  }
  try {
    return { ok: true, ...(await HANDLERS[name as ToolName](ctx, args)) };
  } catch (err) {
    console.error('[ANIMA Flow] outil en échec', name, String((err as Error)?.message ?? err).slice(0, 300));
    return { ok: false, erreur: 'Lecture des données momentanément impossible.' };
  }
}
