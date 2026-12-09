BEGIN;
ALTER TABLE "Pet" ADD COLUMN IF NOT EXISTS "motivoRemocao" TEXT, ADD COLUMN IF NOT EXISTS "removidoEm" TIMESTAMP(3);
-- Preserve any existing group price/duration and append only missing breeds.
INSERT INTO "ServicoEsteticoConfig" ("chave","gruposPorte","updatedAt")
SELECT target.chave, jsonb_agg(jsonb_build_object('porte', g->>'porte','racas',g->'racas','precoCentavos',NULL,'duracaoMinutos',NULL)), CURRENT_TIMESTAMP
FROM "ServicoEsteticoConfig" banho
CROSS JOIN LATERAL jsonb_array_elements(banho."gruposPorte"::jsonb) g
CROSS JOIN (VALUES ('hidratacao'),('cronograma-de-hidratacao'),('remocao-de-subpelos-e-pelos-mortos'),('tosa-higienica')) target(chave)
WHERE banho.chave='banho' GROUP BY target.chave
ON CONFLICT ("chave") DO UPDATE SET "gruposPorte"=EXCLUDED."gruposPorte", "confirmado"=false, "updatedAt"=CURRENT_TIMESTAMP
WHERE jsonb_array_length("ServicoEsteticoConfig"."gruposPorte"::jsonb)=0;
UPDATE "ServicoEsteticoConfig" s SET "gruposPorte"=(
 SELECT jsonb_agg(jsonb_set(g,'{racas}',COALESCE((
 SELECT jsonb_agg(DISTINCT r) FROM jsonb_array_elements((g->'racas') || COALESCE((SELECT b->'racas' FROM jsonb_array_elements(banho."gruposPorte"::jsonb) b WHERE b->>'porte'=g->>'porte' LIMIT 1),'[]'::jsonb)) r
 WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s."gruposPorte"::jsonb) other WHERE other->>'porte'<>g->>'porte' AND other->'racas' @> jsonb_build_array(r))
 ),'[]'::jsonb))) FROM jsonb_array_elements(s."gruposPorte"::jsonb) g
), "confirmado"=false, "updatedAt"=CURRENT_TIMESTAMP
FROM "ServicoEsteticoConfig" banho WHERE banho.chave='banho' AND s.chave IN ('hidratacao','cronograma-de-hidratacao','remocao-de-subpelos-e-pelos-mortos','tosa-higienica') AND jsonb_array_length(s."gruposPorte"::jsonb)=5;
INSERT INTO "ServicoEsteticoConfig" ("chave","precoCentavos","updatedAt") VALUES ('escovacao-de-dentes',1500,CURRENT_TIMESTAMP)
ON CONFLICT ("chave") DO UPDATE SET "precoCentavos"=1500;
INSERT INTO "ServicoEsteticoConfig" ("chave","precoCentavos","regrasPreco","updatedAt") VALUES ('desembolo',200,'R$ 2,00 por minuto efetivamente realizado',CURRENT_TIMESTAMP)
ON CONFLICT ("chave") DO UPDATE SET "precoCentavos"=200,"regrasPreco"=EXCLUDED."regrasPreco";
COMMIT;
