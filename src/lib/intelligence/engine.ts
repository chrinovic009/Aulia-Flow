/**
 * Moteur d'intelligence d'Aulia Flow.
 *
 * Il transforme les données enregistrées en alertes, anomalies et prévisions
 * explicables : chaque résultat dit ce qui a été observé, pourquoi c'est
 * important et quoi faire. Les calculs sont volontairement simples (moyennes,
 * écarts-types, lissage de Holt) pour rester vérifiables par un humain.
 *
 * Module pur : aucune base de données, aucune date implicite (tout passe par
 * `now`), ce qui le rend testable.
 */
import { capitalize, formatMoney, type CurrencyKey, type ModuleKey, type Vocabulary } from '@/lib/organization/catalog';
import {
  addDays,
  bucketSeries,
  daysBetween,
  DAY_MS,
  holtForecast,
  mean,
  median,
  normalizeLabel,
  round,
  stdDev,
  sum
} from './stats';

export type InsightSeverity = 'critical' | 'warning' | 'info';
export type InsightCategory = 'stock' | 'demand' | 'production' | 'maintenance' | 'quality' | 'finance' | 'sales';
export type Role = 'DG' | 'MANAGER' | 'FINANCE' | 'LOGISTICS' | 'PRODUCTION' | 'MARKETING' | 'DEPOT';

export type Insight = {
  /** Identifiant stable : la même situation produit la même clé (sert à ne pas notifier deux fois). */
  key: string;
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  detail: string;
  recommendation: string;
  /** Rôles concernés. */
  audience: Role[];
  href?: string;
};

export type DemandForecast = {
  productId: string;
  productName: string;
  unit: string;
  history: number[];
  forecast: number[];
  trendPct: number | null;
  stock: number | null;
  weeksOfCover: number | null;
};

export type IntelligenceInput = {
  now: Date;
  modules: readonly ModuleKey[];
  vocabulary: Vocabulary;
  currency: CurrencyKey;
  stockItems: {
    id: string;
    kind: 'product' | 'material';
    name: string;
    unit: string;
    minimum: number;
    quantity: number;
    /** Sorties de stock (quantités positives) sur au moins les 28 derniers jours. */
    outflows: { date: Date; quantity: number }[];
  }[];
  deliveries: { productId: string; productName: string; unit: string; date: Date; quantity: number }[];
  lots: { line: string; date: Date; quantity: number; rejected: number }[];
  downtimes: { line: string; reason: string; startedAt: Date; durationMin: number }[];
  qualityChecks: { checkedAt: Date; subject: string; result: 'PENDING' | 'CONFORMING' | 'NON_CONFORMING' }[];
  openInvoices: { customerId: string; customerName: string; balance: number; dueAt: Date | null }[];
  customers: { id: string; name: string; creditLimit: number; outstanding: number; orderDates: Date[] }[];
  cashClosures: { businessDate: Date; mode: string; variance: number }[];
  inventoryCounts: { date: Date; name: string; theoretical: number; variance: number }[];
  expenses: { spentAt: Date; category: string; amount: number }[];
};

export type IntelligenceReport = {
  generatedAt: Date;
  insights: Insight[];
  forecasts: DemandForecast[];
  /** Ce que le moteur n'a pas pu analyser faute de données, pour rester honnête. */
  limits: string[];
};

const SEVERITY_ORDER: Record<InsightSeverity, number> = { critical: 0, warning: 1, info: 2 };
const fmt = (value: number, digits = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value);
const fmtDate = (date: Date) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(date);
const pct = (value: number) => `${fmt(value * 100, 1)} %`;

/** Jours de stock restants au rythme de consommation récent (null si pas de consommation). */
export function daysOfCover(quantity: number, averageDailyOutflow: number) {
  if (averageDailyOutflow <= 0) return null;
  return Math.max(0, quantity) / averageDailyOutflow;
}

