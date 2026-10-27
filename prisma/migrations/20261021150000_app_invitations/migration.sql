CREATE TABLE "AppInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "AppRole" NOT NULL,
    "invitedByClerkUserId" TEXT NOT NULL,
    "clerkInvitationId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AppInvitation_clerkInvitationId_key" ON "AppInvitation"("clerkInvitationId");
CREATE INDEX "AppInvitation_role_expiresAt_acceptedAt_idx" ON "AppInvitation"("role", "expiresAt", "acceptedAt");
CREATE INDEX "AppInvitation_email_expiresAt_acceptedAt_idx" ON "AppInvitation"("email", "expiresAt", "acceptedAt");

-- PostgreSQL-only invariant: at most one DG exists, including under concurrent bootstrap.
CREATE UNIQUE INDEX "AppUser_single_DG_role_key" ON "AppUser"("role") WHERE "role" = 'DG';
