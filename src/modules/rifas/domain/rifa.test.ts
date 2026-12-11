import { describe, expect, it } from "vitest";
import {
  calcularCupo,
  calcularGananciaRifa,
  calcularRecaudoRifa,
  gananciaRifaPorSocio,
  repartirBoletas,
} from "./rifa";

const SOCIOS_25 = [
  "03",
  "07",
  "11",
  "16",
  "22",
  "28",
  "31",
  "35",
  "41",
  "44",
  "47",
  "53",
  "58",
  "61",
  "66",
  "72",
  "77",
  "81",
  "85",
  "89",
  "92",
  "94",
  "96",
  "98",
  "99",
].map((numeroPolla, indice) => ({ socioId: `socio-${indice}`, numeroPolla }));

function rngFijo(semilla = 1) {
  let estado = semilla;
  return () => {
    estado = (estado * 1_103_515_245 + 12_345) % 2_147_483_648;
    return estado / 2_147_483_648;
  };
}

describe("calcularCupo", () => {
  it("con 25 socios da 4 boletas a cada uno y ningún sobrante", () => {
    expect(calcularCupo(25)).toEqual({ porSocio: 4, sobrante: 0 });
  });

  it("reparte el sobrante cuando la cantidad no divide exacto", () => {
    expect(calcularCupo(30)).toEqual({ porSocio: 3, sobrante: 10 });
  });
});

describe("repartirBoletas", () => {
  it("con 25 socios asigna 100 boletas únicas y 4 por socio", () => {
    const reparto = repartirBoletas(SOCIOS_25, rngFijo());
    const todos = reparto.flatMap((item) => item.numeros);

    expect(reparto).toHaveLength(25);
    expect(todos).toHaveLength(100);
    expect(new Set(todos).size).toBe(100);
    expect(reparto.every((item) => item.numeros.length === 4)).toBe(true);
  });

  it("incluye el número de polla de cada socio", () => {
    const reparto = repartirBoletas(SOCIOS_25, rngFijo(7));

    for (const socio of SOCIOS_25) {
      const item = reparto.find((fila) => fila.socioId === socio.socioId);
      expect(item?.numeros).toContain(socio.numeroPolla);
    }
  });

  it("asigna el sobrante sin pasar de 100 números", () => {
    const socios30 = Array.from({ length: 30 }, (_, indice) => ({
      socioId: `socio-${indice}`,
      numeroPolla: String(indice).padStart(2, "0"),
    }));

    const reparto = repartirBoletas(socios30, rngFijo(3));
    const todos = reparto.flatMap((item) => item.numeros);
    const tamanos = reparto.map((item) => item.numeros.length);

    expect(todos).toHaveLength(100);
    expect(new Set(todos).size).toBe(100);
    expect(tamanos.filter((tamano) => tamano === 4)).toHaveLength(10);
    expect(tamanos.filter((tamano) => tamano === 3)).toHaveLength(20);
  });

  it("rechaza números de polla repetidos", () => {
    expect(() =>
      repartirBoletas(
        [
          { socioId: "a", numeroPolla: "03" },
          { socioId: "b", numeroPolla: "03" },
        ],
        rngFijo(),
      ),
    ).toThrow(/repetido/);
  });

  it("rechaza números de polla inválidos", () => {
    expect(() => repartirBoletas([{ socioId: "a", numeroPolla: "123" }], rngFijo())).toThrow(
      /no es válido/,
    );
  });
});

describe("cálculos de la rifa", () => {
  it("con 100 boletas de 20.000 el recaudo es 2.000.000", () => {
    expect(calcularRecaudoRifa(20_000, 100)).toBe(2_000_000);
  });

  it("con premio de 1.000.000 la ganancia es 1.000.000", () => {
    expect(calcularGananciaRifa(2_000_000, 1_000_000)).toBe(1_000_000);
  });

  it("la ganancia nunca es negativa", () => {
    expect(calcularGananciaRifa(500_000, 1_000_000)).toBe(0);
  });

  it("con 25 socios la ganancia por socio es 40.000", () => {
    expect(gananciaRifaPorSocio(1_000_000, 25)).toBe(40_000);
  });
});
