import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max).optional();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.');

export const HR_ROLES = ['DG', 'MANAGER', 'FINANCE'] as const;
export const PAYROLL_ROLES = ['DG', 'FINANCE'] as const;

export const employeeSchema = z.object({
  matricule: z.string().trim().min(1, 'Matricule requis.').max(30),
  fullName: z.string().trim().min(2, 'Nom trop court.').max(120),
  jobTitle: text(80),
  department: text(80),
  siteId: z.string().min(1).nullable().optional(),
  hireDate: day,
  contractType: z.enum(['CDI', 'CDD', 'Journalier', 'Stage', 'Consultant']).default('CDI'),
  baseSalary: z.coerce.number().min(0),
  allowances: z.coerce.number().min(0).default(0),
  nonTaxableAllowances: z.coerce.number().min(0).default(0),
  dependents: z.coerce.number().int().min(0).max(30).default(0),
  cnssNumber: text(40),
  phone: text(40),
  paymentMethod: text(60),
  annualLeaveDays: z.coerce.number().min(0).max(60).default(12),
  active: z.boolean().optional()
});

export const timeSchema = z.object({
  date: day,
  records: z
    .array(
      z.object({
        employeeId: z.string().min(1),
        status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HOLIDAY']),
        hours: z.coerce.number().min(0).max(24).optional(),
        overtimeHours: z.coerce.number().min(0).max(16).optional(),
        note: text(200)
      })
    )
    .min(1)
    .max(2000)
});

export const leaveSchema = z
  .object({ employeeId: z.string().min(1), kind: z.string().trim().min(2).max(60).default('Congé annuel'), startDate: day, endDate: day, reason: text(300) })
  .refine((value) => value.endDate >= value.startDate, { message: 'La fin du congé précède son début.' });

export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Période invalide (AAAA-MM).');

/** Données Prisma d'un employé (texte vide → null). */
export function employeeData(input: Partial<z.infer<typeof employeeSchema>>) {
  const blank = (value: string | undefined) => (value === undefined ? undefined : value || null);
  return {
    ...(input.matricule !== undefined ? { matricule: input.matricule } : {}),
    ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
    ...(input.hireDate !== undefined ? { hireDate: new Date(`${input.hireDate}T00:00:00Z`) } : {}),
    ...(input.contractType !== undefined ? { contractType: input.contractType } : {}),
    ...(input.baseSalary !== undefined ? { baseSalary: input.baseSalary } : {}),
    ...(input.allowances !== undefined ? { allowances: input.allowances } : {}),
    ...(input.nonTaxableAllowances !== undefined ? { nonTaxableAllowances: input.nonTaxableAllowances } : {}),
    ...(input.dependents !== undefined ? { dependents: input.dependents } : {}),
    ...(input.annualLeaveDays !== undefined ? { annualLeaveDays: input.annualLeaveDays } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    ...(input.siteId !== undefined ? { siteId: input.siteId } : {}),
    jobTitle: blank(input.jobTitle),
    department: blank(input.department),
    cnssNumber: blank(input.cnssNumber),
    phone: blank(input.phone),
    paymentMethod: blank(input.paymentMethod)
  };
}

export const advanceSchema = z.object({
  employeeId: z.string().min(1, 'Choisissez un employé.'),
  amount: z.coerce.number().positive('Montant invalide.'),
  deductPeriod: periodSchema,
  reason: text(200)
});
