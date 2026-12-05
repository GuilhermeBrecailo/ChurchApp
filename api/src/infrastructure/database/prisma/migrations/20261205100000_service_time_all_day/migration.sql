-- Encontro sem horario fixo (ex.: relogio de oracao). Nao apaga nada.
ALTER TABLE "ServiceTime" ADD COLUMN "allDay" BOOLEAN NOT NULL DEFAULT false;
