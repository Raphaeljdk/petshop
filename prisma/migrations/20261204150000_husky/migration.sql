-- CreateTable
CREATE TABLE "AssistantUsage" (
    "month" TEXT NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "reservedCents" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AssistantUsage_pkey" PRIMARY KEY ("month")
);

-- CreateTable
CREATE TABLE "AssistantInbound" (
    "event" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'recebido',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssistantInbound_pkey" PRIMARY KEY ("event")
);

-- CreateTable
CREATE TABLE "AssistantOptIn" (
    "contact" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssistantOptIn_pkey" PRIMARY KEY ("contact")
);

-- CreateIndex
CREATE INDEX "AssistantInbound_month_idx" ON "AssistantInbound"("month");

