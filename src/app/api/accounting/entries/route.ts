import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { isBalanced } from '@/lib/accounting/ledger';
import { isValidAccountCode } from '@/lib/accounting/plan';

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.'),
  journal: z.enum(['OD', 'AN', 'BQ', 'CA', 'VT', 'AC']).default('OD'),
  label: z.string().trim().min(2, 'Libellé requis.').max(200),
  reference: z.string().trim().max(60).optional(),
  lines: z
    .array(
      z.object({
        accountCode: z.string().trim().refine(isValidAccountCode, 'Numéro de compte invalide (classes 1 à 8).'),
        label: z.string().trim().max(200).optional(),
        debit: z.coerce.number().min(0).default(0),
        credit: z.coerce.number().min(0).default(0)
      })
    )
    .min(2, 'Une écriture a au moins deux lignes.')
    .max(50)
});

/** Écriture manuelle (opérations diverses, à-nouveaux, amortissements, inventaire…). */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'FINANCE'], { action: 'accounting.entries', anyModule: ['accounting'] });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Écriture invalide.' }, { status: 400 });
  const input = parsed.data;
  if (input.lines.some((line) => (line.debit > 0) === (line.credit > 0)))
    return NextResponse.json({ error: 'Chaque ligne porte soit un débit, soit un crédit.' }, { status: 400 });
  if (!isBalanced({ lines: input.lines.map((line) => ({ account: line.accountCode, debit: line.debit, credit: line.credit })) }))
    return NextResponse.json({ error: 'L’écriture n’est pas équilibrée : total débit ≠ total crédit.' }, { status: 400 });
  if (access.user.organization.lockedUntil && new Date(`${input.date}T12:00:00`) <= access.user.organization.lockedUntil)
    return NextResponse.json({ error: 'Cette date appartient à un exercice clôturé.' }, { status: 409 });
  const entry = await access.db.journalEntry.create({
    data: {
      date: new Date(`${input.date}T12:00:00`),
      journal: input.journal,
      label: input.label,
      reference: input.reference || null,
      createdById: access.user.id,
      lines: { create: input.lines.map((line) => ({ accountCode: line.accountCode, label: line.label || null, debit: line.debit, credit: line.credit })) }
    }
  });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'JOURNAL_ENTRY_CREATED', entity: 'JournalEntry', entityId: entry.id, afterData: { label: entry.label, journal: entry.journal } } });
  return NextResponse.json({ entry }, { status: 201 });
}
