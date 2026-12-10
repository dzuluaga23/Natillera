import { describe, expect, it } from "vitest";
import { calcularEstadoCuota } from "./estado-cuota";

const BASE = {
  valorAhorro: 50_000,
  valorPagado: 50_000,
  fechaPago: "2026-12-10",
  fechaLimite: "2026-12-20",
  hoy: "2027-01-15",
};

describe("calcularEstadoCuota", () => {
  it("marca a tiempo cuando paga antes o el día límite", () => {
    expect(calcularEstadoCuota(BASE)).toBe("a_tiempo");
    expect(calcularEstadoCuota({ ...BASE, fechaPago: "2026-12-20" })).toBe("a_tiempo");
  });

  it("marca con mora cuando paga después del límite", () => {
    expect(calcularEstadoCuota({ ...BASE, fechaPago: "2026-12-21" })).toBe("con_mora");
  });

  it("marca parcial cuando el pago no cubre la cuota", () => {
    expect(calcularEstadoCuota({ ...BASE, valorPagado: 30_000 })).toBe("parcial");
  });

  it("marca pendiente si la fecha límite ya pasó sin pago", () => {
    expect(
      calcularEstadoCuota({
        ...BASE,
        valorPagado: 0,
        fechaPago: null,
        hoy: "2027-01-15",
      }),
    ).toBe("pendiente");
  });

  it("marca programada si la fecha límite aún no llega", () => {
    expect(
      calcularEstadoCuota({
        ...BASE,
        valorPagado: 0,
        fechaPago: null,
        hoy: "2026-12-01",
      }),
    ).toBe("programada");
  });

  it("marca retirado solo cuando no hay pago registrado", () => {
    expect(
      calcularEstadoCuota({
        ...BASE,
        valorPagado: 0,
        fechaPago: null,
        hoy: "2027-01-15",
        retirado: true,
      }),
    ).toBe("retirado");

    expect(calcularEstadoCuota({ ...BASE, retirado: true })).toBe("a_tiempo");
  });
});
