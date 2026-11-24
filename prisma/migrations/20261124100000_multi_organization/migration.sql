-- Aulia Flow devient multi-entreprises et multi-secteurs.
-- Toutes les données existantes sont rattachées à une première entreprise,
-- « Entreprise principale », que son DG pourra renommer dans les paramètres.

-- Nouvelles devises (utilisables à partir de la migration suivante)
ALTER TYPE "Currency" ADD VALUE IF NOT EXISTS 'USD';
ALTER TYPE "Currency" ADD VALUE IF NOT EXISTS 'EUR';
ALTER TYPE "Currency" ADD VALUE IF NOT EXISTS 'XAF';
ALTER TYPE "Currency" ADD VALUE IF NOT EXISTS 'ZAR';

-- CreateEnum
CREATE TYPE "Sector" AS ENUM ('MANUFACTURING', 'MINING', 'TRADE', 'DISTRIBUTION', 'AGRICULTURE', 'CONSTRUCTION', 'SERVICES', 'OTHER');

-- CreateEnum
CREATE TYPE "OrganizationSize" AS ENUM ('MICRO', 'SME', 'MID', 'LARGE');

-- CreateEnum
CREATE TYPE "QualityResult" AS ENUM ('PENDING', 'CONFORMING', 'NON_CONFORMING');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sector" "Sector" NOT NULL DEFAULT 'OTHER',
    "size" "OrganizationSize" NOT NULL DEFAULT 'SME',
    "modules" TEXT[],
    "baseCurrency" "Currency" NOT NULL DEFAULT 'CDF',
    "vocabulary" JSONB NOT NULL DEFAULT '{}',
    "country" TEXT NOT NULL DEFAULT 'CD',
    "city" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "Organization_active_name_idx" ON "Organization"("active", "name");

-- Première entreprise : reprend l'installation existante (usine), avec tous les modules.
INSERT INTO "Organization" ("id", "name", "slug", "sector", "size", "modules", "updatedAt")
SELECT 'org_principale', 'Entreprise principale', 'entreprise-principale', 'MANUFACTURING', 'SME',
       ARRAY['production', 'quality', 'maintenance', 'inventory', 'sales', 'finance', 'logistics', 'consignment', 'marketing', 'teams'],
       CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "AppUser");

