ALTER TABLE "AppUser" ALTER COLUMN "clerkUserId" DROP NOT NULL;
ALTER TABLE "AppUser" ADD COLUMN "dgSlot" TEXT;
UPDATE "AppUser" SET "dgSlot" = 'DG' WHERE "role" = 'DG';
CREATE UNIQUE INDEX "AppUser_dgSlot_key" ON "AppUser"("dgSlot");

ALTER TABLE "AppInvitation" ADD COLUMN "pendingEmail" TEXT;
ALTER TABLE "AppInvitation" ADD COLUMN "recoveryPinHash" TEXT;
ALTER TABLE "AppInvitation" ADD COLUMN "recoveryPinRedeemedAt" TIMESTAMP(3);
ALTER TABLE "AppInvitation" ADD COLUMN "recoveryPinAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AppInvitation" ADD COLUMN "recoveryPinLockedAt" TIMESTAMP(3);
UPDATE "AppInvitation"
SET "pendingEmail" = "email"
WHERE "acceptedAt" IS NULL AND "revokedAt" IS NULL AND "expiresAt" > CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX "AppInvitation_pendingEmail_key" ON "AppInvitation"("pendingEmail");

DROP INDEX IF EXISTS "AppUser_single_DG_role_key";
DROP INDEX IF EXISTS "AppInvitation_one_pending_per_email_key";
