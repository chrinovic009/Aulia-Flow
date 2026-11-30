import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { advanceEntry, cashDifferenceEntry, entry, isBalanced, payrollEntries } from '../src/lib/accounting/ledger';
import { computePayslip, readPayrollSettings } from '../src/lib/payroll/compute';
import { summarizeDay } from '../src/lib/pos/closing';
import { actionAllowed, sanitizeActions } from '../src/config/actions';

describe('caisse : avoirs et clôture', () => {
  it('passe un montant négatif de l’autre côté du compte', () => {
    const credit = entry(new Date(), 'VT', 'Avoir', 'invoice:x', [
      { account: '411', debit: -116, credit: 0 },
      { account: '701', debit: 0, credit: -100 },
      { account: '4431', debit: 0, credit: -16 }
    ]);
    assert.deepEqual(credit.lines.map((l) => [l.account, l.debit, l.credit]), [['411', 0, 116], ['701', 100, 0], ['4431', 16, 0]]);
    assert.ok(isBalanced(credit));
  });

  it('résume la journée et calcule l’écart de caisse', () => {
    const day = summarizeDay(
      [
        { amount: 100, mode: 'CASH', refund: false },
        { amount: 50, mode: 'MPESA', refund: false },
        { amount: 30, mode: 'CASH', refund: false },
        { amount: -30, mode: 'CASH', refund: true }
      ],
      95
    );
    assert.deepEqual(day, { byMode: { CASH: 100, MPESA: 50 }, tickets: 3, refunds: 1, total: 150, expectedCash: 100, difference: -5 });
  });

  it('comptabilise manquant et excédent de caisse', () => {
    const missing = cashDifferenceEntry({ id: 'c', date: new Date(), difference: -5, site: 'PDV' });
    assert.deepEqual(missing.lines.map((l) => [l.account, l.debit, l.credit]), [['658', 5, 0], ['571', 0, 5]]);
    const surplus = cashDifferenceEntry({ id: 'd', date: new Date(), difference: 2, site: 'PDV' });
    assert.deepEqual(surplus.lines.map((l) => [l.account, l.debit, l.credit]), [['571', 2, 0], ['758', 0, 2]]);
  });
});

describe('paie : heures supplémentaires et avances', () => {
  const settings = readPayrollSettings(null);

  it('paie les heures supplémentaires avec majoration', () => {
    const base = computePayslip({ baseSalary: 195_000, allowances: 0, nonTaxableAllowances: 0, dependents: 0, absenceDays: 0 }, settings, 10);
    const extra = computePayslip({ baseSalary: 195_000, allowances: 0, nonTaxableAllowances: 0, dependents: 0, absenceDays: 0, overtimeHours: 10 }, settings, 10);
    assert.equal(extra.details.overtimePay, 13_000);
    assert.equal(extra.gross, base.gross + 13_000);
  });

  it('retient les avances et les solde au compte 421', () => {
    const slip = computePayslip({ baseSalary: 500_000, allowances: 0, nonTaxableAllowances: 0, dependents: 0, absenceDays: 0, advances: 100_000 }, settings, 10);
    assert.equal(slip.otherDeductions, 100_000);
    assert.equal(slip.net, Math.round((500_000 - slip.cnssEmployee - slip.ipr - 100_000) * 100) / 100);
    const paid = advanceEntry({ id: 'a', paidAt: new Date(), amount: 100_000, employee: 'X' });
    assert.deepEqual(paid.lines.map((l) => [l.account, l.debit, l.credit]), [['421', 100_000, 0], ['571', 0, 100_000]]);
    const [run] = payrollEntries({ id: 'r', period: '2026-11', validatedAt: new Date(), gross: 500_000, employerCharges: 81_000, cnss: 90_000, ipr: slip.ipr, others: 16_000, advances: 100_000, net: slip.net });
    assert.ok(isBalanced(run));
    assert.ok(run.lines.some((l) => l.account === '421' && l.credit === 100_000));
  });
});

describe('rôles : actions sensibles', () => {
  it('autorise tout sans limitation, seulement les actions cochées sinon', () => {
    assert.ok(actionAllowed(null, 'pos.refund'));
    assert.ok(actionAllowed(['pos.sell'], 'pos.sell'));
    assert.ok(!actionAllowed(['pos.sell'], 'pos.refund'));
    assert.ok(actionAllowed(['pos.sell'], undefined));
    assert.deepEqual(sanitizeActions(['pos.sell', 'inconnue', 'pos.sell']), ['pos.sell']);
  });
});