function stockInsights(input: IntelligenceInput, limits: string[]): Insight[] {
  const { now, vocabulary: t } = input;
  const insights: Insight[] = [];
  const horizonStart = addDays(now, -28);
  const recentStart = addDays(now, -7);
  let withoutHistory = 0;
  for (const item of input.stockItems) {
    const recent28 = item.outflows.filter((out) => out.date >= horizonStart && out.date <= now);
    const daily = sum(recent28.map((out) => out.quantity)) / 28;
    const daily7 = sum(recent28.filter((out) => out.date >= recentStart).map((out) => out.quantity)) / 7;
    if (!recent28.length) withoutHistory += 1;
    const cover = daysOfCover(item.quantity, daily);
    const isProduct = item.kind === 'product';
    const label = isProduct ? t.product.toLowerCase() : t.material.toLowerCase();
    const audience: Role[] = isProduct ? ['DG', 'MANAGER', 'LOGISTICS', 'DEPOT', 'PRODUCTION'] : ['DG', 'MANAGER', 'DEPOT', 'PRODUCTION', 'LOGISTICS'];
    const href = isProduct ? '/dashboard/manager/stock' : '/dashboard/logistics-team/inputs';
    const reorder = Math.ceil(Math.max(0, daily * 14 + item.minimum - item.quantity));
    const accelerating = daily > 0 && daily7 > daily * 1.5;
    const pace = daily > 0 ? ` Consommation moyenne : ${fmt(daily, 1)} ${item.unit}/jour${accelerating ? ` (en accélération : ${fmt(daily7, 1)}/jour sur 7 jours)` : ''}.` : '';
    const action = reorder > 0
      ? `Prévoir environ ${fmt(reorder)} ${item.unit} pour couvrir 14 jours et revenir au-dessus du seuil.`
      : 'Vérifier le stock physique et le seuil d’alerte.';

    if (item.quantity <= 0 && daily > 0) {
      insights.push({
        key: `stock-out:${item.kind}:${item.id}`,
        category: 'stock',
        severity: 'critical',
        title: `Rupture : ${item.name}`,
        detail: `Le stock (${label}) est épuisé alors qu’il reste demandé.${pace}`,
        recommendation: action,
        audience,
        href
      });
      continue;
    }
    if (cover !== null && cover < 3) {
      insights.push({
        key: `stock-cover:${item.kind}:${item.id}`,
        category: 'stock',
        severity: 'critical',
        title: `Rupture probable vers le ${fmtDate(addDays(now, cover))} : ${item.name}`,
        detail: `${fmt(item.quantity, 1)} ${item.unit} en stock, soit environ ${fmt(cover, 1)} jour(s) au rythme actuel.${pace}`,
        recommendation: action,
        audience,
        href
      });
      continue;
    }
    if (item.minimum > 0 && item.quantity <= item.minimum) {
      insights.push({
        key: `stock-min:${item.kind}:${item.id}`,
        category: 'stock',
        severity: 'warning',
        title: `Sous le seuil d’alerte : ${item.name}`,
        detail: `${fmt(item.quantity, 1)} ${item.unit} pour un seuil de ${fmt(item.minimum, 1)}.${cover !== null ? ` Couverture estimée : ${fmt(cover, 1)} jour(s).` : ''}${pace}`,
        recommendation: action,
        audience,
        href
      });
      continue;
    }
    if (cover !== null && cover < 7) {
      insights.push({
        key: `stock-cover:${item.kind}:${item.id}`,
        category: 'stock',
        severity: 'warning',
        title: `Moins d’une semaine de stock : ${item.name}`,
        detail: `Environ ${fmt(cover, 1)} jour(s) de couverture, rupture estimée vers le ${fmtDate(addDays(now, cover))}.${pace}`,
        recommendation: action,
        audience,
        href
      });
    }
  }
  if (input.stockItems.length && withoutHistory === input.stockItems.length) {
    limits.push('Aucune sortie de stock sur 28 jours : les jours de couverture et les dates de rupture ne peuvent pas encore être estimés.');
  }
  return insights;
}

