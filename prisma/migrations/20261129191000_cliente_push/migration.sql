CREATE TABLE IF NOT EXISTS "PortalPushSubscription" (
  "id" TEXT PRIMARY KEY, "clienteId" TEXT NOT NULL, "endpoint" TEXT NOT NULL,
  "auth" TEXT NOT NULL, "p256dh" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PortalPushSubscription_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PortalPushSubscription_endpoint_key" ON "PortalPushSubscription"("endpoint");
CREATE INDEX IF NOT EXISTS "PortalPushSubscription_clienteId_idx" ON "PortalPushSubscription"("clienteId");
