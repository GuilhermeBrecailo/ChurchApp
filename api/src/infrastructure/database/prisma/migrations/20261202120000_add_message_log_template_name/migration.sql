-- Copia do nome do modelo no envio: o historico nao perde o que foi enviado
-- quando o modelo e excluido (templateId vira NULL por onDelete SetNull).
ALTER TABLE "MessageLog" ADD COLUMN "templateName" TEXT;
