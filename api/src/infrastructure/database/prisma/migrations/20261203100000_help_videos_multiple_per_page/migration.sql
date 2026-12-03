-- Uma tela pode ter varios tutoriais de ajuda, agrupados por topico.
-- Nao apaga nada: so tira a unicidade de pageKey e adiciona topico/ordem.
DROP INDEX "PageHelpVideo_pageKey_key";

ALTER TABLE "PageHelpVideo" ADD COLUMN "topic" TEXT;
ALTER TABLE "PageHelpVideo" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "PageHelpVideo_pageKey_idx" ON "PageHelpVideo"("pageKey");
