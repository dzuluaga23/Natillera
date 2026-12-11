import { describe, expect, it } from "vitest";
import {
  buscarGanador,
  calcularResultadoPolla,
  gananciaPorSocio,
  recaudoSugerido,
  ultimasDosCifras,
} from "./sorteo";

describe("ultimasDosCifras", () => {
  it("toma las dos últimas cifras de un resultado largo", () => {
    expect(ultimasDosCifras("12345")).toBe("45");
    expect(ultimasDosCifras(12345)).toBe("45");
  });

  it("respeta los ceros a la izquierda", () => {
    expect(ultimasDosCifras("7")).toBe("07");
    expect(ultimasDosCifras("000")).toBe("00");
    expect(ultimasDosCifras("100")).toBe("00");
  });

  it("devuelve null con valores inválidos", () => {
    expect(ultimasDosCifras(null)).toBeNull();
    expect(ultimasDosCifras("")).toBeNull();
    expect(ultimasDosCifras("12a")).toBeNull();
    expect(ultimasDosCifras("-12")).toBeNull();
  });
});

describe("buscarGanador", () => {
  const asignaciones = [
    { socioId: "ana", numeroPolla: "03", estado: "activo" },
    { socioId: "carlos", numeroPolla: "16", estado: "retirado" },
  ];

  it("encuentra al socio dueño del número", () => {
    expect(buscarGanador(asignaciones, "03")).toEqual({ socioId: "ana", numeroPolla: "03" });
  });

  it("trata el número de un retirado como si no hubiera caído", () => {
    expect(buscarGanador(asignaciones, "16")).toBeNull();
  });

  it("devuelve null cuando el número no tiene dueño", () => {
    expect(buscarGanador(asignaciones, "77")).toBeNull();
    expect(buscarGanador(asignaciones, null)).toBeNull();
  });
});

describe("recaudoSugerido", () => {
  it("multiplica el aporte por los socios activos", () => {
    expect(recaudoSugerido(10_000, 25)).toBe(250_000);
  });

  it("no produce valores negativos", () => {
    expect(recaudoSugerido(-10_000, 25)).toBe(0);
    expect(recaudoSugerido(10_000, -1)).toBe(0);
  });
});

describe("calcularResultadoPolla", () => {
  it("con 25 socios y ganador al día: premio 125.000 y ganancia 125.000", () => {
    expect(
      calcularResultadoPolla({ recaudo: 250_000, hayGanador: true, estabaAlDia: true }),
    ).toEqual({ premio: 125_000, ganancia: 125_000 });
  });

  it("sin ganador: todo el recaudo es ganancia", () => {
    expect(
      calcularResultadoPolla({ recaudo: 250_000, hayGanador: false, estabaAlDia: false }),
    ).toEqual({ premio: 0, ganancia: 250_000 });
  });

  it("con ganador moroso: sin premio y todo el recaudo es ganancia", () => {
    expect(
      calcularResultadoPolla({ recaudo: 250_000, hayGanador: true, estabaAlDia: false }),
    ).toEqual({ premio: 0, ganancia: 250_000 });
  });

  it("redondea el premio hacia abajo cuando el recaudo es impar", () => {
    expect(
      calcularResultadoPolla({ recaudo: 255_000, hayGanador: true, estabaAlDia: true }),
    ).toEqual({ premio: 127_500, ganancia: 127_500 });
    expect(
      calcularResultadoPolla({ recaudo: 255_001, hayGanador: true, estabaAlDia: true }),
    ).toEqual({ premio: 127_500, ganancia: 127_501 });
  });
});

describe("gananciaPorSocio", () => {
  it("reparte por igual entre los socios activos", () => {
    expect(gananciaPorSocio(125_000, 25)).toBe(5_000);
    expect(gananciaPorSocio(250_000, 25)).toBe(10_000);
  });

  it("devuelve 0 sin socios", () => {
    expect(gananciaPorSocio(250_000, 0)).toBe(0);
  });
});
