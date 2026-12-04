-- AlterTable
ALTER TABLE "PortalReferralClaim" ADD COLUMN     "qualifiedSaleId" TEXT;

-- AlterTable
ALTER TABLE "PortalGiftRequest" ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ClubRule" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "asset" TEXT NOT NULL,
    "fixed" INTEGER NOT NULL,
    "rateBps" INTEGER NOT NULL DEFAULT 0,
    "minimumCents" INTEGER NOT NULL DEFAULT 0,
    "maximumGrant" INTEGER,
    "minUseCents" INTEGER NOT NULL DEFAULT 0,
    "maxUseCents" INTEGER,
    "category" TEXT,
    "productId" TEXT,
    "service" TEXT,
    "validDays" INTEGER,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "stoppedBy" TEXT,

    CONSTRAINT "ClubRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubEntry" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "basisCents" INTEGER NOT NULL,
    "happenedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "operator" TEXT,
    "reason" TEXT,

    CONSTRAINT "ClubEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubReversal" (
    "entryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "operator" TEXT,

    CONSTRAINT "ClubReversal_pkey" PRIMARY KEY ("entryId")
);

-- CreateTable
CREATE TABLE "ClubAllocation" (
    "entryId" TEXT NOT NULL,
    "redemptionId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "ClubAllocation_pkey" PRIMARY KEY ("entryId","redemptionId")
);

-- CreateTable
CREATE TABLE "ClubMilestone" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "retiredAt" TIMESTAMP(3),
    "retiredBy" TEXT,

    CONSTRAINT "ClubMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClubRule_source_startsAt_idx" ON "ClubRule"("source", "startsAt");

-- CreateIndex
CREATE INDEX "ClubEntry_clienteId_happenedAt_idx" ON "ClubEntry"("clienteId", "happenedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClubEntry_ruleId_clienteId_sourceKey_key" ON "ClubEntry"("ruleId", "clienteId", "sourceKey");

-- CreateIndex
CREATE INDEX "ClubMilestone_kind_points_idx" ON "ClubMilestone"("kind", "points");

-- AddForeignKey
ALTER TABLE "ClubEntry" ADD CONSTRAINT "ClubEntry_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "ClubRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubEntry" ADD CONSTRAINT "ClubEntry_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubReversal" ADD CONSTRAINT "ClubReversal_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ClubEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubAllocation" ADD CONSTRAINT "ClubAllocation_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ClubEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubAllocation" ADD CONSTRAINT "ClubAllocation_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "LoyaltyRedemption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

