ALTER TABLE "AppUser" DROP COLUMN "clerkUserId";
ALTER TABLE "AppUser" ADD COLUMN "passwordHash" TEXT;

ALTER TABLE "AppInvitation" RENAME COLUMN "invitedByClerkUserId" TO "invitedByUserId";
ALTER TABLE "AppInvitation" DROP COLUMN "clerkInvitationId";
ALTER TABLE "AppInvitation" ADD COLUMN "tokenHash" TEXT;

CREATE UNIQUE INDEX "AppInvitation_tokenHash_key" ON "AppInvitation"("tokenHash");

CREATE TABLE "AuthSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AuthSession_tokenHash_key" ON "AuthSession"("tokenHash");
CREATE INDEX "AuthSession_userId_expiresAt_idx" ON "AuthSession"("userId", "expiresAt");
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Clerk invitation URLs cannot be consumed by the local authenticator. Keep
-- the account/invitation records, but make pending invites recoverable now.
UPDATE "AppInvitation" SET "expiresAt" = CURRENT_TIMESTAMP
WHERE "acceptedAt" IS NULL AND "revokedAt" IS NULL;
