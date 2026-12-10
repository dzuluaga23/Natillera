import { describe, expect, it } from "vitest";
import { calcularDiasAtraso, sugerirMora } from "./mora";

const REGLA = { moraBase: 5_000, moraDiasBase: 3, moraPorDia: 1_000 };

describe("calcularDiasAtraso", () => {
  it("devuelve cero si paga antes o el mismo día", () => {
    expect(calcularDiasAtraso("2026-12-20", "2026-12-18")).toBe(0);
    expect(calcularDiasAtraso("2026-12-20", "2026-12-20")).toBe(0);
  });

  it("cuenta los días calendario de atraso", () => {
    expect(calcularDiasAtraso("2026-12-20", "2026-12-21")).toBe(1);
    expect(calcularDiasAtraso("2026-12-20", "2026-12-24")).toBe(4);
    expect(calcularDiasAtraso("2026-12-20", "2026-12-30")).toBe(10);
  });
});

describe("sugerirMora", () => {
  it("no cobra mora hasta el día límite", () => {
    expect(sugerirMora("2026-12-20", "2026-12-20", REGLA)).toEqual({
      diasAtraso: 0,
      monto: 0,
    });
  });

  it("cobra la mora base durante los días de gracia", () => {
    expect(sugerirMora("2026-12-20", "2026-12-21", REGLA).monto).toBe(5_000);
    expect(sugerirMora("2026-12-20", "2026-12-23", REGLA).monto).toBe(5_000);
  });

  it("suma la mora por día después de los días de gracia", () => {
    expect(sugerirMora("2026-12-20", "2026-12-24", REGLA).monto).toBe(6_000);
    expect(sugerirMora("2026-12-20", "2026-12-25", REGLA).monto).toBe(7_000);
    expect(sugerirMora("2026-12-20", "2026-12-30", REGLA).monto).toBe(12_000);
  });

  it("respeta los parámetros personalizados del periodo", () => {
    const regla = { moraBase: 8_000, moraDiasBase: 1, moraPorDia: 2_000 };
    expect(sugerirMora("2026-12-20", "2026-12-21", regla).monto).toBe(8_000);
    expect(sugerirMora("2026-12-20", "2026-12-24", regla).monto).toBe(8_000 + 2_000 * 3);
  });

  it("ignora fechas inválidas sin lanzar errores", () => {
    expect(calcularDiasAtraso("no-es-fecha", "2026-12-24")).toBe(0);
    expect(sugerirMora("2026-12-20", "no-es-fecha", REGLA).monto).toBe(0);
  });
});
