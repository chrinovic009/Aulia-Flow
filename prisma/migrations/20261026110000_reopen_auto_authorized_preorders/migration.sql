UPDATE "Preorder" AS preorder
SET "status" = 'PENDING_FINANCE'
WHERE preorder."status" = 'AUTHORIZED'
  AND EXISTS (
    SELECT 1
    FROM "Shipment" AS shipment
    WHERE shipment."id" = preorder."shipmentId"
      AND shipment."status" = 'PENDING_FINANCE'
      AND shipment."financeApproved" = FALSE
      AND shipment."financeApprovedAt" IS NULL
      AND shipment."managerApprovedAt" IS NULL
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "AuditLog" AS audit
    WHERE audit."entity" = 'Shipment'
      AND audit."entityId" = preorder."shipmentId"
      AND audit."action" IN ('FINANCE_PAID', 'FINANCE_PARTIAL', 'FINANCE_CREDIT_AUTHORIZED', 'FINANCE_AUTHORIZE', 'FINANCE_CREDIT', 'MANAGER_SHIPMENT_APPROVAL')
  );
