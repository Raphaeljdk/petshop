ALTER TABLE "BookingRequest" ADD COLUMN "gravataVistaEm" TIMESTAMP(3), ADD COLUMN "gravataConcluidaEm" TIMESTAMP(3);
CREATE INDEX "BookingRequest_gravataConcluidaEm_gravataVistaEm_createdAt_idx" ON "BookingRequest"("gravataConcluidaEm", "gravataVistaEm", "createdAt");
