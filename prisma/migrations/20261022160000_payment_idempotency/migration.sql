ALTER TABLE "Payment" ADD COLUMN "requestKey" TEXT;

CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");
