import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { withIdempotency } from '@/lib/idempotency';
import { authorizeApi, type AppRole } from '@/lib/auth/app-access';
import type { ModuleKey } from '@/lib/organization/catalog';
import { evaluateQuality, qualityParametersSchema } from '@/lib/quality';

type EntryName =
  | 'production-target'
  | 'team-shift'
  | 'cash-closure'
  | 'expense'
  | 'supply-request'
  | 'quality-check'
  | 'machine-downtime'
  | 'material-receipt'
  | 'fleet-vehicle'
  | 'depot-transfer'
  | 'tariff'
  | 'depot-loading'
  | 'depot-return'
  | 'depot-stock-entry'
  | 'inventory-count'
  | 'production-lot'
  | 'campaign'
  | 'manager-shipment-approval'
  | 'material'
  | 'customer-credit-limit';
const roleByEntry: Record<EntryName, AppRole> = {
  'production-target': 'MANAGER',
  'team-shift': 'MANAGER',
  'manager-shipment-approval': 'MANAGER',
  'cash-closure': 'FINANCE',
  expense: 'FINANCE',
  'customer-credit-limit': 'FINANCE',
  'production-lot': 'PRODUCTION',
  'supply-request': 'PRODUCTION',
  'quality-check': 'PRODUCTION',
  'machine-downtime': 'PRODUCTION',
  'material-receipt': 'LOGISTICS',
  'fleet-vehicle': 'LOGISTICS',
  'depot-transfer': 'LOGISTICS',
  material: 'MANAGER',
  tariff: 'MARKETING',
  campaign: 'MARKETING',
  'depot-loading': 'DEPOT',
  'depot-return': 'DEPOT',
  'depot-stock-entry': 'DEPOT',
  'inventory-count': 'DEPOT'
};
/** Module dont dépend chaque formulaire. */
const moduleByEntry: Partial<Record<EntryName, ModuleKey[]>> = {
  'production-target': ['production'],
  'production-lot': ['production'],
  'supply-request': ['production'],
  'quality-check': ['quality'],
  'machine-downtime': ['maintenance'],
  'team-shift': ['teams'],
  'cash-closure': ['finance'],
  expense: ['finance'],
  'customer-credit-limit': ['sales'],
  'manager-shipment-approval': ['sales'],
  'material-receipt': ['inventory'],
  'fleet-vehicle': ['logistics'],
  'depot-transfer': ['logistics'],
  tariff: ['sales'],
  campaign: ['marketing'],
  'depot-loading': ['sales', 'logistics'],
  'depot-return': ['consignment'],
  'depot-stock-entry': ['inventory'],
  'inventory-count': ['inventory'],
  material: ['inventory', 'production']
};
const str = z.string().trim();
const positiveInt = z.number().int().positive();
const positiveMoney = z.string().regex(/^\d+(\.\d{1,2})?$/);
const schemas: Record<EntryName, z.ZodTypeAny> = {
  'production-target': z.object({
    businessDate: z.string(),
    productId: str.min(1),
    quantity: positiveInt,
    lineName: str.max(80).optional(),
    shiftName: str.max(60).optional()
  }),
  'team-shift': z.object({
    name: str.min(1).max(80),
    lineName: str.max(80).optional(),
    startsAt: z.string(),
    endsAt: z.string(),
    employee: str.min(2).max(120),
    assignment: str.max(120).optional()
  }),
  'cash-closure': z.object({
    businessDate: z.string(),
    paymentMode: z.enum(['CASH', 'BANK_TRANSFER', 'MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY']),
    countedAmount: z.string().regex(/^\d+(\.\d{1,2})?$/),
    note: str.max(500).optional()
  }),
  expense: z.object({
    category: str.min(2).max(80),
    description: str.min(3).max(500),
    supplier: str.max(160).optional(),
    amount: positiveMoney,
    /** TVA récupérable comprise dans le montant */
    taxAmount: z.coerce.number().min(0).optional(),
    invoiceRef: str.max(100).optional(),
    spentAt: z.string()
  }).refine((v) => !v.taxAmount || v.taxAmount < Number(v.amount), { message: 'La TVA doit être inférieure au montant.' }),
  'supply-request': z.object({
    materialId: str.min(1),
    quantity: z.number().positive(),
    note: str.max(500).optional()
  }),
  'quality-check': z.object({
    subject: str.min(2).max(160),
    checkedAt: z.string().optional(),
    lotId: str.optional(),
    parameters: qualityParametersSchema,
    result: z.enum(['PENDING', 'CONFORMING', 'NON_CONFORMING']).optional(),
    note: str.max(500).optional()
  }),
  'machine-downtime': z.object({
    lineName: str.min(1).max(80),
    reason: str.min(2).max(200),
    startedAt: z.string(),
    endedAt: z.string().optional(),
    note: str.max(500).optional()
  }),
  'material-receipt': z.object({
    materialId: str.min(1),
    quantity: z.number().positive(),
    unitCostBase: positiveMoney,
    supplier: str.min(2).max(160),
    reference: str.max(120).optional()
  }),
  material: z.object({
    name: str.min(2).max(120),
    category: str.min(2).max(80),
    unit: str.min(1).max(30),
    minimumStock: z.number().min(0)
  }),
  'fleet-vehicle': z.object({
    plate: str.min(3).max(30),
    driverName: str.min(2).max(120),
    phone: str.max(40).optional()
  }),
  'depot-transfer': z.object({
    productId: str.min(1),
    quantity: positiveInt,
    fromLocation: str.min(2).max(120),
    toLocation: str.min(2).max(120),
    plannedAt: z.string()
  }),
  tariff: z.object({
    productId: str.min(1),
    containerMode: z.enum(['PURCHASE', 'REFILL']).default('PURCHASE'),
    customerType: str.min(2).max(80),
    unitPrice: positiveMoney,
    validFrom: z.string(),
    validUntil: z.string().optional(),
    customerId: str.optional()
  }),
  'depot-loading': z
    .object({
      shipmentId: str.min(1),
      vehicle: str.min(2).max(40),
      driver: str.min(2).max(120),
      items: z
        .array(z.object({ productId: str.min(1), loadedQty: z.number().int().min(0) }))
        .min(1),
      departureAt: z.string()
    })
    .refine((x) => x.items.some((item) => item.loadedQty > 0), {
      message: 'Saisissez au moins une quantité chargée.'
    }),
  'depot-return': z
    .object({
      customerId: str.min(1),
      containerProductId: str.min(1),
      reusableQty: z.number().int().min(0),
      damagedContainerQty: z.number().int().min(0),
      damagedProductId: str.optional(),
      damagedQty: z.number().int().min(0).optional(),
      reference: str.max(200).optional()
    })
    .refine((x) => x.reusableQty + x.damagedContainerQty > 0, { message: 'Saisissez au moins un contenant retourné.' })
    .refine((x) => !x.damagedQty || x.damagedQty === 0 || Boolean(x.damagedProductId), {
      message: 'Sélectionnez le produit concerné par la casse.'
    }),
  'depot-stock-entry': z
    .object({
        materialId: str.min(1),
      quantity: z.number().finite().positive(),
      unitCostBase: positiveMoney.optional(),
      location: str.max(120).optional(),
      note: str.max(500).optional()
    }),
  'inventory-count': z
    .object({
      kind: z.enum(['FINISHED_PRODUCT', 'RAW_MATERIAL']),
      productId: str.optional(),
      materialId: str.optional(),
      physicalQty: z.number().min(0),
      damagedQty: z.number().min(0).default(0),
      businessDate: z.string(),
      location: str.max(120).optional(),
      note: str.max(500).optional()
    })
    .superRefine((value, context) => {
      if (value.kind === 'FINISHED_PRODUCT' && (!value.productId || value.materialId))
        context.addIssue({
          code: 'custom',
          path: ['productId'],
          message: 'Sélectionnez uniquement un produit fini.'
        });
      if (value.kind === 'RAW_MATERIAL' && (!value.materialId || value.productId))
        context.addIssue({
          code: 'custom',
          path: ['materialId'],
          message: 'Sélectionnez uniquement un intrant.'
        });
    }),
  'production-lot': z
    .object({
      productId: str.min(1),
      lineName: str.min(1).max(80),
      shiftName: str.min(1).max(60),
      quantity: positiveInt,
      rejected: z.number().int().min(0).default(0),
      startedAt: z.string(),
      materialId: str.optional(),
      materialQuantity: z.number().min(0).optional(),
      materialId2: str.optional(),
      materialQuantity2: z.number().min(0).optional(),
      materialId3: str.optional(),
      materialQuantity3: z.number().min(0).optional()
    })
    .refine((x) => x.rejected <= x.quantity, {
      message: 'Les rebuts dépassent la quantité produite.'
    }),
  campaign: z.object({
    name: str.min(2).max(160),
    zone: str.max(120).optional(),
    startsAt: z.string(),
    endsAt: z.string().optional(),
    budget: z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/)
      .optional(),
    targetQty: z.number().int().min(0).optional()
  }),
  'customer-credit-limit': z.object({
    customerId: str.min(1),
    creditLimit: z.string().regex(/^\d+(\.\d{1,2})?$/)
  }),
  'manager-shipment-approval': z.object({ shipmentId: str.min(1), reason: str.min(5).max(500) })
};

