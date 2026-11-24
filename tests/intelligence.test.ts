import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, daysOfCover, insightsForRole, notificationKey, type IntelligenceInput } from '../src/lib/intelligence/engine';
import { bucketSeries, holtForecast, median, zScore } from '../src/lib/intelligence/stats';
import { MODULE_KEYS, resolveVocabulary } from '../src/lib/organization/catalog';

const now = new Date('2026-11-24T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

function input(overrides: Partial<IntelligenceInput> = {}): IntelligenceInput {
  return {
    now,
    modules: [...MODULE_KEYS],
    vocabulary: resolveVocabulary('MANUFACTURING', {}),
    currency: 'CDF',
    stockItems: [],
    deliveries: [],
    lots: [],
    downtimes: [],
    qualityChecks: [],
    openInvoices: [],
    customers: [],
    cashClosures: [],
    inventoryCounts: [],
    expenses: [],
    ...overrides
  };
}
const dailyOutflows = (perDay: number, days = 28) => Array.from({ length: days }, (_, day) => ({ date: daysAgo(day + 0.5), quantity: perDay }));

describe('statistiques', () => {
  it('prolonge une tendance linéaire', () => {
    const forecast = holtForecast([10, 20, 30, 40, 50], 2, 0.8, 0.8);
    assert.ok(forecast[0] > 50 && forecast[1] > forecast[0]);
  });
  it('ne prévoit jamais de quantités négatives', () => {
    assert.ok(holtForecast([50, 30, 10, 2], 4).every((value) => value >= 0));
  });
  it('regroupe par semaine, de la plus ancienne à la plus récente', () => {
    const series = bucketSeries([{ date: daysAgo(1), value: 5 }, { date: daysAgo(8), value: 3 }, { date: daysAgo(100), value: 9 }], now, 3, 7);
    assert.deepEqual(series, [0, 3, 5]);
  });
  it('calcule médiane et z-score', () => {
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(zScore(10, [5, 5, 5]), 0);
    assert.ok(zScore(20, [10, 11, 9, 10]) > 2);
  });
  it('estime les jours de couverture', () => {
    assert.equal(daysOfCover(100, 10), 10);
    assert.equal(daysOfCover(100, 0), null);
  });
});

describe('alertes de stock', () => {
  it('annonce une rupture probable et propose une quantité', () => {
    const report = analyze(input({ stockItems: [{ id: 'p1', kind: 'product', name: 'Eau 1,5 L', unit: 'carton', minimum: 0, quantity: 20, outflows: dailyOutflows(10) }] }));
    const alert = report.insights.find((item) => item.key === 'stock-cover:product:p1');
    assert.equal(alert?.severity, 'critical');
    assert.match(alert?.recommendation ?? '', /120 carton/);
  });
  it('signale un passage sous le seuil sans consommation connue', () => {
    const report = analyze(input({ stockItems: [{ id: 'm1', kind: 'material', name: 'Gasoil', unit: 'L', minimum: 500, quantity: 300, outflows: [] }] }));
    assert.equal(report.insights[0]?.key, 'stock-min:material:m1');
    assert.ok(report.limits.length > 0);
  });
  it('reste silencieux quand le stock est confortable', () => {
    const report = analyze(input({ stockItems: [{ id: 'p1', kind: 'product', name: 'Sac 50 kg', unit: 'sac', minimum: 10, quantity: 1000, outflows: dailyOutflows(5) }] }));
    assert.equal(report.insights.length, 0);
  });
  it('ignore les stocks si le module est inactif', () => {
    const report = analyze(input({ modules: ['finance'], stockItems: [{ id: 'p1', kind: 'product', name: 'X', unit: 'u', minimum: 10, quantity: 0, outflows: dailyOutflows(1) }] }));
    assert.equal(report.insights.length, 0);
  });
});

describe('prévision de la demande', () => {
  it('détecte une demande en hausse et la compare au stock', () => {
    const deliveries = Array.from({ length: 8 }, (_, week) => ({ productId: 'p1', productName: 'Ciment', unit: 'sac', date: daysAgo((7 - week) * 7 + 1), quantity: 100 + week * 40 }));
    const report = analyze(input({ deliveries, stockItems: [{ id: 'p1', kind: 'product', name: 'Ciment', unit: 'sac', minimum: 0, quantity: 200, outflows: dailyOutflows(1) }] }));
    const forecast = report.forecasts[0];
    assert.equal(forecast.productId, 'p1');
    assert.ok((forecast.trendPct ?? 0) > 0);
    assert.ok(report.insights.some((item) => item.key === 'demand-cover:p1'));
  });
  it('n’invente pas de prévision sans historique suffisant', () => {
    const report = analyze(input({ deliveries: [{ productId: 'p1', productName: 'X', unit: 'u', date: daysAgo(2), quantity: 5 }] }));
    assert.equal(report.forecasts.length, 0);
    assert.ok(report.limits.some((limit) => /4 semaines/.test(limit)));
  });
});

describe('anomalies d’exploitation', () => {
  it('détecte des rebuts anormaux sur une ligne', () => {
    const lots = [
      ...Array.from({ length: 20 }, (_, i) => ({ line: 'L1', date: daysAgo(10 + i), quantity: 1000, rejected: 10 })),
      ...Array.from({ length: 5 }, (_, i) => ({ line: 'L1', date: daysAgo(1 + i), quantity: 1000, rejected: 120 }))
    ];
    const alert = analyze(input({ lots })).insights.find((item) => item.category === 'production');
    assert.equal(alert?.severity, 'critical');
  });
  it('repère une panne récurrente', () => {
    const downtimes = [1, 3, 5].map((day) => ({ line: 'Concasseur', reason: 'Courroie cassée', startedAt: daysAgo(day), durationMin: 30 }));
    assert.ok(analyze(input({ downtimes })).insights.some((item) => item.key.startsWith('downtime-recurring')));
  });
  it('remonte les contrôles qualité non conformes', () => {
    const qualityChecks = [{ checkedAt: daysAgo(1), subject: 'Eau traitée', result: 'NON_CONFORMING' as const }, { checkedAt: daysAgo(2), subject: 'Eau traitée', result: 'CONFORMING' as const }];
    assert.equal(analyze(input({ qualityChecks })).insights[0]?.category, 'quality');
  });
});

describe('finance et clients', () => {
  it('signale les créances échues et les dépassements de plafond', () => {
    const report = analyze(input({
      openInvoices: [{ customerId: 'c1', customerName: 'Grossiste A', balance: 500_000, dueAt: daysAgo(45) }],
      customers: [{ id: 'c1', name: 'Grossiste A', creditLimit: 100_000, outstanding: 500_000, orderDates: [] }]
    }));
    assert.equal(report.insights.find((item) => item.key === 'receivables-overdue')?.severity, 'critical');
    assert.ok(report.insights.some((item) => item.key === 'credit-over-limit'));
  });
  it('repère un client régulier qui décroche', () => {
    const orderDates = [70, 63, 56, 49, 42].map(daysAgo);
    const report = analyze(input({ customers: [{ id: 'c1', name: 'Boutique B', creditLimit: 0, outstanding: 0, orderDates }] }));
    assert.ok(report.insights.some((item) => item.key === 'customers-drifting'));
  });
  it('adresse chaque alerte aux bons rôles', () => {
    const report = analyze(input({ openInvoices: [{ customerId: 'c1', customerName: 'A', balance: 10, dueAt: daysAgo(3) }] }));
    assert.equal(insightsForRole(report, 'FINANCE').length, 1);
    assert.equal(insightsForRole(report, 'DEPOT').length, 0);
  });
  it('produit une clé de notification stable par jour', () => {
    const [insight] = analyze(input({ openInvoices: [{ customerId: 'c1', customerName: 'A', balance: 10, dueAt: daysAgo(3) }] })).insights;
    assert.equal(notificationKey(insight, 'u1', now), notificationKey(insight, 'u1', new Date('2026-11-24T18:00:00Z')));
  });
});
