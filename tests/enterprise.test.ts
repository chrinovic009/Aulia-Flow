import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { balanceSheet, buildJournal, generalLedger, incomeStatement, isBalanced, trialBalance, vatIncluded, vatReturn, type Sources } from '../src/lib/accounting/ledger';
import { accountLabel, expenseAccount, isValidAccountCode, treasuryAccount } from '../src/lib/accounting/plan';
import { annualIpr, computePayslip, inppRateFor, leaveDays, payrollSettingsSchema, readPayrollSettings } from '../src/lib/payroll/compute';
import { afterFailure, THROTTLE, throttleDecision } from '../src/lib/auth/throttle-rules';
import { scopeArgs } from '../src/lib/tenant-scope';
import { assignablePages, buildNavGroups, customRoleAllows, homeForCustomRole, rolesForPages, sanitizeCustomPages } from '../src/config/workspaces';
import { buildOrganizationProfile, SECTORS } from '../src/lib/organization/catalog';

const d = (s: string) => new Date(`${s}T10:00:00Z`);
const sources: Sources = {
  producesGoods: true,
  invoices: [
    { id: 'i1', invoiceNo: 'FAC-1', issuedAt: d('2026-11-02'), total: 1160, taxAmount: 160, kind: 'SHIPMENT', customer: 'Client A' },
    { id: 'i2', invoiceNo: 'FAC-2', issuedAt: d('2026-11-03'), total: 500, taxAmount: 0, kind: 'SERVICE', customer: 'Client B' }
  ],
  payments: [{ id: 'p1', receivedAt: d('2026-11-05'), amount: 1160, mode: 'MPESA', reference: 'R1', customer: 'Client A' }],
  expenses: [
    { id: 'e1', spentAt: d('2026-11-06'), amount: 116, taxAmount: 16, category: 'Carburant', description: 'Groupe électrogène' },
    { id: 'e2', spentAt: d('2026-11-08'), amount: 300, taxAmount: 0, category: 'Achats fournisseurs', description: 'Règlement', purchaseOrderCode: 'BC-1' }
  ],
  receipts: [{ id: 'r1', date: d('2026-11-07'), code: 'BC-1', supplier: 'Fournisseur', amount: 300, stockable: true }],
  payrolls: [{ id: 'pay1', period: '2026-11', validatedAt: d('2026-11-28'), paidAt: d('2026-11-30'), gross: 1000, employerCharges: 160, cnss: 180, ipr: 40, others: 32, net: 908 }],
  manual: [{ date: d('2026-11-01'), journal: 'OD', label: 'Apport en capital', source: 'manual:1', lines: [{ account: '521', debit: 5000, credit: 0 }, { account: '101', debit: 0, credit: 5000 }] }]
};

describe('comptabilité OHADA', () => {
  const journal = buildJournal(sources);

  it('produit des écritures équilibrées pour chaque pièce', () => {
    assert.equal(journal.length, 9);
    for (const entry of journal) assert.ok(isBalanced(entry), entry.label);
    assert.equal(journal[0].label, 'Apport en capital');
  });

  it('comptabilise ventes, TVA et services dans les bons comptes', () => {
    const sale = journal.find((e) => e.reference === 'FAC-1')!;
    assert.deepEqual(sale.lines.map((l) => [l.account, l.debit, l.credit]), [['411', 1160, 0], ['702', 0, 1000], ['4431', 0, 160]]);
    assert.equal(journal.find((e) => e.reference === 'FAC-2')!.lines[1].account, '706');
  });

  it('calcule balance, résultat et bilan équilibré', () => {
    const balances = trialBalance(journal);
    const totals = balances.reduce((s, b) => [s[0] + b.debit, s[1] + b.credit], [0, 0]);
    assert.equal(Math.round(totals[0] * 100), Math.round(totals[1] * 100));
    const income = incomeStatement(balances);
    assert.equal(income.totalProducts, 1500);
    assert.equal(income.totalCharges, 100 + 300 + 1000 + 160);
    assert.equal(income.result, 1500 - 1560);
    const sheet = balanceSheet(balances);
    assert.ok(sheet.balanced, `${sheet.totalAssets} ≠ ${sheet.totalLiabilities}`);
  });

  it('suit un compte au grand livre et déclare la TVA', () => {
    const clients = generalLedger(journal, '411');
    assert.equal(clients.at(-1)!.balance, 500);
    assert.deepEqual(vatReturn(journal), { taxableSales: 1500, collected: 160, deductible: 16, due: 144, credit: 0 });
    assert.equal(vatIncluded(1160, 16), 160);
  });

  it('reconnaît les comptes et les catégories de dépenses', () => {
    assert.equal(expenseAccount('Loyer du dépôt'), '622');
    assert.equal(expenseAccount('Électricité SNEL'), '605');
    assert.equal(expenseAccount('Divers'), '638');
    assert.equal(treasuryAccount('BANK_TRANSFER'), '521');
    assert.equal(accountLabel('4111'), 'Clients');
    assert.ok(isValidAccountCode('601') && !isValidAccountCode('9001') && !isValidAccountCode('6a'));
  });
});