function demandForecasts(input: IntelligenceInput, limits: string[]): { forecasts: DemandForecast[]; insights: Insight[] } {
  const { now, vocabulary: t } = input;
  const weeks = 12;
  const byProduct = new Map<string, { name: string; unit: string; events: { date: Date; value: number }[] }>();
  for (const delivery of input.deliveries) {
    const entry = byProduct.get(delivery.productId) ?? { name: delivery.productName, unit: delivery.unit, events: [] };
    entry.events.push({ date: delivery.date, value: delivery.quantity });
    byProduct.set(delivery.productId, entry);
  }
  const forecasts: DemandForecast[] = [];
  const insights: Insight[] = [];
  for (const [productId, entry] of byProduct) {
    const history = bucketSeries(entry.events, now, weeks, 7);
    const activeWeeks = history.filter((value) => value > 0).length;
    if (activeWeeks < 4) continue;
    // On ignore les semaines antérieures à la première vente, pour ne pas fausser la tendance.
    const firstActive = history.findIndex((value) => value > 0);
    const series = history.slice(firstActive);
    const forecast = holtForecast(series, 4).map((value) => round(value, 1));
    const last4 = mean(series.slice(-4));
    const next4 = mean(forecast);
    const trendPct = last4 > 0 ? (next4 - last4) / last4 : null;
    const stock = input.stockItems.find((item) => item.kind === 'product' && item.id === productId)?.quantity ?? null;
    const weeksOfCover = stock !== null && next4 > 0 ? Math.max(0, stock) / next4 : null;
    forecasts.push({ productId, productName: entry.name, unit: entry.unit, history: series.slice(-8), forecast, trendPct, stock, weeksOfCover });

    if (trendPct !== null && Math.abs(trendPct) >= 0.25) {
      const rising = trendPct > 0;
      insights.push({
        key: `demand-trend:${productId}:${rising ? 'up' : 'down'}`,
        category: 'demand',
        severity: rising && weeksOfCover !== null && weeksOfCover < 2 ? 'warning' : 'info',
        title: `${rising ? 'Hausse' : 'Baisse'} de la demande attendue : ${entry.name}`,
        detail: `Livraisons des 4 dernières semaines : ${fmt(last4, 1)} ${entry.unit}/semaine en moyenne. Prévision pour les 4 prochaines : ${fmt(next4, 1)}/semaine (${rising ? '+' : ''}${pct(trendPct)}).${weeksOfCover !== null ? ` Le stock actuel couvre environ ${fmt(weeksOfCover, 1)} semaine(s) de cette demande.` : ''}`,
        recommendation: rising
          ? `Ajuster ${input.modules.includes('production') ? `les objectifs de ${t.operations.toLowerCase()}` : 'les approvisionnements'} et vérifier les ${t.materials.toLowerCase()} nécessaires.`
          : 'Réduire les quantités planifiées pour éviter le surstock, et vérifier auprès des clients habituels.',
        audience: ['DG', 'MANAGER', 'MARKETING', 'PRODUCTION', 'LOGISTICS'],
        href: '/dashboard/intelligence'
      });
    }
    if (weeksOfCover !== null && weeksOfCover < 1 && stock !== null && stock > 0) {
      insights.push({
        key: `demand-cover:${productId}`,
        category: 'demand',
        severity: 'warning',
        title: `Stock insuffisant pour la demande prévue : ${entry.name}`,
        detail: `${fmt(stock)} ${entry.unit} en stock pour une demande prévue de ${fmt(next4, 1)} ${entry.unit} par semaine.`,
        recommendation: input.modules.includes('production') ? `Planifier des ${t.lots.toLowerCase()} supplémentaires cette semaine.` : 'Passer une commande fournisseur cette semaine.',
        audience: ['DG', 'MANAGER', 'PRODUCTION', 'LOGISTICS', 'MARKETING'],
        href: '/dashboard/intelligence'
      });
    }
  }
  if (input.deliveries.length && !forecasts.length) {
    limits.push('La prévision de la demande nécessite au moins 4 semaines de livraisons pour une même référence.');
  } else if (!input.deliveries.length && input.modules.includes('sales')) {
    limits.push('Aucune livraison sur les 12 dernières semaines : la prévision de la demande démarrera avec les premières ventes.');
  }
  forecasts.sort((a, b) => sum(b.forecast) - sum(a.forecast));
  return { forecasts, insights };
}

