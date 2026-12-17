import { describe, expect, it } from "vitest";
import { cabeceraCsv, construirCsv, escaparCeldaCsv, slugArchivo } from "./csv";

describe("csv", () => {
  it("escapa comillas, punto y coma y saltos de línea", () => {
    expect(escaparCeldaCsv("Ana;María")).toBe('"Ana;María"');
    expect(escaparCeldaCsv('Dice "hola"')).toBe('"Dice ""hola"""');
    expect(escaparCeldaCsv("linea1\nlinea2")).toBe('"linea1\nlinea2"');
    expect(escaparCeldaCsv(null)).toBe("");
    expect(escaparCeldaCsv(undefined)).toBe("");
    expect(escaparCeldaCsv(50_000)).toBe("50000");
  });

  it("construye CSV con BOM UTF-8 y separador punto y coma", () => {
    const csv = construirCsv([
      ["Socio", "Monto"],
      ["Ana María", 50_000],
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe("\uFEFFSocio;Monto\r\nAna María;50000\r\n");
  });

  it("genera nombres de archivo seguros sin tildes", () => {
    expect(slugArchivo("Estado de cuenta - Ana María Restrepo (2026)")).toBe(
      "estado-de-cuenta-ana-maria-restrepo-2026",
    );
    expect(slugArchivo("  ¡Sí!  ")).toBe("si");
  });

  it("devuelve cabeceras de descarga para CSV", () => {
    const cabecera = cabeceraCsv("matriz-ahorros.csv") as Record<string, string>;

    expect(cabecera["Content-Type"]).toBe("text/csv; charset=utf-8");
    expect(cabecera["Content-Disposition"]).toBe('attachment; filename="matriz-ahorros.csv"');
    expect(cabecera["Cache-Control"]).toBe("no-store");
  });
});
