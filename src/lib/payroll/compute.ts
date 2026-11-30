import { z } from 'zod';

/**
 * Paie RDC : paramètres modifiables par l'entreprise. Valeurs par défaut :
 * CNSS 5 % salarié et 13 % employeur (décret 18/041), INPP 3/2/1 % selon l'effectif,
 * ONEM 0,2 %, barème annuel progressif de l'IPR (3 %, 15 %, 30 %, 40 %) plafonné à
 * 30 % du revenu imposable. À vérifier avec votre conseiller : la législation évolue.
 */
export const payrollSettingsSchema = z.object({
  cnssEmployeeRate: z.coerce.number().min(0).max(50).default(5),
  cnssEmployerRate: z.coerce.number().min(0).max(50).default(13),
  /** null = taux légal selon l'effectif (3 % jusqu'à 50, 2 % jusqu'à 300, 1 % au-delà) */
  inppRate: z.coerce.number().min(0).max(10).nullable().default(null),
  onemRate: z.coerce.number().min(0).max(10).default(0.2),
  /** Barème annuel de l'IPR en francs congolais : [plafond de tranche (null = au-delà), taux %] */
  iprBrackets: z
    .array(z.tuple([z.number().positive().nullable(), z.number().min(0).max(100)]))
    .min(1)
    .default([
      [1_944_000, 3],
      [21_600_000, 15],
      [43_200_000, 30],
      [null, 40]
    ]),
  iprCapRate: z.coerce.number().min(0).max(100).default(30),
  /** Réduction de l'IPR par personne à charge (%), et nombre maximal de personnes retenues */
  iprDependentReduction: z.coerce.number().min(0).max(20).default(2),
  iprMaxDependents: z.coerce.number().int().min(0).max(20).default(9),
  /** Francs congolais pour une unité de la devise de paie (1 si la paie est en CDF) */
  cdfPerUnit: z.coerce.number().positive().default(1),
  /** Jours ouvrables par mois, pour la retenue sur absence non justifiée */
  workingDays: z.coerce.number().int().min(20).max(31).default(26),
  /** Heures normales par mois (45 h/semaine ≈ 195 h) et majoration des heures supplémentaires (%) */
  monthlyHours: z.coerce.number().min(100).max(260).default(195),
  overtimeRate: z.coerce.number().min(0).max(200).default(30),
  /** Validation des paramètres par le comptable de l'entreprise (nom et date) */
  validatedBy: z.string().trim().max(120).optional(),
  validatedAt: z.string().max(40).optional()
});
export type PayrollSettings = z.infer<typeof payrollSettingsSchema>;

export function readPayrollSettings(value: unknown): PayrollSettings {
  const parsed = payrollSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : payrollSettingsSchema.parse({});
}

export function inppRateFor(headcount: number, settings: PayrollSettings) {
  if (settings.inppRate !== null) return settings.inppRate;
  return headcount <= 50 ? 3 : headcount <= 300 ? 2 : 1;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** IPR annuel (en CDF) sur un revenu imposable annuel (en CDF). */
export function annualIpr(taxableCdf: number, dependents: number, settings: PayrollSettings) {
  let tax = 0;
  let floor = 0;
  for (const [ceiling, rate] of settings.iprBrackets) {
    const top = ceiling ?? Number.POSITIVE_INFINITY;
    if (taxableCdf > floor) tax += (Math.min(taxableCdf, top) - floor) * (rate / 100);
    if (taxableCdf <= top) break;
    floor = top;
  }
  const reduction = Math.min(Math.max(0, dependents), settings.iprMaxDependents) * (settings.iprDependentReduction / 100);
  tax *= Math.max(0, 1 - reduction);
  return Math.min(tax, taxableCdf * (settings.iprCapRate / 100));
}

export type PayslipInput = {
  baseSalary: number;
  allowances: number;
  nonTaxableAllowances: number;
  dependents: number;
  absenceDays: number;
  /** Heures supplémentaires du mois */
  overtimeHours?: number;
  /** Avances sur salaire à retenir ce mois */
  advances?: number;
  otherDeductions?: number;
};

/** Bulletin mensuel : brut, cotisations, IPR, net et charges patronales. */
export function computePayslip(input: PayslipInput, settings: PayrollSettings, headcount: number) {
  const absence = Math.min(Math.max(0, input.absenceDays), settings.workingDays);
  const earnedBase = round(input.baseSalary * (1 - absence / settings.workingDays));
  const absenceDeduction = round(input.baseSalary - earnedBase);
  const overtimeHours = Math.max(0, input.overtimeHours ?? 0);
  const overtimePay = round((input.baseSalary / settings.monthlyHours) * overtimeHours * (1 + settings.overtimeRate / 100));
  const contributory = round(earnedBase + input.allowances + overtimePay);
  const gross = round(contributory + input.nonTaxableAllowances);
  const cnssEmployee = round(contributory * (settings.cnssEmployeeRate / 100));
  const taxable = round(contributory - cnssEmployee);
  const ipr = round(annualIpr(taxable * 12 * settings.cdfPerUnit, input.dependents, settings) / 12 / settings.cdfPerUnit);
  const advances = round(Math.max(0, input.advances ?? 0));
  const otherDeductions = round((input.otherDeductions ?? 0) + advances);
  const net = round(gross - cnssEmployee - ipr - otherDeductions);
  const cnssEmployer = round(contributory * (settings.cnssEmployerRate / 100));
  const inpp = round(contributory * (inppRateFor(headcount, settings) / 100));
  const onem = round(contributory * (settings.onemRate / 100));
  return {
    gross,
    taxable,
    cnssEmployee,
    ipr,
    otherDeductions,
    net,
    employerCharges: round(cnssEmployer + inpp + onem),
    details: { baseSalary: input.baseSalary, absenceDays: absence, absenceDeduction, earnedBase, overtimeHours, overtimePay, advances, allowances: input.allowances, nonTaxableAllowances: input.nonTaxableAllowances, contributory, cnssEmployer, inpp, onem, dependents: input.dependents }
  };
}

/** Jours ouvrés (lundi–samedi) entre deux dates incluses. */
export function leaveDays(start: Date, end: Date) {
  if (end < start) return 0;
  let days = 0;
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  while (cursor.getTime() <= last) {
    if (cursor.getUTCDay() !== 0) days += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function periodBounds(period: string) {
  const [year, month] = period.split('-').map(Number);
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month, 1)) };
}