-- AppUser
ALTER TABLE "AppUser" ADD COLUMN "organizationId" TEXT;
UPDATE "AppUser" SET "organizationId" = 'org_principale';
ALTER TABLE "AppUser" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "AppUser" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "AppUser" ADD CONSTRAINT "AppUser_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AppInvitation
ALTER TABLE "AppInvitation" ADD COLUMN "organizationId" TEXT;
UPDATE "AppInvitation" SET "organizationId" = 'org_principale';
ALTER TABLE "AppInvitation" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "AppInvitation" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "AppInvitation" ADD CONSTRAINT "AppInvitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Product
ALTER TABLE "Product" ADD COLUMN "organizationId" TEXT;
UPDATE "Product" SET "organizationId" = 'org_principale';
ALTER TABLE "Product" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Product" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Product" ADD CONSTRAINT "Product_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Customer
ALTER TABLE "Customer" ADD COLUMN "organizationId" TEXT;
UPDATE "Customer" SET "organizationId" = 'org_principale';
ALTER TABLE "Customer" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Customer" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ProductionTarget
ALTER TABLE "ProductionTarget" ADD COLUMN "organizationId" TEXT;
UPDATE "ProductionTarget" SET "organizationId" = 'org_principale';
ALTER TABLE "ProductionTarget" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "ProductionTarget" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "ProductionTarget" ADD CONSTRAINT "ProductionTarget_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreditOverride
ALTER TABLE "CreditOverride" ADD COLUMN "organizationId" TEXT;
UPDATE "CreditOverride" SET "organizationId" = 'org_principale';
ALTER TABLE "CreditOverride" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "CreditOverride" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "CreditOverride" ADD CONSTRAINT "CreditOverride_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- FleetVehicle
ALTER TABLE "FleetVehicle" ADD COLUMN "organizationId" TEXT;
UPDATE "FleetVehicle" SET "organizationId" = 'org_principale';
ALTER TABLE "FleetVehicle" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "FleetVehicle" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "FleetVehicle" ADD CONSTRAINT "FleetVehicle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DepotTransfer
ALTER TABLE "DepotTransfer" ADD COLUMN "organizationId" TEXT;
UPDATE "DepotTransfer" SET "organizationId" = 'org_principale';
ALTER TABLE "DepotTransfer" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "DepotTransfer" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "DepotTransfer" ADD CONSTRAINT "DepotTransfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tariff
ALTER TABLE "Tariff" ADD COLUMN "organizationId" TEXT;
UPDATE "Tariff" SET "organizationId" = 'org_principale';
ALTER TABLE "Tariff" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Tariff" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Tariff" ADD CONSTRAINT "Tariff_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ProductionLot
ALTER TABLE "ProductionLot" ADD COLUMN "organizationId" TEXT;
UPDATE "ProductionLot" SET "organizationId" = 'org_principale';
ALTER TABLE "ProductionLot" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "ProductionLot" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "ProductionLot" ADD CONSTRAINT "ProductionLot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Material
ALTER TABLE "Material" ADD COLUMN "organizationId" TEXT;
UPDATE "Material" SET "organizationId" = 'org_principale';
ALTER TABLE "Material" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Material" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Material" ADD CONSTRAINT "Material_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- SupplyRequest
ALTER TABLE "SupplyRequest" ADD COLUMN "organizationId" TEXT;
UPDATE "SupplyRequest" SET "organizationId" = 'org_principale';
ALTER TABLE "SupplyRequest" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "SupplyRequest" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "SupplyRequest" ADD CONSTRAINT "SupplyRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- MachineDowntime
ALTER TABLE "MachineDowntime" ADD COLUMN "organizationId" TEXT;
UPDATE "MachineDowntime" SET "organizationId" = 'org_principale';
ALTER TABLE "MachineDowntime" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "MachineDowntime" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "MachineDowntime" ADD CONSTRAINT "MachineDowntime_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DepotReceipt
ALTER TABLE "DepotReceipt" ADD COLUMN "organizationId" TEXT;
UPDATE "DepotReceipt" SET "organizationId" = 'org_principale';
ALTER TABLE "DepotReceipt" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "DepotReceipt" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "DepotReceipt" ADD CONSTRAINT "DepotReceipt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Shipment
ALTER TABLE "Shipment" ADD COLUMN "organizationId" TEXT;
UPDATE "Shipment" SET "organizationId" = 'org_principale';
ALTER TABLE "Shipment" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Shipment" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Invoice
ALTER TABLE "Invoice" ADD COLUMN "organizationId" TEXT;
UPDATE "Invoice" SET "organizationId" = 'org_principale';
ALTER TABLE "Invoice" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Invoice" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Payment
ALTER TABLE "Payment" ADD COLUMN "organizationId" TEXT;
UPDATE "Payment" SET "organizationId" = 'org_principale';
ALTER TABLE "Payment" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Payment" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Expense
ALTER TABLE "Expense" ADD COLUMN "organizationId" TEXT;
UPDATE "Expense" SET "organizationId" = 'org_principale';
ALTER TABLE "Expense" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Expense" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CashClosure
ALTER TABLE "CashClosure" ADD COLUMN "organizationId" TEXT;
UPDATE "CashClosure" SET "organizationId" = 'org_principale';
ALTER TABLE "CashClosure" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "CashClosure" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "CashClosure" ADD CONSTRAINT "CashClosure_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preorder
ALTER TABLE "Preorder" ADD COLUMN "organizationId" TEXT;
UPDATE "Preorder" SET "organizationId" = 'org_principale';
ALTER TABLE "Preorder" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Preorder" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Preorder" ADD CONSTRAINT "Preorder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Campaign
ALTER TABLE "Campaign" ADD COLUMN "organizationId" TEXT;
UPDATE "Campaign" SET "organizationId" = 'org_principale';
ALTER TABLE "Campaign" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Campaign" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ConsignmentFlow
ALTER TABLE "ConsignmentFlow" ADD COLUMN "organizationId" TEXT;
UPDATE "ConsignmentFlow" SET "organizationId" = 'org_principale';
ALTER TABLE "ConsignmentFlow" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "ConsignmentFlow" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "ConsignmentFlow" ADD CONSTRAINT "ConsignmentFlow_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- StockMovement
ALTER TABLE "StockMovement" ADD COLUMN "organizationId" TEXT;
UPDATE "StockMovement" SET "organizationId" = 'org_principale';
ALTER TABLE "StockMovement" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "StockMovement" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- InventoryCount
ALTER TABLE "InventoryCount" ADD COLUMN "organizationId" TEXT;
UPDATE "InventoryCount" SET "organizationId" = 'org_principale';
ALTER TABLE "InventoryCount" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "InventoryCount" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "InventoryCount" ADD CONSTRAINT "InventoryCount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- TeamShift
ALTER TABLE "TeamShift" ADD COLUMN "organizationId" TEXT;
UPDATE "TeamShift" SET "organizationId" = 'org_principale';
ALTER TABLE "TeamShift" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "TeamShift" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "TeamShift" ADD CONSTRAINT "TeamShift_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AuditLog
ALTER TABLE "AuditLog" ADD COLUMN "organizationId" TEXT;
UPDATE "AuditLog" SET "organizationId" = 'org_principale';
ALTER TABLE "AuditLog" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "AuditLog" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AppNotification
ALTER TABLE "AppNotification" ADD COLUMN "organizationId" TEXT;
UPDATE "AppNotification" SET "organizationId" = 'org_principale';
ALTER TABLE "AppNotification" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "AppNotification" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "AppNotification" ADD CONSTRAINT "AppNotification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- OperationalClosure
ALTER TABLE "OperationalClosure" ADD COLUMN "organizationId" TEXT;
UPDATE "OperationalClosure" SET "organizationId" = 'org_principale';
ALTER TABLE "OperationalClosure" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "OperationalClosure" ALTER COLUMN "organizationId" SET DEFAULT current_setting('app.organization_id'::text, true);
ALTER TABLE "OperationalClosure" ADD CONSTRAINT "OperationalClosure_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Unicité désormais propre à chaque entreprise
DROP INDEX IF EXISTS "AppUser_single_DG_role_key";
DROP INDEX "AppUser_dgSlot_key";
DROP INDEX "Product_name_key";
DROP INDEX "Material_name_key";
DROP INDEX "FleetVehicle_plate_key";
DROP INDEX "CashClosure_businessDate_paymentMode_key";
DROP INDEX "OperationalClosure_businessDate_key";

