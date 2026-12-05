-- Landing personalizavel da pagina publica. So adiciona a coluna; null = pagina padrao.
ALTER TABLE "Crunch" ADD COLUMN "landingConfig" JSONB;