function productionInsights(input: IntelligenceInput): Insight[] {
  const { now, vocabulary: t } = input;
  const insights: Insight[] = [];
  const lines = new Map<string, IntelligenceInput['lots']>();
  for (const lot of input.lots) lines.set(lot.line, [...(lines.get(lot.line) ?? []), lot]);
  const recentStart = addDays(now, -7);
  const baselineStart = addDays(now, -35);
  for (const [line, lots] of lines) {
    const recent = lots.filter((lot) => lot.date >= recentStart);
    const baseline = lots.filter((lot) => lot.date >= baselineStart && lot.date < recentStart);
    const recentQty = sum(recent.map((lot) => lot.quantity));
    const baselineQty = sum(baseline.map((lot) => lot.quantity));
    if (recentQty < 50 || baselineQty < 50) continue;
    const recentRate = sum(recent.map((lot) => lot.rejected)) / recentQty;
    const baselineRate = sum(baseline.map((lot) => lot.rejected)) / baselineQty;
    const baselineRates = baseline.filter((lot) => lot.quantity > 0).map((lot) => lot.rejected / lot.quantity);
    const threshold = Math.max(baselineRate * 1.5, baselineRate + 2 * stdDev(baselineRates));
    if (recentRate >= 0.03 && recentRate > threshold) {
      const severe = recentRate >= 0.1 && recentRate >= baselineRate * 2;
      insights.push({
        key: `rejects:${normalizeLabel(line)}`,
        category: 'production',
        severity: severe ? 'critical' : 'warning',
        title: `Rebuts anormaux — ${t.line.toLowerCase()} ${line}`,
        detail: `Taux de rebut sur 7 jours : ${pct(recentRate)}, contre ${pct(baselineRate)} habituellement (4 semaines précédentes).`,
        recommendation: `Contrôler les réglages, les ${t.materials.toLowerCase()} utilisés et la formation de l’équipe sur cette ${t.line.toLowerCase()}.`,
        audience: ['DG', 'MANAGER', 'PRODUCTION'],
        href: '/dashboard/manager/production'
      });
    }
  }
  return insights;
}

function maintenanceInsights(input: IntelligenceInput): Insight[] {
  const { now, vocabulary: t } = input;
  const insights: Insight[] = [];
  const recentStart = addDays(now, -7);
  const recurrenceStart = addDays(now, -14);
  const baselineStart = addDays(now, -35);
  const lines = new Map<string, IntelligenceInput['downtimes']>();
  for (const stop of input.downtimes) lines.set(stop.line, [...(lines.get(stop.line) ?? []), stop]);
  for (const [line, stops] of lines) {
    const recentMinutes = sum(stops.filter((stop) => stop.startedAt >= recentStart).map((stop) => stop.durationMin));
    const baselineWeekly = sum(stops.filter((stop) => stop.startedAt >= baselineStart && stop.startedAt < recentStart).map((stop) => stop.durationMin)) / 4;
    if (recentMinutes >= 60 && recentMinutes > Math.max(baselineWeekly * 1.5, 60)) {
      insights.push({
        key: `downtime:${normalizeLabel(line)}`,
        category: 'maintenance',
        severity: recentMinutes >= 8 * 60 ? 'critical' : 'warning',
        title: `Arrêts en hausse — ${line}`,
        detail: `${fmt(recentMinutes)} min d’arrêt sur 7 jours, contre ${fmt(baselineWeekly)} min par semaine habituellement.`,
        recommendation: 'Analyser les causes principales et planifier une intervention préventive avant la prochaine panne.',
        audience: ['DG', 'MANAGER', 'PRODUCTION'],
        href: '/dashboard/atelier/maintenance'
      });
    }
    const reasons = new Map<string, { label: string; count: number; minutes: number }>();
    for (const stop of stops.filter((item) => item.startedAt >= recurrenceStart)) {
      const key = normalizeLabel(stop.reason);
      const current = reasons.get(key) ?? { label: stop.reason, count: 0, minutes: 0 };
      reasons.set(key, { label: current.label, count: current.count + 1, minutes: current.minutes + stop.durationMin });
    }
    for (const [reasonKey, reason] of reasons) {
      if (reason.count < 3) continue;
      insights.push({
        key: `downtime-recurring:${normalizeLabel(line)}:${reasonKey}`,
        category: 'maintenance',
        severity: 'warning',
        title: `Panne récurrente — ${line} : « ${reason.label} »`,
        detail: `${reason.count} arrêts pour ce motif en 14 jours (${fmt(reason.minutes)} min au total).`,
        recommendation: `Traiter la cause racine plutôt que l’effet : inspection, pièce d’usure à remplacer ou procédure à revoir sur ce ${t.line.toLowerCase()}.`,
        audience: ['DG', 'MANAGER', 'PRODUCTION'],
        href: '/dashboard/atelier/maintenance'
      });
    }
  }
  return insights;
}