CREATE UNIQUE INDEX "AppUser_organizationId_dgSlot_key" ON "AppUser"("organizationId", "dgSlot");
CREATE UNIQUE INDEX "Product_organizationId_name_key" ON "Product"("organizationId", "name");
CREATE UNIQUE INDEX "Material_organizationId_name_key" ON "Material"("organizationId", "name");
CREATE UNIQUE INDEX "FleetVehicle_organizationId_plate_key" ON "FleetVehicle"("organizationId", "plate");
CREATE UNIQUE INDEX "CashClosure_organizationId_businessDate_paymentMode_key" ON "CashClosure"("organizationId", "businessDate", "paymentMode");
CREATE UNIQUE INDEX "OperationalClosure_organizationId_businessDate_key" ON "OperationalClosure"("organizationId", "businessDate");

-- Un seul DG par entreprise (index partiel, hors schéma Prisma)
CREATE UNIQUE INDEX "AppUser_single_DG_per_organization_key" ON "AppUser"("organizationId", "role") WHERE "role" = 'DG';

CREATE INDEX "AppUser_organizationId_idx" ON "AppUser"("organizationId");
CREATE INDEX "AppInvitation_organizationId_idx" ON "AppInvitation"("organizationId");
CREATE INDEX "Product_organizationId_idx" ON "Product"("organizationId");
CREATE INDEX "Customer_organizationId_idx" ON "Customer"("organizationId");
CREATE INDEX "ProductionTarget_organizationId_idx" ON "ProductionTarget"("organizationId");
CREATE INDEX "CreditOverride_organizationId_idx" ON "CreditOverride"("organizationId");
CREATE INDEX "DepotTransfer_organizationId_idx" ON "DepotTransfer"("organizationId");
CREATE INDEX "Tariff_organizationId_idx" ON "Tariff"("organizationId");
CREATE INDEX "ProductionLot_organizationId_idx" ON "ProductionLot"("organizationId");
CREATE INDEX "Material_organizationId_idx" ON "Material"("organizationId");
CREATE INDEX "SupplyRequest_organizationId_idx" ON "SupplyRequest"("organizationId");
CREATE INDEX "MachineDowntime_organizationId_idx" ON "MachineDowntime"("organizationId");
CREATE INDEX "DepotReceipt_organizationId_idx" ON "DepotReceipt"("organizationId");
CREATE INDEX "Shipment_organizationId_idx" ON "Shipment"("organizationId");
CREATE INDEX "Invoice_organizationId_idx" ON "Invoice"("organizationId");
CREATE INDEX "Payment_organizationId_idx" ON "Payment"("organizationId");
CREATE INDEX "Expense_organizationId_idx" ON "Expense"("organizationId");
CREATE INDEX "CashClosure_organizationId_idx" ON "CashClosure"("organizationId");
CREATE INDEX "Preorder_organizationId_idx" ON "Preorder"("organizationId");
CREATE INDEX "Campaign_organizationId_idx" ON "Campaign"("organizationId");
CREATE INDEX "ConsignmentFlow_organizationId_idx" ON "ConsignmentFlow"("organizationId");
CREATE INDEX "StockMovement_organizationId_idx" ON "StockMovement"("organizationId");
CREATE INDEX "InventoryCount_organizationId_idx" ON "InventoryCount"("organizationId");
CREATE INDEX "TeamShift_organizationId_idx" ON "TeamShift"("organizationId");
CREATE INDEX "AuditLog_organizationId_idx" ON "AuditLog"("organizationId");
CREATE INDEX "AppNotification_organizationId_idx" ON "AppNotification"("organizationId");
CREATE INDEX "OperationalClosure_organizationId_idx" ON "OperationalClosure"("organizationId");