describe('paie RDC', () => {
  const settings = readPayrollSettings(null);

  it('applique le barème progressif de l’IPR et son plafond', () => {
    assert.equal(annualIpr(1_000_000, 0, settings), 30_000);
    assert.equal(Math.round(annualIpr(3_944_000, 0, settings)), 58_320 + 300_000);
    assert.equal(Math.round(annualIpr(3_944_000, 2, settings)), Math.round((58_320 + 300_000) * 0.96));
    const capped = readPayrollSettings({ iprCapRate: 1 });
    assert.equal(annualIpr(3_944_000, 0, capped), 39_440);
  });

  it('calcule un bulletin : brut, CNSS, IPR, net et charges patronales', () => {
    const slip = computePayslip({ baseSalary: 500_000, allowances: 100_000, nonTaxableAllowances: 50_000, dependents: 0, absenceDays: 0 }, settings, 20);
    assert.equal(slip.gross, 650_000);
    assert.equal(slip.cnssEmployee, 30_000);
    assert.equal(slip.taxable, 570_000);
    assert.equal(slip.ipr, Math.round(annualIpr(570_000 * 12, 0, settings) / 12 * 100) / 100);
    assert.equal(slip.net, Math.round((650_000 - 30_000 - slip.ipr) * 100) / 100);
    assert.equal(slip.employerCharges, 600_000 * (0.13 + 0.03 + 0.002));
  });

  it('retient les absences et convertit une paie en dollars', () => {
    const slip = computePayslip({ baseSalary: 2600, allowances: 0, nonTaxableAllowances: 0, dependents: 0, absenceDays: 2 }, readPayrollSettings({ cdfPerUnit: 2800 }), 400);
    assert.equal(slip.details.absenceDeduction, 200);
    assert.equal(slip.gross, 2400);
    assert.equal(inppRateFor(400, settings), 1);
    assert.ok(slip.ipr > 0 && slip.ipr < slip.taxable * 0.3);
  });

  it('compte les jours de congé ouvrables', () => {
    assert.equal(leaveDays(d('2026-11-30'), d('2026-12-06')), 6);
    assert.ok(!payrollSettingsSchema.safeParse({ cnssEmployeeRate: 90 }).success);
  });
});

describe('connexion protégée', () => {
  it('bloque après trop d’échecs puis libère', () => {
    const now = new Date('2026-11-30T10:00:00Z');
    let state = null as ReturnType<typeof afterFailure> | null;
    for (let i = 0; i < THROTTLE.maxPerAccount; i += 1) state = afterFailure(state, now, THROTTLE.maxPerAccount);
    assert.ok(!throttleDecision(state, now).allowed);
    assert.ok(throttleDecision(state, new Date(now.getTime() + THROTTLE.lockMs + 1)).allowed);
    assert.equal(afterFailure(state, new Date(now.getTime() + THROTTLE.lockMs + 1), 5).failures, 1);
  });
});

describe('sites et rôles personnalisés', () => {
  it('limite un utilisateur de site à ses opérations', () => {
    const read = scopeArgs('Invoice', 'findMany', { where: { kind: 'SERVICE' } }, 'org', { siteId: 'pdv1' });
    assert.deepEqual(read?.where, { AND: [{ AND: [{ kind: 'SERVICE' }, { organizationId: 'org' }] }, { siteId: 'pdv1' }] });
    const created = scopeArgs('Payment', 'create', { data: { amount: 1 } }, 'org', { siteId: 'pdv1' });
    assert.deepEqual(created?.data, { amount: 1, organizationId: 'org', siteId: 'pdv1' });
    assert.deepEqual(scopeArgs('Customer', 'findMany', {}, 'org', { siteId: 'pdv1' })?.where, { organizationId: 'org' });
  });

  it('compose un rôle à partir de pages de plusieurs espaces', () => {
    const shop = buildOrganizationProfile({ id: 'o', name: 'Boutique', sector: 'TRADE', size: 'SME', modules: SECTORS.TRADE.modules, baseCurrency: 'USD', vocabulary: {} });
    const pages = sanitizeCustomPages(['/dashboard/finance-team/pos', '/dashboard/depot-team/stock', '/dashboard/admin/users', '/inconnu']);
    assert.deepEqual(pages, ['/dashboard/finance-team/pos', '/dashboard/depot-team/stock']);
    assert.deepEqual(rolesForPages(pages).sort(), ['DEPOT', 'FINANCE']);
    assert.ok(customRoleAllows('/dashboard/finance-team/pos', pages));
    assert.ok(customRoleAllows('/dashboard/depot-team/profile', pages));
    assert.ok(!customRoleAllows('/dashboard/finance-team/expenses', pages));
    assert.equal(homeForCustomRole(pages, shop), '/dashboard/finance-team/pos');
    assert.ok(!assignablePages(shop).some((page) => page.url.startsWith('/dashboard/admin')));
    const nav = buildNavGroups('FINANCE', shop, { customPages: pages });
    assert.deepEqual(nav.slice(0, 2).map((g) => g.items.map((i) => i.url)), [['/dashboard/finance-team/pos'], ['/dashboard/depot-team/stock']]);
  });
});
