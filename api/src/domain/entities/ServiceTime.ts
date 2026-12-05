import { z } from "zod";

export const serviceTimeSchema = z.object({
  id: z.string().uuid(),
  label: z.string().trim().min(1, "Rotulo do culto e obrigatorio"),
  weekday: z.number().int().min(0, "Dia da semana invalido").max(6, "Dia da semana invalido"),
  time: z.string().trim(),
  allDay: z.boolean().default(false),
  isActive: z.boolean().default(true),
  crunchId: z.string().uuid(),
}).refine((data) => data.allDay || /^([01]\d|2[0-3]):[0-5]\d$/.test(data.time), {
  message: "Horario invalido",
  path: ["time"],
});

export type ServiceTimeDTO = z.input<typeof serviceTimeSchema>;

// Horario guardado para encontros sem hora fixa: so serve para ordenar.
export const ALL_DAY_TIME = "00:00";

export class ServiceTime {
  private _id: string;
  private _label: string;
  private _weekday: number;
  private _time: string;
  private _allDay: boolean;
  private _isActive: boolean;
  private _crunchId: string;

  constructor(props: ServiceTimeDTO) {
    const data = serviceTimeSchema.parse(props);
    this._id = data.id;
    this._label = data.label;
    this._weekday = data.weekday;
    this._allDay = data.allDay;
    this._time = data.allDay ? ALL_DAY_TIME : data.time;
    this._isActive = data.isActive;
    this._crunchId = data.crunchId;
  }

  get id() { return this._id; }
  get label() { return this._label; }
  get weekday() { return this._weekday; }
  get time() { return this._time; }
  get allDay() { return this._allDay; }
  get isActive() { return this._isActive; }
  get crunchId() { return this._crunchId; }

  set label(value: string) { this._label = value; }
  set weekday(value: number) { this._weekday = value; }
  set time(value: string) { this._time = this._allDay ? ALL_DAY_TIME : value; }
  set allDay(value: boolean) {
    this._allDay = value;
    if (value) this._time = ALL_DAY_TIME;
  }
  set isActive(value: boolean) { this._isActive = value; }

  // Sem isso, JSON.stringify serializa os campos privados (_id, _label...)
  // em vez dos getters publicos - quebra qualquer resposta HTTP desta entidade.
  toJSON() {
    return {
      id: this._id,
      label: this._label,
      weekday: this._weekday,
      time: this._time,
      allDay: this._allDay,
      isActive: this._isActive,
      crunchId: this._crunchId,
    };
  }
}