function qualityInsights(input: IntelligenceInput): Insight[] {
  const { now, vocabulary: t } = input;
  const recent = input.qualityChecks.filter((check) => check.checkedAt >= addDays(now, -7));
  const failed = recent.filter((check) => check.result === 'NON_CONFORMING');
  if (!failed.length) return [];
  const rate = failed.length / recent.length;
  const subjects = [...new Set(failed.map((check) => check.subject))].slice(0, 3).join(', ');
  return [{
    key: 'quality-nonconforming',
    category: 'quality',
    severity: failed.length >= 3 || rate > 0.2 ? 'critical' : 'warning',
    title: `${failed.length} ${t.qualityCheck.toLowerCase()}(s) non conforme(s) en 7 jours`,
    detail: `${pct(rate)} des contrôles de la semaine. Concernés : ${subjects}.`,
    recommendation: 'Bloquer les lots concernés jusqu’à contre-analyse et identifier l’étape du processus en cause.',
    audience: ['DG', 'MANAGER', 'PRODUCTION'],
    href: '/dashboard/atelier/quality'
  }];
}

function financeInsights(input: IntelligenceInput): Insight[] {
  const { now, currency, vocabulary: t } = input;
  const money = (value: number) => formatMoney(value, currency);
  const insights: Insight[] = [];
  const overdue = input.openInvoices.filter((invoice) => invoice.dueAt && invoice.dueAt < now && invoice.balance > 0);
  if (overdue.length) {
    const total = sum(overdue.map((invoice) => invoice.balance));
    const longOverdue = overdue.filter((invoice) => invoice.dueAt && daysBetween(invoice.dueAt, now) > 30);
    const byCustomer = new Map<string, number>();
    for (const invoice of overdue) byCustomer.set(invoice.customerName, (byCustomer.get(invoice.customerName) ?? 0) + invoice.balance);
    const top = [...byCustomer].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, amount]) => `${name} (${money(amount)})`).join(', ');
    insights.push({
      key: 'receivables-overdue',
      category: 'finance',
      severity: longOverdue.length ? 'critical' : 'warning',
      title: `${money(total)} de créances échues`,
      detail: `${overdue.length} facture(s) en retard${longOverdue.length ? `, dont ${longOverdue.length} de plus de 30 jours` : ''}. Principaux ${t.customers.toLowerCase()} : ${top}.`,
      recommendation: 'Relancer en priorité les montants les plus anciens et suspendre les ventes à crédit des comptes en retard.',
      audience: ['DG', 'FINANCE', 'MANAGER'],
      href: '/dashboard/finance-team/receivables'
    });
  }
  const overLimit = input.customers.filter((customer) => customer.outstanding > customer.creditLimit && customer.outstanding > 0);
  if (overLimit.length) {
    const list = overLimit
      .sort((a, b) => b.outstanding - b.creditLimit - (a.outstanding - a.creditLimit))
      .slice(0, 3)
      .map((customer) => `${customer.name} (${money(customer.outstanding)} pour un plafond de ${money(customer.creditLimit)})`)
      .join(', ');
    insights.push({
      key: 'credit-over-limit',
      category: 'finance',
      severity: 'warning',
      title: `${overLimit.length} ${t.customer.toLowerCase()}(s) au-delà du plafond de crédit`,
      detail: list,
      recommendation: 'Exiger un règlement avant toute nouvelle sortie à crédit, ou revoir le plafond si le risque est accepté.',
      audience: ['DG', 'FINANCE', 'MANAGER', 'MARKETING'],
      href: '/dashboard/finance-team/receivables'
    });
  }
  const recentClosures = input.cashClosures.filter((closure) => closure.businessDate >= addDays(now, -14));
  const variances = recentClosures.filter((closure) => Math.abs(closure.variance) > 0.009);
  if (variances.length >= 2) {
    const totalAbs = sum(variances.map((closure) => Math.abs(closure.variance)));
    const net = sum(variances.map((closure) => closure.variance));
    insights.push({
      key: 'cash-variances',
      category: 'finance',
      severity: variances.length >= 4 || net < 0 ? 'warning' : 'info',
      title: `Écarts de caisse répétés (${variances.length} en 14 jours)`,
      detail: `Total des écarts : ${money(totalAbs)} (solde net ${net < 0 ? 'manquant' : 'excédentaire'} de ${money(Math.abs(net))}).`,
      recommendation: 'Vérifier les encaissements non saisis, les rendus de monnaie et la séparation des caisses par mode de paiement.',
      audience: ['DG', 'FINANCE', 'MANAGER'],
      href: '/dashboard/finance-team/cash'
    });
  }
  // Dépenses : rythme du mois en cours comparé aux 3 mois précédents, par catégorie.
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const elapsedDays = Math.max(1, daysBetween(monthStart, now));
  const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const previousStart = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const categories = new Map<string, { label: string; current: number; previous: number }>();
  for (const expense of input.expenses) {
    const key = normalizeLabel(expense.category);
    const entry = categories.get(key) ?? { label: expense.category, current: 0, previous: 0 };
    if (expense.spentAt >= monthStart && expense.spentAt <= now) entry.current += expense.amount;
    else if (expense.spentAt >= previousStart && expense.spentAt < monthStart) entry.previous += expense.amount;
    categories.set(key, entry);
  }
  if (elapsedDays >= 7) {
    for (const [key, entry] of categories) {
      const monthlyAverage = entry.previous / 3;
      const projected = (entry.current / elapsedDays) * monthDays;
      if (monthlyAverage > 0 && projected > monthlyAverage * 1.5 && projected - monthlyAverage > 0) {
        insights.push({
          key: `expense-spike:${key}`,
          category: 'finance',
          severity: projected > monthlyAverage * 2 ? 'warning' : 'info',
          title: `Dépenses « ${entry.label} » en forte hausse`,
          detail: `${money(entry.current)} depuis le début du mois, soit ${money(projected)} projetés sur le mois, contre ${money(monthlyAverage)} en moyenne les 3 mois précédents.`,
          recommendation: 'Vérifier les justificatifs et la cause (prix fournisseur, panne, volume d’activité).',
          audience: ['DG', 'FINANCE'],
          href: '/dashboard/finance-team/expenses'
        });
      }
    }
  }
  return insights;
}

