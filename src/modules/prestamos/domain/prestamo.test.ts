import { describe, expect, it } from "vitest";
import {
  abonoCapitalValido,
  calcularInteresSugerido,
  calcularSaldoCapital,
  calcularTotalesPrestamo,
  estadoPrestamo,
} from "./prestamo";

describe("préstamos", () => {
  it("sugiere el 5% del saldo de capital", () => {
    expect(calcularInteresSugerido(1_000_000, 5)).toBe(50_000);
    expect(calcularInteresSugerido(900_000, 5)).toBe(45_000);
  });

  it("no cobra interés sin saldo o sin tasa", () => {
    expect(calcularInteresSugerido(0, 5)).toBe(0);
    expect(calcularInteresSugerido(500_000, 0)).toBe(0);
  });

  it("redondea el interés a pesos enteros", () => {
    expect(calcularInteresSugerido(333_333, 5)).toBe(16_667);
  });

  it("calcula el saldo y no permite saldos negativos", () => {
    expect(calcularSaldoCapital(1_000_000, 250_000)).toBe(750_000);
    expect(calcularSaldoCapital(1_000_000, 1_500_000)).toBe(0);
  });

  it("marca como pagado cuando no queda capital", () => {
    expect(estadoPrestamo(1)).toBe("activo");
    expect(estadoPrestamo(0)).toBe("pagado");
  });

  it("valida que el abono a capital no supere el saldo", () => {
    expect(abonoCapitalValido(100_000, 900_000)).toBe(true);
    expect(abonoCapitalValido(1_000_000, 900_000)).toBe(false);
    expect(abonoCapitalValido(-1, 900_000)).toBe(false);
  });

  it("resume intereses, capital y saldo de un préstamo", () => {
    expect(
      calcularTotalesPrestamo(1_000_000, 5, [
        { interes: 50_000, capital: 100_000 },
        { interes: 45_000, capital: 0 },
      ]),
    ).toEqual({
      interesPagado: 95_000,
      capitalPagado: 100_000,
      totalPagado: 195_000,
      saldoCapital: 900_000,
      interesSugerido: 45_000,
    });
  });
});
