ALTER TABLE "ConfiguracaoSistema"
ADD COLUMN "dtfPrecoA4" DECIMAL(10,2) NOT NULL DEFAULT 35,
ADD COLUMN "dtfPrecoA3" DECIMAL(10,2) NOT NULL DEFAULT 55,
ADD COLUMN "dtfPrecoMetro" DECIMAL(10,2) NOT NULL DEFAULT 120;

ALTER TABLE "Orcamento" ADD COLUMN "chaveVenda" TEXT;
CREATE UNIQUE INDEX "Orcamento_chaveVenda_key" ON "Orcamento"("chaveVenda");

ALTER TABLE "Pedido" ADD COLUMN "codigoRastreio" TEXT;

-- Telefones passam a ser salvos só com dígitos, com DDD e sem o 55 do país, para a busca funcionar.
-- Campos com texto ou com mais de um número ficam como estão.
UPDATE "Cliente"
SET "telefone" = regexp_replace(regexp_replace("telefone", '\D', '', 'g'), '^55(\d{10,11})$', '\1')
WHERE "telefone" ~ '^[\d\s()+.-]+$'
  AND length(regexp_replace("telefone", '\D', '', 'g')) BETWEEN 8 AND 13;

UPDATE "Cliente"
SET "whatsapp" = regexp_replace(regexp_replace("whatsapp", '\D', '', 'g'), '^55(\d{10,11})$', '\1')
WHERE "whatsapp" ~ '^[\d\s()+.-]+$'
  AND length(regexp_replace("whatsapp", '\D', '', 'g')) BETWEEN 8 AND 13;
