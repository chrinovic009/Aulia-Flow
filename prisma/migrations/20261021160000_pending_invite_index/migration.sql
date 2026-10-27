CREATE UNIQUE INDEX "AppInvitation_one_pending_per_email_key" ON "AppInvitation"("email") WHERE "acceptedAt" IS NULL AND "revokedAt" IS NULL;
