CREATE TABLE IF NOT EXISTS "NfeRealBloqueioPedido" (
  canal TEXT NOT NULL,
  pedido TEXT NOT NULL,
  motivo TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NfeRealBloqueioPedido_pkey" PRIMARY KEY (canal,pedido)
);

CREATE OR REPLACE FUNCTION nfe_real_verificar_bloqueio_pedido()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ambiente=1 AND NEW.serie=2 AND NEW.modelo='55'
    AND EXISTS (
      SELECT 1 FROM "Venda" v
      JOIN "NfeRealBloqueioPedido" b ON b.canal=v.canal
        AND b.pedido=regexp_replace(coalesce(v."marketplaceOrderId",''),'^amazon:','')
      WHERE v.id=NEW."vendaId" AND b.ativo
    )
  THEN
    RAISE EXCEPTION USING ERRCODE='P0001',
      MESSAGE='Pedido bloqueado para emissão própria: concilie a NF-e externa.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nfe_real_bloqueio_pedido ON "NfeRealReserva";
CREATE TRIGGER nfe_real_bloqueio_pedido
BEFORE INSERT OR UPDATE OF "vendaId" ON "NfeRealReserva"
FOR EACH ROW EXECUTE FUNCTION nfe_real_verificar_bloqueio_pedido();
