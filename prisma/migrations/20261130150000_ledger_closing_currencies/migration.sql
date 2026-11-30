-- Comptabilité enregistrée au fil de l'eau et clôture, TVA sur achats, immobilisations,
-- devises et prix par point de vente, alertes e-mail, langue.

ALTER TABLE "Organization" ADD COLUMN "lockedUntil" TIMESTAMP(3);
ALTER TABLE "AppUser" ADD COLUMN "emailAlerts" BOOLEAN NOT NULL DEFAULT true, ADD COLUMN "locale" TEXT NOT NULL DEFAULT 'fr';
ALTER TABLE "AppNotification" ADD COLUMN "emailedAt" TIMESTAMP(3);
-- Les notifications existantes ne sont pas renvoyées par e-mail.
UPDATE "AppNotification" SET "emailedAt" = "createdAt";

ALTER TABLE "JournalEntry" ADD COLUMN "source" TEXT;
CREATE UNIQUE INDEX "JournalEntry_organizationId_source_key" ON "JournalEntry"("organizationId", "source");

ALTER TABLE "Tariff" ADD COLUMN "siteId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "foreignAmount" DECIMAL(20,2), ADD COLUMN "foreignCurrency" "Currency", ADD COLUMN "exchangeRate" DECIMAL(20,6);
ALTER TABLE "PurchaseOrder" ADD COLUMN "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0, ADD COLUMN "taxAmount" DECIMAL(20,2) NOT NULL DEFAULT 0;

CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "currency" "Currency" NOT NULL,
    "rate" DECIMAL(20,6) NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ExchangeRate_organizationId_currency_validFrom_idx" ON "ExchangeRate"("organizationId", "currency", "validFrom");
ALTER TABLE "ExchangeRate" ADD CONSTRAINT "ExchangeRate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "FixedAsset" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT current_setting('app.organization_id'::text, true),
    "name" TEXT NOT NULL,
    "accountCode" TEXT NOT NULL,
    "acquiredAt" TIMESTAMP(3) NOT NULL,
    "cost" DECIMAL(20,2) NOT NULL,
    "usefulLifeYears" DECIMAL(5,2) NOT NULL,
    "paidFrom" TEXT NOT NULL DEFAULT '521',
    "disposedAt" TIMESTAMP(3),
    "siteId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FixedAsset_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "FixedAsset" ADD CONSTRAINT "FixedAsset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
