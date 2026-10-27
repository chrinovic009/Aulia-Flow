ALTER TABLE "Shipment"
  ADD COLUMN "authorizationScheduledFor" TIMESTAMP(3),
  ADD COLUMN "authorizationScheduledById" TEXT;

-- Reopen only bons auto-authorized by the old cash-payment endpoint.
-- Keep manual Finance approvals and Manager exceptions intact.
UPDATE "Shipment" AS shipment
SET "status" = 'PENDING_FINANCE',
    "financeApproved" = FALSE,
    "financeApprovedAt" = NULL,
    "financeApprovedById" = NULL
WHERE shipment."status" = 'AUTHORIZED'
  AND shipment."financeApproved" = TRUE
  AND shipment."financeApprovedAt" IS NOT NULL
  AND shipment."financeApprovedById" IS NOT NULL
  AND shipment."departureAt" IS NULL
  AND shipment."managerApprovedAt" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "AuditLog" AS audit
    WHERE audit."entity" = 'Shipment'
      AND audit."entityId" = shipment."id"
      AND audit."action" IN ('FINANCE_PAID', 'FINANCE_PARTIAL', 'FINANCE_CREDIT_AUTHORIZED', 'FINANCE_AUTHORIZE', 'FINANCE_CREDIT')
  );
