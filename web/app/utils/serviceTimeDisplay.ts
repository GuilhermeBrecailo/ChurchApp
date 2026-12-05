// Encontro sem horario fixo (ex.: relogio de oracao) guarda "00:00" so para
// ordenar. Na tela ele aparece como "Dia todo".
export const ALL_DAY_LABEL = "Dia todo";

export function serviceTimeHour(item: { time: string; allDay?: boolean }) {
  return item.allDay ? ALL_DAY_LABEL : item.time;
}