function inventoryInsights(input: IntelligenceInput): Insight[] {
  const recent = input.inventoryCounts.filter((count) => count.date >= addDays(input.now, -14));
  const significant = recent.filter((count) => Math.abs(count.variance) / Math.max(Math.abs(count.theoretical), 1) > 0.02 && Math.abs(count.variance) >= 1);
  if (!significant.length) return [];
  const names = [...new Set(significant.map((count) => count.name))].slice(0, 4).join(', ');
  const losses = significant.filter((count) => count.variance < 0).length;
  return [{
    key: 'inventory-variances',
    category: 'stock',
    severity: losses >= 3 ? 'critical' : 'warning',
    title: `Écarts d’inventaire significatifs (${significant.length} en 14 jours)`,
    detail: `Écart supérieur à 2 % entre stock théorique et compté pour : ${names}.${losses ? ` ${losses} écart(s) négatif(s) (pertes).` : ''}`,
    recommendation: 'Recompter les références concernées, vérifier les sorties non enregistrées et les accès au stock.',
    audience: ['DG', 'MANAGER', 'DEPOT', 'LOGISTICS'],
    href: '/dashboard/logistics-team/inventory'
  }];
}

function customerInsights(input: IntelligenceInput): Insight[] {
  const { now, vocabulary: t } = input;
  const drifting: { name: string; days: number; usual: number }[] = [];
  for (const customer of input.customers) {
    const dates = [...customer.orderDates].sort((a, b) => a.getTime() - b.getTime());
    if (dates.length < 4) continue;
    const gaps = dates.slice(1).map((date, index) => daysBetween(dates[index], date));
    const usual = median(gaps);
    const since = daysBetween(dates[dates.length - 1], now);
    if (usual > 0 && since > Math.max(14, usual * 2)) drifting.push({ name: customer.name, days: since, usual });
  }
  if (!drifting.length) return [];
  drifting.sort((a, b) => b.days / b.usual - a.days / a.usual);
  return [{
    key: 'customers-drifting',
    category: 'sales',
    severity: drifting.length >= 5 ? 'warning' : 'info',
    title: `${drifting.length} ${t.customer.toLowerCase()}(s) régulier(s) sans commande récente`,
    detail: drifting
      .slice(0, 4)
      .map((item) => `${item.name} : ${fmt(item.days)} jours sans commande (habituellement tous les ${fmt(item.usual)} jours)`)
      .join(' ; '),
    recommendation: 'Appeler ces clients : rupture chez eux, concurrent, problème de qualité ou de prix ?',
    audience: ['DG', 'MARKETING', 'MANAGER'],
    href: '/dashboard/marketing-team/clients'
  }];
}

