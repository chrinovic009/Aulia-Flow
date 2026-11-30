-- Socle universel : registres sur mesure, factures de services, fournisseurs
-- et achats, nouveaux secteurs, intitulés de poste.

-- AlterEnum : nouveaux secteurs
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'HEALTH' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'EDUCATION' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'HOSPITALITY' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'REAL_ESTATE' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'TRANSPORT' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'NGO' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'FINANCIAL_SERVICES' BEFORE 'OTHER';
ALTER TYPE "Sector" ADD VALUE IF NOT EXISTS 'PUBLIC_SECTOR' BEFORE 'OTHER';

-- CreateEnum
CREATE TYPE "InvoiceKind" AS ENUM ('SHIPMENT', 'SERVICE');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- Intitulé de poste
ALTER TABLE "AppUser" ADD COLUMN "jobTitle" TEXT;

-- Factures sans bon de sortie
ALTER TABLE "Invoice" ALTER COLUMN "shipmentId" DROP NOT NULL;
ALTER TABLE "Invoice" ADD COLUMN "kind" "InvoiceKind" NOT NULL DEFAULT 'SHIPMENT';
ALTER TABLE "Invoice" ADD COLUMN "description" TEXT;
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_shipmentId_fkey";
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "InvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,3) NOT NULL,
    "unitPrice" DECIMAL(20,2) NOT NULL,
    "amount" DECIMAL(20,2) NOT NULL,

    CONSTRAINT "InvoiceLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InvoiceLine_invoiceId_idx" ON "InvoiceLine"("invoiceId");
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Fournisseurs
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "name" TEXT NOT NULL,
    "category" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "taxId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Supplier_organizationId_name_key" ON "Supplier"("organizationId", "name");
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Bons de commande
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "code" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'ORDERED',
    "orderedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "total" DECIMAL(20,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'CDF',
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PurchaseOrder_code_key" ON "PurchaseOrder"("code");
CREATE INDEX "PurchaseOrder_organizationId_status_orderedAt_idx" ON "PurchaseOrder"("organizationId", "status", "orderedAt");
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PurchaseOrderLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "materialId" TEXT,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,3) NOT NULL,
    "receivedQty" DECIMAL(20,3) NOT NULL DEFAULT 0,
    "unitPrice" DECIMAL(20,2) NOT NULL,

    CONSTRAINT "PurchaseOrderLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PurchaseOrderLine_orderId_idx" ON "PurchaseOrderLine"("orderId");
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Dépenses rattachées à un fournisseur ou à un bon de commande
ALTER TABLE "Expense" ADD COLUMN "supplierId" TEXT;
ALTER TABLE "Expense" ADD COLUMN "purchaseOrderId" TEXT;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Registres sur mesure
CREATE TABLE "RecordType" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT NOT NULL DEFAULT 'forms',
    "fields" JSONB NOT NULL,
    "viewRoles" "AppRole"[],
    "editRoles" "AppRole"[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecordType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RecordType_organizationId_slug_key" ON "RecordType"("organizationId", "slug");
ALTER TABLE "RecordType" ADD CONSTRAINT "RecordType_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "RecordEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "typeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecordEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RecordEntry_organizationId_typeId_createdAt_idx" ON "RecordEntry"("organizationId", "typeId", "createdAt");
ALTER TABLE "RecordEntry" ADD CONSTRAINT "RecordEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecordEntry" ADD CONSTRAINT "RecordEntry_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "RecordType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Les entreprises existantes reçoivent les registres sur mesure et les achats.
UPDATE "Organization" SET "modules" = array_append("modules", 'registers') WHERE NOT ('registers' = ANY("modules")) AND "isPlatform" = false;
UPDATE "Organization" SET "modules" = array_append("modules", 'purchasing') WHERE NOT ('purchasing' = ANY("modules")) AND "isPlatform" = false AND 'inventory' = ANY("modules");

-- Écritures idempotentes (mode hors ligne)
CREATE TABLE "IdempotentRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "key" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IdempotentRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IdempotentRequest_organizationId_key_key" ON "IdempotentRequest"("organizationId", "key");
CREATE INDEX "IdempotentRequest_createdAt_idx" ON "IdempotentRequest"("createdAt");
ALTER TABLE "IdempotentRequest" ADD CONSTRAINT "IdempotentRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
