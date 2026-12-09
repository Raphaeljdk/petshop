ALTER TABLE "BookingRequest" ADD COLUMN IF NOT EXISTS "sinalCentavos" INTEGER;
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_sinal_positivo" CHECK ("sinalCentavos" IS NULL OR "sinalCentavos" > 0);