-- Administrateurs de la plateforme AULIA
ALTER TABLE "AppUser" ADD COLUMN "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Emballages consignés : marqués explicitement au lieu d'être devinés par « 20 L »
ALTER TABLE "Product" ADD COLUMN "returnableContainer" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Product" SET "returnableContainer" = true
WHERE ("name" || ' ' || "format") ~* '20\s*(l|litre|litres)\M';

-- Contrôle qualité générique (remplace le contrôle de l'eau)
CREATE TABLE "QualityCheck" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subject" TEXT NOT NULL,
    "lotId" TEXT,
    "parameters" JSONB NOT NULL DEFAULT '[]',
    "result" "QualityResult" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "testedById" TEXT NOT NULL,

    CONSTRAINT "QualityCheck_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "QualityCheck_organizationId_checkedAt_idx" ON "QualityCheck"("organizationId", "checkedAt");
CREATE INDEX "QualityCheck_lotId_idx" ON "QualityCheck"("lotId");
ALTER TABLE "QualityCheck" ADD CONSTRAINT "QualityCheck_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QualityCheck" ADD CONSTRAINT "QualityCheck_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "ProductionLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reprise des contrôles de l'eau : pH et conductivité deviennent des paramètres,
-- le résultat bactériologique est conservé dans la note (à évaluer).
INSERT INTO "QualityCheck" ("id", "organizationId", "checkedAt", "subject", "parameters", "result", "note", "testedById")
SELECT "id", 'org_principale', "testedAt", 'Eau',
       COALESCE((
         SELECT jsonb_agg(p) FROM (
           SELECT jsonb_build_object('name', 'pH', 'value', "ph", 'min', 6.5, 'max', 8.5) AS p WHERE "ph" IS NOT NULL
           UNION ALL
           SELECT jsonb_build_object('name', 'Conductivité', 'value', "conductivity", 'unit', 'µS/cm') WHERE "conductivity" IS NOT NULL
         ) AS measures
       ), '[]'::jsonb),
       CASE
         WHEN "bacteriology" ~* '(non[ -]?conforme|positi|contamin)' THEN 'NON_CONFORMING'::"QualityResult"
         WHEN "bacteriology" ~* '(conforme|negati|absen|ras|ok)' THEN 'CONFORMING'::"QualityResult"
         ELSE 'PENDING'::"QualityResult"
       END,
       NULLIF(concat_ws(' — ', 'Bactériologie : ' || "bacteriology", "note"), ''),
       "testedById"
FROM "WaterQualityTest";

DROP TABLE "WaterQualityTest";
