import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { computeLines, documentNumber, linesSchema } from '@/lib/billing/lines';

const ROLES = ['DG', 'FINANCE'] as const;
const MODULES = ['finance', 'sales'] as const;

const invoiceSchema = z
  .object({
    customerId: z.string().min(1).optional(),
    newCustomer: z
      .object({ name: z.string().trim().min(2, 'Nom du client trop court.').max(160), phone: z.string().trim().max(40).optional(), email: z.string().trim().max(160).optional() })
      .optional(),
    description: z.string().trim().max(300).optional(),
    dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    lines: linesSchema,
    applyVat: z.boolean().optional(),
    clientId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional()
  })
  .refine((value) => value.customerId || value.newCustomer, { message: 'Choisissez un client ou saisissez-en un nouveau.' });

/** Factures (de services comme de ventes) avec leur solde. */
export async function GET() {
  const access = await authorizeApi(ROLES, { anyModule: MODULES });
  if ('response' in access) return access.response;
  const invoices = await access.db.invoice.findMany({
    include: { customer: { select: { name: true } }, lines: true },
    orderBy: { issuedAt: 'desc' },
    take: 500
  });
  return NextResponse.json({ invoices }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Facture de services ou de prestations : sans bon de sortie ni stock. */
export async function POST(request: Request) {
  const access = await authorizeApi(ROLES, { action: 'invoices.create', anyModule: MODULES });
  if ('response' in access) return access.response;
  const parsed = invoiceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Facture invalide.' }, { status: 400 });
  const input = parsed.data;
  const { db, organization, user } = access;

  // Rejeu d'une saisie faite hors ligne : la facture existe déjà.
  if (input.clientId) {
    const existing = await db.invoice.findFirst({ where: { id: input.clientId } });
    if (existing) return NextResponse.json({ invoice: existing, replayed: true });
  }
  const { lines, total: net } = computeLines(input.lines);
  // TVA ajoutée aux prix hors taxes si l'entreprise y est assujettie.
  const org = await rootDb.organization.findUnique({ where: { id: organization.id }, select: { vatRegistered: true, vatRate: true } });
  const taxRate = input.applyVat && org?.vatRegistered ? Number(org.vatRate) : 0;
  const taxAmount = Math.round(net * taxRate) / 100;
  const total = Math.round((net + taxAmount) * 100) / 100;
  if (total <= 0) return NextResponse.json({ error: 'Le total de la facture doit être supérieur à zéro.' }, { status: 400 });

  const invoice = await db.$transaction(async (tx) => {
    let customerId = input.customerId;
    if (customerId) {
      const customer = await tx.customer.findFirst({ where: { id: customerId, active: true }, select: { id: true } });
      if (!customer) throw new Error('CLIENT_INCONNU');
    } else if (input.newCustomer) {
      const created = await tx.customer.create({
        data: { name: input.newCustomer.name, phone: input.newCustomer.phone || null, email: input.newCustomer.email || null, category: 'Client' }
      });
      customerId = created.id;
    }
    const created = await tx.invoice.create({
      data: {
        ...(input.clientId ? { id: input.clientId } : {}),
        invoiceNo: documentNumber('FAC'),
        kind: 'SERVICE',
        description: input.description || null,
        customerId: customerId!,
        subtotal: total,
        taxRate,
        taxAmount,
        currency: organization.currency,
        dueAt: input.dueAt ? new Date(`${input.dueAt}T00:00:00`) : null,
        createdById: user.id,
        lines: {
          create: lines.map((line) => ({
            description: line.description,
            productId: line.productId ?? null,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            amount: line.amount
          }))
        }
      },
      include: { lines: true }
    });
    await tx.auditLog.create({
      data: { actorId: user.id, action: 'SERVICE_INVOICE_CREATED', entity: 'Invoice', entityId: created.id, afterData: { invoiceNo: created.invoiceNo, total, currency: organization.currency } }
    });
    return created;
  }).catch((error: unknown) => (error instanceof Error && error.message === 'CLIENT_INCONNU' ? null : Promise.reject(error)));

  if (!invoice) return NextResponse.json({ error: 'Client introuvable.' }, { status: 404 });
  return NextResponse.json({ invoice }, { status: 201 });
}
