-- CreateTable
CREATE TABLE "ManagementEdition" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "author" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),

    CONSTRAINT "ManagementEdition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementCampaign" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "frequencyDays" INTEGER NOT NULL,
    "targetId" TEXT NOT NULL DEFAULT '',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "author" TEXT NOT NULL,
    "cursor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementAudit" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "record" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementVisit" (
    "id" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "campaign" TEXT,
    "purchase" BOOLEAN NOT NULL DEFAULT false,
    "booking" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ManagementVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementCartSignal" (
    "clienteId" TEXT NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManagementCartSignal_pkey" PRIMARY KEY ("clienteId")
);

-- CreateIndex
CREATE INDEX "ManagementEdition_startsAt_endsAt_idx" ON "ManagementEdition"("startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "ManagementCampaign_active_startsAt_endsAt_idx" ON "ManagementCampaign"("active", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "ManagementAudit_record_createdAt_idx" ON "ManagementAudit"("record", "createdAt");

-- CreateIndex
CREATE INDEX "ManagementAudit_createdAt_idx" ON "ManagementAudit"("createdAt");

-- CreateIndex
CREATE INDEX "ManagementVisit_day_campaign_idx" ON "ManagementVisit"("day", "campaign");