/** Analyse complète d'une entreprise, limitée aux modules qu'elle utilise. */
export function analyze(input: IntelligenceInput): IntelligenceReport {
  const has = (key: ModuleKey) => input.modules.includes(key);
  const limits: string[] = [];
  const insights: Insight[] = [];
  let forecasts: DemandForecast[] = [];
  if (has('inventory')) insights.push(...stockInsights(input, limits), ...inventoryInsights(input));
  if (has('sales')) {
    const demand = demandForecasts(input, limits);
    forecasts = demand.forecasts;
    insights.push(...demand.insights, ...customerInsights(input));
  }
  if (has('production')) insights.push(...productionInsights(input));
  if (has('maintenance')) insights.push(...maintenanceInsights(input));
  if (has('quality')) insights.push(...qualityInsights(input));
  if (has('finance')) insights.push(...financeInsights(input));
  insights.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.title.localeCompare(b.title, 'fr'));
  return { generatedAt: input.now, insights, forecasts, limits };
}

export function insightsForRole(report: IntelligenceReport, role: Role) {
  return report.insights.filter((insight) => insight.audience.includes(role));
}

export const SEVERITY_LABELS: Record<InsightSeverity, string> = {
  critical: 'Critique',
  warning: 'À surveiller',
  info: 'Information'
};

export const CATEGORY_LABELS = (t: Vocabulary): Record<InsightCategory, string> => ({
  stock: 'Stocks',
  demand: 'Demande',
  production: capitalize(t.operations),
  maintenance: 'Maintenance',
  quality: 'Qualité',
  finance: 'Finance',
  sales: 'Commercial'
});

/** Utilisé pour les notifications : clé unique par situation et par jour. */
export function notificationKey(insight: Insight, userId: string, now: Date) {
  return `insight:${insight.key}:${new Date(now.getTime() - (now.getTime() % DAY_MS)).toISOString().slice(0, 10)}:${userId}`;
}
