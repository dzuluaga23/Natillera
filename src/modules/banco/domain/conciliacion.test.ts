import { describe, expect, it } from "vitest";
import {
  type ComponentesConciliacion,
  calcularConciliacion,
  conciliacionCuadra,
} from "./conciliacion";

const BASE: ComponentesConciliacion = {
  ahorros: 1_250_000,
  polla: 250_000,
  rifas: 0,
  mora: 6_000,
  intereses: 50_000,
  capitalRecuperado: 100_000,
  premiosPolla: 125_000,
  premiosRifas: 0,
  capitalPrestado: 1_500_000,
  otrosIngresos: 5_000_000,
  otrosEgresos: 0,
};

describe("conciliación del banco", () => {
  it("suma entradas y salidas de negocio y movimientos manuales", () => {
    const resultado = calcularConciliacion(BASE, 5_031_000);

    expect(resultado.ingresos).toBe(6_656_000);
    expect(resultado.egresos).toBe(1_625_000);
    expect(resultado.esperado).toBe(5_031_000);
    expect(resultado.diferencia).toBe(0);
    expect(conciliacionCuadra(resultado.diferencia)).toBe(true);
  });

  it("marca una diferencia cuando falta o sobra dinero", () => {
    const resultado = calcularConciliacion(BASE, 5_000_000);

    expect(resultado.diferencia).toBe(-31_000);
    expect(conciliacionCuadra(resultado.diferencia)).toBe(false);
  });

  it("no cuenta dos veces los movimientos que replican pagos", () => {
    const resultado = calcularConciliacion({ ...BASE, otrosIngresos: 0, otrosEgresos: 0 }, 31_000);

    expect(resultado.esperado).toBe(31_000);
    expect(resultado.diferencia).toBe(0);
  });
});
