-- Heures supplémentaires, avances sur salaire, avoirs de caisse, clôtures de caisse,
-- actions autorisées des rôles personnalisés.

ALTER TABLE "TimeRecord" ADD COLUMN "overtimeHours" DECIMAL(5,2);
ALTER TABLE "CustomRole" ADD COLUMN "restrictActions" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "actions" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Invoice" ADD COLUMN "refundOfId" TEXT;
CREATE UNIQUE INDEX "Invoice_refundOfId_key" ON "Invoice"("refundOfId");

CREATE TYPE "AdvanceStatus" AS ENUM ('PENDING', 'DEDUCTED', 'CANCELLED');

CREATE TABLE "SalaryAdvance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "employeeId" TEXT NOT NULL,
    "amount" DECIMAL(20,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deductPeriod" TEXT NOT NULL,
    "reason" TEXT,
    "status" "AdvanceStatus" NOT NULL DEFAULT 'PENDING',
    "payrollRunId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SalaryAdvance_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SalaryAdvance_organizationId_deductPeriod_status_idx" ON "SalaryAdvance"("organizationId", "deductPeriod", "status");
ALTER TABLE "SalaryAdvance" ADD CONSTRAINT "SalaryAdvance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalaryAdvance" ADD CONSTRAINT "SalaryAdvance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PosClosing" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "siteId" TEXT,
    "siteKey" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "tickets" INTEGER NOT NULL,
    "refunds" INTEGER NOT NULL DEFAULT 0,
    "total" DECIMAL(20,2) NOT NULL,
    "byMode" JSONB NOT NULL,
    "expectedCash" DECIMAL(20,2) NOT NULL,
    "countedCash" DECIMAL(20,2) NOT NULL,
    "difference" DECIMAL(20,2) NOT NULL,
    "note" TEXT,
    "closedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PosClosing_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PosClosing_organizationId_siteKey_businessDate_key" ON "PosClosing"("organizationId", "siteKey", "businessDate");
ALTER TABLE "PosClosing" ADD CONSTRAINT "PosClosing_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
