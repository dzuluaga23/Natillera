import { describe, expect, it } from "vitest";
import {
  type AportesSocioLiquidacion,
  calcularLiquidacion,
  type GananciasComunes,
} from "./liquidacion";

const GANANCIAS: GananciasComunes = {
  mora: 120_000,
  polla: 250_000,
  rifas: 1_000_000,
  intereses: 130_000,
};

function socio(
  id: string,
  estado: "activo" | "retirado",
  extra: Partial<AportesSocioLiquidacion> = {},
): AportesSocioLiquidacion {
  return {
    socioId: id,
    nombre: `Socio ${id}`,
    numeroPolla: id.padStart(2, "0"),
    estado,
    ahorros: 600_000,
    deudaAhorro: 0,
    deudaPolla: 0,
    deudaMora: 0,
    deudaPrestamos: 0,
    deudaRifas: 0,
    ...extra,
  };
}

describe("calcularLiquidación", () => {
  it("reparte las ganancias solo entre los socios activos", () => {
    const resultado = calcularLiquidacion(
      [socio("1", "activo"), socio("2", "activo"), socio("3", "retirado")],
      GANANCIAS,
    );

    expect(resultado.resumen.totalGanancias).toBe(1_500_000);
    expect(resultado.resumen.parteGanancias).toBe(750_000);
    expect(resultado.resumen.totalGananciasRepartidas).toBe(1_500_000);
    expect(resultado.resumen.gananciasSinRepartir).toBe(0);
    expect(resultado.socios[0].parteGanancias).toBe(750_000);
    expect(resultado.socios[1].parteGanancias).toBe(750_000);
    expect(resultado.socios[2].parteGanancias).toBe(0);
  });

  it("resta todas las deudas pendientes del total a entregar", () => {
    const resultado = calcularLiquidacion(
      [
        socio("1", "activo", {
          ahorros: 900_000,
          deudaAhorro: 100_000,
          deudaPolla: 10_000,
          deudaMora: 6_000,
          deudaPrestamos: 250_000,
          deudaRifas: 80_000,
        }),
      ],
      GANANCIAS,
    );

    const fila = resultado.socios[0];

    expect(fila.deudas).toBe(446_000);
    expect(fila.total).toBe(900_000 + 1_500_000 - 446_000);
    expect(resultado.resumen.deudas).toEqual({
      ahorro: 100_000,
      polla: 10_000,
      mora: 6_000,
      prestamos: 250_000,
      rifas: 80_000,
      total: 446_000,
    });
  });

  it("deja el sobrante del reparto cuando la división no es exacta", () => {
    const resultado = calcularLiquidacion(
      [socio("1", "activo"), socio("2", "activo"), socio("3", "activo")],
      { mora: 0, polla: 100, rifas: 0, intereses: 0 },
    );

    expect(resultado.resumen.parteGanancias).toBe(33);
    expect(resultado.resumen.totalGananciasRepartidas).toBe(99);
    expect(resultado.resumen.gananciasSinRepartir).toBe(1);
  });

  it("puede dejar un total negativo cuando las deudas superan los ahorros", () => {
    const resultado = calcularLiquidacion(
      [
        socio("1", "activo", {
          ahorros: 50_000,
          deudaPrestamos: 300_000,
        }),
      ],
      { mora: 0, polla: 0, rifas: 0, intereses: 0 },
    );

    expect(resultado.socios[0].total).toBe(-250_000);
    expect(resultado.resumen.totalAEntregar).toBe(-250_000);
  });

  it("no reparte ganancias si no hay socios activos", () => {
    const resultado = calcularLiquidacion([socio("1", "retirado")], GANANCIAS);

    expect(resultado.resumen.sociosActivos).toBe(0);
    expect(resultado.resumen.parteGanancias).toBe(0);
    expect(resultado.resumen.gananciasSinRepartir).toBe(1_500_000);
  });

  it("ignora valores negativos o inválidos en las entradas", () => {
    const resultado = calcularLiquidacion(
      [
        socio("1", "activo", {
          ahorros: Number.NaN,
          deudaAhorro: -10_000,
        }),
      ],
      { mora: -5_000, polla: 100, rifas: Number.NaN, intereses: 0 },
    );

    expect(resultado.socios[0].ahorros).toBe(0);
    expect(resultado.socios[0].deudaAhorro).toBe(0);
    expect(resultado.resumen.totalGanancias).toBe(100);
  });
});
