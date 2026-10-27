ALTER TABLE "ProductionLot"
ADD COLUMN "productionCostCdf" DECIMAL(20,2),
ADD COLUMN "unitCostCdf" DECIMAL(20,6);

ALTER TABLE "ShipmentItem"
ADD COLUMN "costCdf" DECIMAL(20,2);

ALTER TABLE "StockMovement"
ADD COLUMN "unitCostCdf" DECIMAL(20,6);
