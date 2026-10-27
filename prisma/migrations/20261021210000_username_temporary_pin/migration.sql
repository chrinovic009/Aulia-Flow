ALTER TABLE "AppUser" ADD COLUMN "username" TEXT;
UPDATE "AppUser" SET "username" = lower(regexp_replace(split_part("email", '@', 1), '[^a-zA-Z0-9._-]', '', 'g')) || '-' || substr(md5("id"), 1, 6);
ALTER TABLE "AppUser" ALTER COLUMN "username" SET NOT NULL;
CREATE UNIQUE INDEX "AppUser_username_key" ON "AppUser"("username");
ALTER TABLE "AppUser" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AppUser" ADD COLUMN "temporaryPinHash" TEXT;
ALTER TABLE "AppUser" ADD COLUMN "temporaryPinAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AppUser" ADD COLUMN "temporaryPinLockedAt" TIMESTAMP(3);
ALTER TABLE "AuthSession" ADD COLUMN "passwordChangeOnly" BOOLEAN NOT NULL DEFAULT false;