/** Rejouer une saisie faite hors ligne (même `Idempotency-Key`) ne la crée pas deux fois. */
export async function POST(request: Request, context: { params: Promise<{ entry: string }> }) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, `entries:${(await context.params).entry}`, () => handleEntry(request, context));
}

async function handleEntry(request: Request, context: { params: Promise<{ entry: string }> }) {
  const { entry: rawEntry } = await context.params;
  if (!Object.hasOwn(roleByEntry, rawEntry))
    return NextResponse.json({ error: 'Formulaire inconnu.' }, { status: 404 });
  const entry = rawEntry as EntryName;
  const access = await authorizeApi([roleByEntry[entry]], { anyModule: moduleByEntry[entry] ?? [], action: entry === 'expense' ? 'expenses.create' : undefined });
  if ('response' in access) return access.response;
  const { db } = access;
  // Les emballages consignés ne sont suivis que si l'entreprise a activé ce module.
  const consignment = access.organization.modules.includes('consignment');
  const isReturnable = (product: { returnableContainer: boolean } | null | undefined) => Boolean(consignment && product?.returnableContainer);
  const parsed = schemas[entry].safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: 'Certains champs sont invalides ou manquants.', details: parsed.error.flatten() },
      { status: 400 }
    );
  const value = parsed.data as Record<string, string | number | undefined>;
  const userId = access.user.id;
  try {
    let result: unknown;
    switch (entry) {
      case 'production-lot': {
        const product = await db.product.findFirst({
          where: { id: value.productId as string, active: true }
        });
        if (!product) throw new Error('FORMAT_OU_DATE_INVALIDE');
        const consumptions = [1, 2, 3].map((slot) => ({
          materialId: value[slot === 1 ? 'materialId' : `materialId${slot}`] as string | undefined,
          quantity: value[slot === 1 ? 'materialQuantity' : `materialQuantity${slot}`] as number | undefined
        })).filter((item): item is { materialId: string; quantity: number } => Boolean(item.materialId && item.quantity && item.quantity > 0));
        if (new Set(consumptions.map((item) => item.materialId)).size !== consumptions.length) throw new Error('INTRANT_DUPLIQUE');
        result = await db.$transaction(async (tx) => {
          const goodQuantity = Number(value.quantity) - Number(value.rejected ?? 0);
          const is20L = isReturnable(product);
          if (is20L && goodQuantity > 0) {
            await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${product.id} FOR UPDATE`;
            const containers = await tx.stockMovement.aggregate({ where: { productId: product.id, kind: 'RETURNABLE_CONTAINER' }, _sum: { quantity: true } });
            if ((containers._sum.quantity?.toNumber() ?? 0) < goodQuantity) throw new Error('BONBONNES_VIDES_INSUFFISANTES');
          }
          for (const item of [...consumptions].sort((a, b) => a.materialId.localeCompare(b.materialId))) {
            await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${item.materialId} FOR UPDATE`;
            const material = await tx.material.findFirst({ where: { id: item.materialId, active: true }, select: { id: true } });
            if (!material) throw new Error('INTRANT_INTROUVABLE');
            const balance = await tx.stockMovement.aggregate({ where: { materialId: item.materialId }, _sum: { quantity: true } });
            if ((balance._sum.quantity?.toNumber() ?? 0) < item.quantity) throw new Error('STOCK_INTRANT_INSUFFISANT');
          }
          const startedAt = new Date(value.startedAt as string);
          const lotCode = `LOT-${startedAt.toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
          const lot = await tx.productionLot.create({
            data: {
              lotCode,
              productId: product.id,
              lineName: value.lineName as string,
              shiftName: value.shiftName as string,
              quantity: value.quantity as number,
              rejected: value.rejected as number,
              startedAt,
              createdById: userId
            }
          });
          if (is20L && goodQuantity > 0) await tx.stockMovement.create({ data: { kind: 'RETURNABLE_CONTAINER', productId: product.id, quantity: -goodQuantity, reference: lotCode, note: 'Emballages vides réutilisés pour le conditionnement', createdById: userId } });
          for (const item of consumptions) {
            await tx.productionConsumption.create({
              data: { lotId: lot.id, materialId: item.materialId, quantity: item.quantity }
            });
            await tx.stockMovement.create({
              data: {
                kind: 'RAW_MATERIAL',
                materialId: item.materialId,
                quantity: -item.quantity,
                reference: lotCode,
                note: 'Consommation déclarée du lot de production',
                createdById: userId
              }
            });
          }
          const depotUsers = await tx.appUser.findMany({ where: { role: 'DEPOT', active: true }, select: { id: true } });
          for (const depot of depotUsers) await tx.appNotification.create({ data: { userId: depot.id, eventKey: `production-lot:${lot.id}:${depot.id}`, title: 'Lot à réceptionner', body: `${lotCode}: ${lot.quantity} unités (${product.format}) attendent le comptage au dépôt.`, href: '/dashboard/depot-team/receipts' } });
          return lot;
        });
        break;
      }
      case 'production-target': {
        const date = new Date(`${value.businessDate}T00:00:00.000Z`);
        const product = await db.product.findFirst({
          where: { id: value.productId as string, active: true }
        });
        if (!product || Number.isNaN(date.getTime())) throw new Error('FORMAT_OU_DATE_INVALIDE');
        result = await db.productionTarget.create({
          data: {
            businessDate: date,
            productId: product.id,
            quantity: value.quantity as number,
            lineName: (value.lineName as string) || null,
            shiftName: (value.shiftName as string) || null,
            createdById: userId
          }
        });
        break;
      }
      case 'manager-shipment-approval': {
        result = await db.$transaction(async (tx) => {
          const shipmentId = value.shipmentId as string;
          await tx.$queryRaw`SELECT "id" FROM "Shipment" WHERE "id" = ${shipmentId} FOR UPDATE`;
          const shipment = await tx.shipment.findUnique({ where: { id: shipmentId }, include: { customer: true, invoice: true, items: true, preorder: true } });
          if (!shipment || shipment.departureAt || shipment.financeApproved || shipment.status !== 'PENDING_FINANCE' || !shipment.creditSale || !shipment.invoice) throw new Error('BON_NON_ELIGIBLE_DEROGATION');
          await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${shipment.customerId} FOR UPDATE`;
          const prior = await tx.invoice.findMany({ where: { customerId: shipment.customerId, OR: [{ shipmentId: null }, { shipmentId: { not: shipment.id } }] }, select: { subtotal: true, paidAmount: true } });
          const exposure = prior.reduce((total, invoice) => total.plus(invoice.subtotal.minus(invoice.paidAmount)), new Prisma.Decimal(0)).plus(shipment.invoice.subtotal);
          if (!exposure.greaterThan(shipment.customer.creditLimit)) throw new Error('DEROGATION_NON_NECESSAIRE');
          const updated = await tx.shipment.update({ where: { id: shipment.id }, data: { managerApprovedById: userId, managerApprovedAt: new Date(), financeApproved: true, financeApprovedById: null, financeApprovedAt: null, status: 'AUTHORIZED' } });
          if (shipment.preorder) await tx.preorder.update({ where: { id: shipment.preorder.id }, data: { status: 'AUTHORIZED' } });
          await tx.creditOverride.create({ data: { customerId: shipment.customerId, shipmentId: shipment.id, amount: shipment.invoice.subtotal, reason: value.reason as string, approvedById: userId } });
          await tx.auditLog.create({ data: { actorId: userId, action: 'MANAGER_CREDIT_EXCEPTION', entity: 'Shipment', entityId: shipment.id, afterData: { reason: value.reason, exposure: exposure.toString(), creditLimit: shipment.customer.creditLimit.toString() } } });
          const depots = await tx.appUser.findMany({ where: { role: 'DEPOT', active: true }, select: { id: true } });
          for (const depot of depots) await tx.appNotification.create({ data: { userId: depot.id, eventKey: `shipment-ready:${shipment.id}:${depot.id}`, title: 'Bon autorisé par le Manager', body: `${shipment.slipCode} est débloqué à titre exceptionnel.`, href: '/dashboard/depot-team/loading' } });
          return updated;
        });
        break;
      }
      case 'team-shift': {
        const startsAt = new Date(value.startsAt as string);
        const endsAt = new Date(value.endsAt as string);
        if (!(endsAt > startsAt)) throw new Error('HEURES_SHIFT_INVALIDES');
        result = await db.teamShift.create({
          data: {
            name: value.name as string,
            lineName: (value.lineName as string) || null,
            startsAt,
            endsAt,
            createdById: userId,
            attendance: {
              create: {
                employee: value.employee as string,
                assignment: (value.assignment as string) || 'Chef d’équipe',
                present: false
              }
            }
          }
        });
        break;
      }
      case 'cash-closure': {
        const date = new Date(`${value.businessDate}T00:00:00.000Z`);
        const next = new Date(date);
        next.setDate(next.getDate() + 1);
        const payments = await db.payment.aggregate({
          where: { receivedAt: { gte: date, lt: next }, mode: value.paymentMode as never },
          _sum: { amount: true }
        });
        const expected = payments._sum.amount?.toNumber() ?? 0;
        const counted = Number(value.countedAmount);
        result = await db.cashClosure.create({
          data: {
            businessDate: date,
            paymentMode: value.paymentMode as never,
            expectedAmount: expected,
            countedAmount: counted,
            variance: counted - expected,
            note: (value.note as string) || null,
            closedById: userId
          }
        });
        break;
      }
      case 'expense':
        result = await db.expense.create({
          data: {
            category: value.category as string,
            description: value.description as string,
            supplier: (value.supplier as string) || null,
            amount: value.amount as string,
            invoiceRef: (value.invoiceRef as string) || null,
            taxAmount: Number(value.taxAmount ?? 0),
            spentAt: new Date(value.spentAt as string),
            spentById: userId
          }
        });
        break;
      case 'supply-request': {
        const material = await db.material.findFirst({
          where: { id: value.materialId as string, active: true }
        });
        if (!material) throw new Error('INTRANT_INTROUVABLE');
        result = await db.supplyRequest.create({
          data: {
            materialId: material.id,
            quantity: value.quantity as number,
            note: (value.note as string) || null,
            requestedById: userId
          }
        });
        break;
      }
      case 'quality-check': {
        const input = parsed.data as { subject: string; checkedAt?: string; lotId?: string; parameters: z.infer<typeof qualityParametersSchema>; result?: 'PENDING' | 'CONFORMING' | 'NON_CONFORMING'; note?: string };
        if (input.lotId && !(await db.productionLot.findFirst({ where: { id: input.lotId }, select: { id: true } }))) throw new Error('LOT_INTROUVABLE');
        result = await db.qualityCheck.create({
          data: {
            subject: input.subject,
            checkedAt: input.checkedAt ? new Date(input.checkedAt) : new Date(),
            lotId: input.lotId ?? null,
            parameters: input.parameters,
            result: evaluateQuality(input.parameters, input.result),
            note: input.note || null,
            testedById: userId
          }
        });
        break;
      }
      case 'machine-downtime': {
        const start = new Date(value.startedAt as string);
        const end = value.endedAt ? new Date(value.endedAt as string) : null;
        if (end && end < start) throw new Error('HEURES_ARRET_INVALIDES');
        const durationMin = end ? Math.ceil((end.getTime() - start.getTime()) / 60000) : 0;
        result = await db.machineDowntime.create({
          data: {
            lineName: value.lineName as string,
            reason: value.reason as string,
            startedAt: start,
            endedAt: end,
            durationMin,
            note: (value.note as string) || null,
            reportedById: userId
          }
        });
        break;
      }
      case 'material-receipt': {
        result = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${value.materialId as string} FOR UPDATE`;
          const material = await tx.material.findFirst({
            where: { id: value.materialId as string, active: true }
          });
          if (!material) throw new Error('INTRANT_INTROUVABLE');
          return tx.stockMovement.create({
            data: {
              kind: 'RAW_MATERIAL',
              materialId: material.id,
              quantity: value.quantity as number,
              unitCostBase: value.unitCostBase as string,
              reference: (value.reference as string) || null,
              note: `Réception fournisseur: ${value.supplier}`,
              createdById: userId
            }
          });
        });
        break;
      }
      case 'material':
        result = await db.$transaction(async (tx) => {
          const material = await tx.material.create({
            data: {
              name: value.name as string,
              category: value.category as string,
              unit: value.unit as string,
              minimumStock: value.minimumStock as number
            }
          });
          await tx.auditLog.create({
            data: {
              actorId: userId,
              action: 'CREATE',
              entity: 'Material',
              entityId: material.id,
              afterData: { name: material.name, category: material.category, unit: material.unit }
            }
          });
          return material;
        });
        break;
      case 'fleet-vehicle':
        result = await db.fleetVehicle.create({
          data: {
            plate: (value.plate as string).toUpperCase(),
            driverName: value.driverName as string,
            phone: (value.phone as string) || null,
            createdById: userId
          }
        });
        break;
      case 'depot-transfer':
        result = await db.depotTransfer.create({
          data: {
            transferCode: `TR-${Date.now()}-${randomUUID().slice(0, 5).toUpperCase()}`,
            productId: value.productId as string,
            quantity: value.quantity as number,
            fromLocation: value.fromLocation as string,
            toLocation: value.toLocation as string,
            plannedAt: new Date(value.plannedAt as string),
            createdById: userId
          }
        });
        break;
      case 'tariff':
        result = await db.tariff.create({
          data: {
            productId: value.productId as string,
            containerMode: value.containerMode as string,
            customerType: String(value.customerType).toLocaleUpperCase('fr-FR') === 'TOUS' ? 'TOUS' : value.customerType as string,
            unitPrice: value.unitPrice as string,
            validFrom: new Date(value.validFrom as string),
            validUntil: value.validUntil ? new Date(`${value.validUntil as string}T23:59:59.999Z`) : null,
            customerId: (value.customerId as string) || null,
            createdById: userId,
            currency: 'CDF'
          }
        });
        break;
      case 'campaign':
        result = await db.campaign.create({
          data: {
            name: value.name as string,
            zone: (value.zone as string) || null,
            startsAt: new Date(value.startsAt as string),
            endsAt: value.endsAt ? new Date(value.endsAt as string) : null,
            budget: (value.budget as string) || '0',
            targetQty: (value.targetQty as number) ?? null,
            currency: 'CDF',
            createdById: userId
          }
        });
        break;
      case 'customer-credit-limit': {
        const customer = await db.customer.findFirst({
          where: { id: value.customerId as string, active: true }
        });
        if (!customer) throw new Error('CLIENT_INTROUVABLE');
        result = await db.customer.update({
          where: { id: customer.id },
          data: { creditLimit: value.creditLimit as string }
        });
        break;
      }
      case 'depot-loading': {
        const requestedItems = value.items as unknown as { productId: string; loadedQty: number }[];
        if (new Set(requestedItems.map((item) => item.productId)).size !== requestedItems.length)
          throw new Error('QUANTITE_CHARGEE_INVALIDE');
        const loadedShipment = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Shipment" WHERE "id" = ${value.shipmentId as string} FOR UPDATE`;
          const shipment = await tx.shipment.findUnique({
            where: { id: value.shipmentId as string },
            include: { items: true, preorder: true }
          });
          if (
            !shipment ||
            shipment.departureAt ||
            (!shipment.financeApproved && !shipment.managerApprovedById) ||
            !['AUTHORIZED', 'LOADING'].includes(shipment.status)
          )
            throw new Error('BON_NON_AUTORISE');
          if (requestedItems.length !== shipment.items.length || shipment.items.some((line) => !requestedItems.some((requestItem) => requestItem.productId === line.productId && requestItem.loadedQty === line.orderedQty))) throw new Error('CHARGEMENT_INCOMPLET');
          for (const requestItem of requestedItems) {
            const item = shipment.items.find((line) => line.productId === requestItem.productId);
            if (!item || requestItem.loadedQty > item.orderedQty)
              throw new Error('QUANTITE_CHARGEE_INVALIDE');
          }
          const costByProduct = new Map<string, Prisma.Decimal | null>();
          for (const requestItem of [...requestedItems].sort((a, b) =>
            a.productId.localeCompare(b.productId)
          )) {
            await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${requestItem.productId} FOR UPDATE`;
            const ledger = await tx.stockMovement.findMany({ where: { productId: requestItem.productId, kind: 'FINISHED_PRODUCT' }, select: { quantity: true, unitCostBase: true } });
            const stockQty = ledger.reduce((sum, movement) => sum + movement.quantity.toNumber(), 0);
            if (stockQty < requestItem.loadedQty)
              throw new Error('STOCK_PRODUIT_INSUFFISANT');
            const costsKnown = ledger.length > 0 && ledger.every((movement) => movement.unitCostBase !== null);
            const stockValue = costsKnown ? ledger.reduce((sum, movement) => sum.plus(movement.quantity.mul(movement.unitCostBase!)), new Prisma.Decimal(0)) : null;
            costByProduct.set(requestItem.productId, stockValue && stockQty > 0 ? stockValue.div(stockQty) : null);
            const product = await tx.product.findUnique({ where: { id: requestItem.productId }, select: { returnableContainer: true } });
            if (isReturnable(product)) {
              const containers = await tx.stockMovement.aggregate({ where: { productId: requestItem.productId, kind: 'RETURNABLE_CONTAINER' }, _sum: { quantity: true } });
              if ((containers._sum.quantity?.toNumber() ?? 0) < requestItem.loadedQty) throw new Error('BONBONNES_PLEINES_INSUFFISANTES');
            }
          }
          const claimed = await tx.shipment.updateMany({
            where: {
              id: shipment.id,
              departureAt: null,
              OR: [{ financeApproved: true }, { managerApprovedById: { not: null } }],
              status: { in: ['AUTHORIZED', 'LOADING'] }
            },
            data: {
              vehicle: value.vehicle as string,
              driver: value.driver as string,
              departureAt: new Date(value.departureAt as string),
              status: 'DELIVERED'
            }
          });
          if (claimed.count !== 1) throw new Error('BON_NON_AUTORISE');
          for (const requestItem of requestedItems) {
            const item = shipment.items.find((line) => line.productId === requestItem.productId)!;
            await tx.shipmentItem.update({
              where: { id: item.id },
              data: { loadedQty: requestItem.loadedQty, costBase: costByProduct.get(item.productId)?.mul(requestItem.loadedQty) ?? null }
            });
            if (requestItem.loadedQty > 0)
              await tx.stockMovement.create({
                data: {
                  kind: 'FINISHED_PRODUCT',
                  productId: item.productId,
                  quantity: -requestItem.loadedQty,
                  unitCostBase: costByProduct.get(item.productId),
                  reference: shipment.slipCode,
                  location: 'Sortie',
                  note: `Chargé pour ${shipment.customerId}`,
                  createdById: userId
                }
              });
            const shippedProduct = await tx.product.findUnique({ where: { id: item.productId }, select: { returnableContainer: true } });
            if (requestItem.loadedQty > 0 && isReturnable(shippedProduct)) {
              await tx.stockMovement.create({ data: { kind: 'RETURNABLE_CONTAINER', productId: item.productId, quantity: -requestItem.loadedQty, reference: shipment.slipCode, note: 'Emballages pleins sortis en livraison', createdById: userId } });
              if (item.containerMode !== 'REFILL') {
                await tx.consignmentFlow.create({ data: { customerId: shipment.customerId, containerProductId: item.productId, quantity: -requestItem.loadedQty, condition: 'REUSABLE', reference: shipment.slipCode, recordedById: userId, note: 'Consignes confiées au client à la livraison' } });
              }
            }
          }
          if (shipment.preorder) await tx.preorder.update({ where: { id: shipment.preorder.id }, data: { status: 'DELIVERED' } });
          const reviewers = await tx.appUser.findMany({ where: { role: { in: ['MANAGER', 'DG'] }, active: true }, select: { id: true, role: true } });
          for (const reviewer of reviewers) await tx.appNotification.create({ data: { userId: reviewer.id, eventKey: `shipment-departed:${shipment.id}:${reviewer.id}`, title: 'Expédition partie', body: `${shipment.slipCode} est parti à ${new Date(value.departureAt as string).toLocaleString('fr-FR')}.`, href: reviewer.role === 'DG' ? '/dashboard/logistics' : '/dashboard/manager/approvals' } });
          return { id: shipment.id, slipCode: shipment.slipCode };
        });
        result = loadedShipment;
        break;
      }
      case 'depot-return': {
        const customer = await db.customer.findFirst({
          where: { id: value.customerId as string, active: true }
        });
        if (!customer) throw new Error('CLIENT_INTROUVABLE');
        result = await db.$transaction(async (tx) => {
          const containerProductId = value.containerProductId as string;
          await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${containerProductId} FOR UPDATE`;
          const containerProduct = await tx.product.findFirst({ where: { id: containerProductId, active: true }, select: { id: true, returnableContainer: true } });
          if (!containerProduct || !isReturnable(containerProduct)) throw new Error('FORMAT_BONBONNE_INVALIDE');
          const reusableQty = Number(value.reusableQty);
          const damagedContainerQty = Number(value.damagedContainerQty);
          const damagedQty = value.damagedQty as number;
          const damagedProductId = value.damagedProductId as string | undefined;
          if (damagedQty > 0 && damagedProductId) {
            await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${damagedProductId} FOR UPDATE`;
            const available = await tx.stockMovement.aggregate({
              where: { productId: damagedProductId, kind: 'FINISHED_PRODUCT' },
              _sum: { quantity: true }
            });
            if ((available._sum.quantity?.toNumber() ?? 0) < damagedQty)
              throw new Error('STOCK_PRODUIT_INSUFFISANT');
          }
          const reference = (value.reference as string) || `RET-${Date.now()}`;
          const flow = reusableQty > 0 ? await tx.consignmentFlow.create({ data: { customerId: customer.id, containerProductId, quantity: reusableQty, condition: 'REUSABLE', reference, recordedById: userId } }) : null;
          if (damagedContainerQty > 0) await tx.consignmentFlow.create({ data: { customerId: customer.id, containerProductId, quantity: damagedContainerQty, condition: 'DAMAGED', reference, recordedById: userId, note: 'Emballages consignés endommagés à la réception' } });
          if (reusableQty > 0) await tx.stockMovement.create({ data: { kind: 'RETURNABLE_CONTAINER', productId: containerProductId, quantity: reusableQty, reference, note: 'Retour d’emballages vides réutilisables', createdById: userId } });
          if (damagedQty > 0 && damagedProductId)
            await tx.stockMovement.create({
              data: {
                kind: 'FINISHED_PRODUCT',
                productId: damagedProductId,
                quantity: -damagedQty,
                reference,
                note: 'Casse déclarée au dépôt',
                createdById: userId
              }
            });
          return { id: flow?.id ?? reference, reference, reusableQty, damagedContainerQty };
        });
        break;
      }
      case 'inventory-count': {
        const date = new Date(`${value.businessDate}T00:00:00.000Z`);
        const next = new Date(date);
        next.setDate(next.getDate() + 1);
        const kind = value.kind as 'FINISHED_PRODUCT' | 'RAW_MATERIAL';
        const where = {
          kind,
          ...(kind === 'FINISHED_PRODUCT'
            ? { productId: value.productId as string }
            : { materialId: value.materialId as string })
        };
        if (kind === 'FINISHED_PRODUCT' ? !value.productId : !value.materialId)
          throw new Error('REFERENCE_STOCK_REQUISE');
        result = await db.$transaction(async (tx) => {
          if (kind === 'FINISHED_PRODUCT') {
            await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${value.productId as string} FOR UPDATE`;
            if (
              !(await tx.product.findFirst({
                where: { id: value.productId as string, active: true },
                select: { id: true }
              }))
            )
              throw new Error('REFERENCE_STOCK_INTROUVABLE');
          } else {
            await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${value.materialId as string} FOR UPDATE`;
            if (
              !(await tx.material.findFirst({
                where: { id: value.materialId as string, active: true },
                select: { id: true }
              }))
            )
              throw new Error('REFERENCE_STOCK_INTROUVABLE');
          }
          const [before, dayMovements, current, currentMovements] = await Promise.all([
            tx.stockMovement.aggregate({
              where: { ...where, createdAt: { lt: date } },
              _sum: { quantity: true }
            }),
            tx.stockMovement.findMany({
              where: { ...where, createdAt: { gte: date, lt: next } },
              select: { quantity: true }
            }),
            tx.stockMovement.aggregate({ where, _sum: { quantity: true } }),
            tx.stockMovement.findMany({ where, select: { quantity: true, unitCostBase: true } })
          ]);
          const openingQty = before._sum.quantity?.toNumber() ?? 0;
          const receivedQty = dayMovements.reduce(
            (sum, item) => sum + Math.max(0, item.quantity.toNumber()),
            0
          );
          const dispatchedQty = dayMovements.reduce(
            (sum, item) => sum + Math.max(0, -item.quantity.toNumber()),
            0
          );
          const damagedQty = value.damagedQty as number;
          const currentQty = current._sum.quantity?.toNumber() ?? 0;
          const knownCost = currentMovements.length > 0 && currentMovements.every((movement) => movement.unitCostBase !== null);
          const stockValue = knownCost ? currentMovements.reduce((sum, movement) => sum.plus(movement.quantity.mul(movement.unitCostBase!)), new Prisma.Decimal(0)) : null;
          const unitCostBase = stockValue && currentQty > 0 ? stockValue.div(currentQty) : null;
          const physicalQty = value.physicalQty as number;
          if (damagedQty > Math.max(0, currentQty)) throw new Error('STOCK_PRODUIT_INSUFFISANT');
          const theoreticalQty = currentQty - damagedQty;
          const variance = physicalQty - theoreticalQty;
          const count = await tx.inventoryCount.create({
            data: {
              ...where,
              businessDate: date,
              openingQty,
              receivedQty,
              dispatchedQty,
              damagedQty,
              theoreticalQty,
              physicalQty,
              variance,
              note: (value.note as string) || null,
              countedById: userId
            }
          });
          const movementItem =
            kind === 'FINISHED_PRODUCT'
              ? { productId: value.productId as string }
              : { materialId: value.materialId as string };
          const note = value.note as string | undefined;
          if (damagedQty > 0)
            await tx.stockMovement.create({
              data: {
                kind,
                ...movementItem,
                quantity: -damagedQty,
                unitCostBase,
                reference: count.id,
                location: (value.location as string) || null,
                note: `Casse déclarée lors de l’inventaire dépôt${note ? ` — ${note}` : ''}`,
                createdById: userId
              }
            });
          if (variance !== 0)
            await tx.stockMovement.create({
              data: {
                kind,
                ...movementItem,
                quantity: variance,
                unitCostBase,
                reference: count.id,
                location: (value.location as string) || null,
                note: `Ajustement après comptage physique dépôt${note ? ` — ${note}` : ''}`,
                createdById: userId
              }
            });
          return count;
        });
        break;
      }
      case 'depot-stock-entry': {
        const materialId = value.materialId as string | undefined;
        result = await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${materialId!} FOR UPDATE`;
            if (!(await tx.material.findFirst({ where: { id: materialId!, active: true }, select: { id: true } })))
              throw new Error('REFERENCE_STOCK_INTROUVABLE');
          const movement = await tx.stockMovement.create({
            data: {
                kind: 'RAW_MATERIAL',
                materialId,
              quantity: value.quantity as number,
              unitCostBase: (value.unitCostBase as string | undefined) ?? null,
              reference: `DEPOT-${randomUUID()}`,
              location: (value.location as string | undefined) || null,
              note: (value.note as string | undefined) || 'Entrée de stock enregistrée au dépôt',
              createdById: userId
            }
          });
          await tx.auditLog.create({
            data: {
              actorId: userId,
              action: 'CREATE',
              entity: 'StockMovement',
              entityId: movement.id,
              afterData: {
                  kind: 'RAW_MATERIAL',
                  productId: null,
                materialId: materialId ?? null,
                quantity: String(value.quantity),
                unitCostBase: (value.unitCostBase as string | undefined) ?? null,
                location: (value.location as string | undefined) ?? null
              }
            }
          });
          return movement;
        });
        break;
      }
    }
    if (entry !== 'material' && entry !== 'depot-stock-entry')
      await db.auditLog.create({
        data: {
          actorId: userId,
          action: 'CREATE',
          entity: entry,
          entityId: (result as { id?: string } | null)?.id ?? entry,
          afterData: { form: entry }
        }
      });
    return NextResponse.json({ ok: true, result }, { status: 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const prismaCode =
      error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    const status =
      reason === 'CLIENT_INTROUVABLE' ||
      reason === 'INTRANT_INTROUVABLE' ||
      reason === 'REFERENCE_STOCK_INTROUVABLE' ||
      reason === 'LOT_INTROUVABLE'
        ? 404
        : reason === 'BON_NON_AUTORISE'
          ? 403
          : prismaCode === 'P2002' || reason === 'STOCK_PRODUIT_INSUFFISANT' || reason === 'BONBONNES_VIDES_INSUFFISANTES' || reason === 'BONBONNES_PLEINES_INSUFFISANTES'
            ? 409
            : reason === 'FORMAT_OU_DATE_INVALIDE' ||
                reason === 'HEURES_SHIFT_INVALIDES' ||
                reason === 'HEURES_ARRET_INVALIDES' ||
                reason === 'QUANTITE_CHARGEE_INVALIDE' ||
                reason === 'REFERENCE_STOCK_REQUISE' || reason === 'FORMAT_BONBONNE_INVALIDE' || reason === 'CHARGEMENT_INCOMPLET'
              ? 400
              : 400;
    const message =
      prismaCode === 'P2002'
        ? 'Cette valeur existe déjà.'
        : reason === 'STOCK_PRODUIT_INSUFFISANT'
          ? 'Le stock disponible est insuffisant pour cette opération.'
          : reason === 'BONBONNES_VIDES_INSUFFISANTES'
            ? 'Le stock d’emballages vides réutilisables est insuffisant.'
            : reason === 'BONBONNES_PLEINES_INSUFFISANTES'
              ? 'Le stock de contenants disponibles est insuffisant pour ce chargement.'
              : reason === 'FORMAT_BONBONNE_INVALIDE'
                ? 'La référence sélectionnée n’est pas marquée comme emballage consigné dans le catalogue.'
                : reason === 'CHARGEMENT_INCOMPLET'
                  ? 'Le chargement doit contenir toutes les lignes du bon aux quantités commandées.'
          : reason === 'REFERENCE_STOCK_INTROUVABLE'
            ? 'Cette référence est absente ou archivée dans le catalogue.'
          : reason === 'LOT_INTROUVABLE'
            ? 'Le lot indiqué est introuvable.'
            : reason || 'La saisie n’a pas pu être enregistrée.';
    return NextResponse.json({ error: message }, { status });
  }
}
