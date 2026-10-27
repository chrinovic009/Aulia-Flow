-- AlterTable
ALTER TABLE "ConsignmentFlow" ADD COLUMN     "containerProductId" TEXT;

-- AlterTable
ALTER TABLE "InventoryCount" ADD COLUMN     "note" TEXT;


-- AlterTable
ALTER TABLE "Preorder" ADD COLUMN     "creditSale" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shipmentId" TEXT;

-- CreateTable
CREATE TABLE "AppNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventKey" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationalClosure" (
    "id" TEXT NOT NULL,
    "businessDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CLOSED',
    "inventoryVariance" DECIMAL(20,3) NOT NULL DEFAULT 0,
    "cashVariance" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "justification" TEXT,
    "summary" JSONB NOT NULL,
    "closedById" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperationalClosure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppNotification_eventKey_key" ON "AppNotification"("eventKey");

-- CreateIndex
CREATE INDEX "AppNotification_userId_readAt_createdAt_idx" ON "AppNotification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OperationalClosure_businessDate_key" ON "OperationalClosure"("businessDate");

-- CreateIndex
CREATE INDEX "OperationalClosure_businessDate_status_idx" ON "OperationalClosure"("businessDate", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Preorder_shipmentId_key" ON "Preorder"("shipmentId");

-- AddForeignKey
ALTER TABLE "Preorder" ADD CONSTRAINT "Preorder_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsignmentFlow" ADD CONSTRAINT "ConsignmentFlow_containerProductId_fkey" FOREIGN KEY ("containerProductId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppNotification" ADD CONSTRAINT "AppNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
