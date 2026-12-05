import { ServiceTime } from "../src/domain/entities/ServiceTime";

const base = {
  id: "8f8f8f8f-8f8f-4f8f-8f8f-8f8f8f8f8f8f",
  label: "Relogio de oracao",
  weekday: 2,
  crunchId: "9e9e9e9e-9e9e-4e9e-9e9e-9e9e9e9e9e9e",
};

describe("ServiceTime allDay", () => {
  it("accepts an all-day meeting without a time and stores 00:00", () => {
    const item = new ServiceTime({ ...base, time: "", allDay: true });
    expect(item.allDay).toBe(true);
    expect(item.time).toBe("00:00");
    expect(item.toJSON()).toMatchObject({ allDay: true, time: "00:00" });
  });

  it("still requires a valid time for a regular service", () => {
    expect(() => new ServiceTime({ ...base, time: "" })).toThrow();
    expect(new ServiceTime({ ...base, time: "19:00" }).allDay).toBe(false);
  });

  it("turning allDay on resets the time", () => {
    const item = new ServiceTime({ ...base, time: "19:00" });
    item.allDay = true;
    item.time = "20:00";
    expect(item.time).toBe("00:00");
  });
});
