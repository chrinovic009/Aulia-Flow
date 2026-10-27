CREATE TABLE "ProductionTarget" (
    "id" TEXT NOT NULL,
    "businessDate" TIMESTAMP(3) NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineName" TEXT,
    "shiftName" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductionTarget_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CreditOverride" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "shipmentId" TEXT,
    "amount" DECIMAL(20,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "approvedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CreditOverride_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FleetVehicle" (
    "id" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "driverName" TEXT NOT NULL,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FleetVehicle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DepotTransfer" (
    "id" TEXT NOT NULL,
    "transferCode" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "fromLocation" TEXT NOT NULL,
    "toLocation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "plannedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DepotTransfer_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProductionTarget_businessDate_productId_idx" ON "ProductionTarget"("businessDate", "productId");
CREATE INDEX "CreditOverride_customerId_createdAt_idx" ON "CreditOverride"("customerId", "createdAt");
CREATE UNIQUE INDEX "FleetVehicle_plate_key" ON "FleetVehicle"("plate");
CREATE UNIQUE INDEX "DepotTransfer_transferCode_key" ON "DepotTransfer"("transferCode");
CREATE INDEX "DepotTransfer_status_plannedAt_idx" ON "DepotTransfer"("status", "plannedAt");

ALTER TABLE "ProductionTarget" ADD CONSTRAINT "ProductionTarget_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CreditOverride" ADD CONSTRAINT "CreditOverride_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DepotTransfer" ADD CONSTRAINT "DepotTransfer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
