import { IServiceTimeRepository } from "../../../domain/repositories/IServiceTimeRepository";
import { DomainError } from "../../../domain/value-objects/utils/DomainError";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export type UpdateServiceTimeInput = {
  id: string;
  crunchId: string;
  label?: string;
  weekday?: number;
  time?: string;
  allDay?: boolean;
  isActive?: boolean;
};

export class UpdateServiceTimeUseCase {
  constructor(private repository: IServiceTimeRepository) {}

  async execute(input: UpdateServiceTimeInput) {
    const serviceTime = await this.repository.findByIdAndCrunchId(input.id, input.crunchId);
    if (!serviceTime) {
      throw new DomainError("Horario de culto nao encontrado");
    }

    if (input.label !== undefined) serviceTime.label = input.label;
    if (input.weekday !== undefined) serviceTime.weekday = input.weekday;
    if (input.allDay !== undefined) serviceTime.allDay = input.allDay;
    if (input.time !== undefined) serviceTime.time = input.time;
    if (!serviceTime.allDay && !TIME.test(serviceTime.time)) {
      throw new DomainError("Informe o horario do culto");
    }
    if (input.isActive !== undefined) serviceTime.isActive = input.isActive;

    return await this.repository.update(serviceTime);
  }
}