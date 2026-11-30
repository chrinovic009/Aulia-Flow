-- Suite entreprise : sites et points de vente, rôles personnalisés, comptabilité OHADA,
-- RH et paie, identité légale et logo, limitation des connexions.

ALTER TYPE "InvoiceKind" ADD VALUE IF NOT EXISTS 'POS';

CREATE TYPE "SiteKind" AS ENUM ('PRODUCTION', 'WAREHOUSE', 'POINT_OF_SALE', 'OFFICE', 'OTHER');
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "TimeStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HOLIDAY');
CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'VALIDATED', 'PAID');

-- Identité légale, TVA, paie
ALTER TABLE "Organization"
  ADD COLUMN "legalName" TEXT,
  ADD COLUMN "taxId" TEXT,
  ADD COLUMN "rccm" TEXT,
  ADD COLUMN "idNat" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "logo" TEXT,
  ADD COLUMN "vatRegistered" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 16,
  ADD COLUMN "payrollSettings" JSONB;

-- Sites
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "name" TEXT NOT NULL,
    "code" TEXT,
    "kind" "SiteKind" NOT NULL DEFAULT 'OTHER',
    "city" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Site_organizationId_name_key" ON "Site"("organizationId", "name");
ALTER TABLE "Site" ADD CONSTRAINT "Site_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rôles personnalisés
CREATE TABLE "CustomRole" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "pages" TEXT[],
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomRole_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CustomRole_organizationId_name_key" ON "CustomRole"("organizationId", "name");
ALTER TABLE "CustomRole" ADD CONSTRAINT "CustomRole_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rattachement des utilisateurs
ALTER TABLE "AppUser" ADD COLUMN "siteId" TEXT, ADD COLUMN "customRoleId" TEXT;
ALTER TABLE "AppUser" ADD CONSTRAINT "AppUser_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AppUser" ADD CONSTRAINT "AppUser_customRoleId_fkey" FOREIGN KEY ("customRoleId") REFERENCES "CustomRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Site des opérations
ALTER TABLE "Shipment" ADD COLUMN "siteId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "siteId" TEXT, ADD COLUMN "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0, ADD COLUMN "taxAmount" DECIMAL(20,2) NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "siteId" TEXT;
ALTER TABLE "Expense" ADD COLUMN "siteId" TEXT, ADD COLUMN "taxAmount" DECIMAL(20,2) NOT NULL DEFAULT 0;
ALTER TABLE "StockMovement" ADD COLUMN "siteId" TEXT;
ALTER TABLE "PurchaseOrder" ADD COLUMN "siteId" TEXT;
ALTER TABLE "RecordEntry" ADD COLUMN "siteId" TEXT;
CREATE INDEX "Invoice_organizationId_siteId_idx" ON "Invoice"("organizationId", "siteId");
CREATE INDEX "Payment_organizationId_siteId_idx" ON "Payment"("organizationId", "siteId");
CREATE INDEX "StockMovement_organizationId_siteId_idx" ON "StockMovement"("organizationId", "siteId");

-- Comptabilité
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "date" TIMESTAMP(3) NOT NULL,
    "journal" TEXT NOT NULL DEFAULT 'OD',
    "label" TEXT NOT NULL,
    "reference" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "JournalEntry_organizationId_date_idx" ON "JournalEntry"("organizationId", "date");
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountCode" TEXT NOT NULL,
    "label" TEXT,
    "debit" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(20,2) NOT NULL DEFAULT 0,
    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "JournalLine_entryId_idx" ON "JournalLine"("entryId");
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "JournalEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RH et paie
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "siteId" TEXT,
    "matricule" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "jobTitle" TEXT,
    "department" TEXT,
    "hireDate" TIMESTAMP(3) NOT NULL,
    "contractType" TEXT NOT NULL DEFAULT 'CDI',
    "baseSalary" DECIMAL(20,2) NOT NULL,
    "allowances" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "nonTaxableAllowances" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "dependents" INTEGER NOT NULL DEFAULT 0,
    "cnssNumber" TEXT,
    "phone" TEXT,
    "paymentMethod" TEXT,
    "annualLeaveDays" DECIMAL(5,1) NOT NULL DEFAULT 12,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Employee_organizationId_matricule_key" ON "Employee"("organizationId", "matricule");
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "LeaveRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'Congé annuel',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "days" DECIMAL(5,1) NOT NULL,
    "reason" TEXT,
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeaveRequest_organizationId_status_idx" ON "LeaveRequest"("organizationId", "status");
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TimeRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" "TimeStatus" NOT NULL DEFAULT 'PRESENT',
    "hours" DECIMAL(5,2),
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TimeRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TimeRecord_organizationId_employeeId_date_key" ON "TimeRecord"("organizationId", "employeeId", "date");
ALTER TABLE "TimeRecord" ADD CONSTRAINT "TimeRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TimeRecord" ADD CONSTRAINT "TimeRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PayrollRun" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "period" TEXT NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" "Currency" NOT NULL DEFAULT 'CDF',
    "totalGross" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "totalNet" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "totalEmployee" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "totalEmployer" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "validatedById" TEXT,
    "validatedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayrollRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollRun_organizationId_period_key" ON "PayrollRun"("organizationId", "period");
ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "Payslip" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "gross" DECIMAL(20,2) NOT NULL,
    "taxable" DECIMAL(20,2) NOT NULL,
    "cnssEmployee" DECIMAL(20,2) NOT NULL,
    "ipr" DECIMAL(20,2) NOT NULL,
    "otherDeductions" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "net" DECIMAL(20,2) NOT NULL,
    "employerCharges" DECIMAL(20,2) NOT NULL,
    "details" JSONB NOT NULL,
    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Payslip_runId_employeeId_key" ON "Payslip"("runId", "employeeId");
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Limitation des connexions
CREATE TABLE "AuthThrottle" (
    "key" TEXT NOT NULL,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AuthThrottle_pkey" PRIMARY KEY ("key")
);

-- Nouveaux modules : comptabilité et RH pour toutes les entreprises clientes, caisse pour le commerce.
UPDATE "Organization" SET "modules" = array_append("modules", 'accounting') WHERE NOT "isPlatform" AND NOT ('accounting' = ANY("modules"));
UPDATE "Organization" SET "modules" = array_append("modules", 'hr') WHERE NOT "isPlatform" AND NOT ('hr' = ANY("modules"));
UPDATE "Organization" SET "modules" = array_append("modules", 'pos') WHERE NOT "isPlatform" AND 'sales' = ANY("modules") AND "sector" IN ('TRADE', 'DISTRIBUTION', 'HOSPITALITY', 'HEALTH') AND NOT ('pos' = ANY("modules"));
