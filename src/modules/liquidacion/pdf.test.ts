import { describe, expect, it } from "vitest";
import type { EstadoCuenta } from "./estado-cuenta";
import { generarEstadoCuentaPdf, generarResumenLiquidacionPdf } from "./pdf";
import type { LiquidacionVista } from "./queries";

const PERIODO = {
  id: "periodo-1",
  nombre: "Natillera 2026-2027",
  fechaInicio: "2026-12-01",
  fechaFin: "2027-11-30",
  estado: "activo",
};

const SOCIO = {
  socioId: "socio-1",
  nombre: "Ana María Restrepo",
  numeroPolla: "03",
  estado: "activo" as const,
  ahorros: 50_000,
  deudaAhorro: 0,
  deudaPolla: 0,
  deudaMora: 0,
  deudaPrestamos: 800_000,
  deudaRifas: 80_000,
  deudas: 880_000,
  parteGanancias: 1_240_000,
  total: 410_000,
};

const ESTADO_CUENTA: EstadoCuenta = {
  periodo: PERIODO,
  hoy: "2026-12-16",
  esProyeccion: true,
  socio: SOCIO,
  cuotas: [
    {
      mes: 1,
      nombreMes: "Diciembre",
      fechaLimite: "2026-12-20",
      valorAhorro: 50_000,
      valorPagado: 50_000,
      fechaPago: "2026-12-05",
      estado: "a_tiempo",
      estadoEtiqueta: "Pagó a tiempo",
    },
    {
      mes: 2,
      nombreMes: "Enero",
      fechaLimite: "2027-01-20",
      valorAhorro: 50_000,
      valorPagado: 0,
      fechaPago: null,
      estado: "programada",
      estadoEtiqueta: "Aún no vence",
    },
  ],
  prestamos: [
    {
      monto: 1_000_000,
      tasaMensual: 5,
      fechaDesembolso: "2026-12-02",
      saldoCapital: 800_000,
      interesPagado: 50_000,
      capitalPagado: 200_000,
      estado: "activo",
    },
  ],
};

const LIQUIDACION: LiquidacionVista = {
  periodo: PERIODO,
  hoy: "2026-12-16",
  esProyeccion: true,
  socios: [SOCIO],
  resumen: {
    sociosActivos: 1,
    sociosRetirados: 0,
    ganancias: { mora: 0, polla: 125_000, rifas: 1_000_000, intereses: 115_000 },
    totalGanancias: 1_240_000,
    parteGanancias: 1_240_000,
    totalGananciasRepartidas: 1_240_000,
    gananciasSinRepartir: 0,
    totalAhorros: 50_000,
    deudas: {
      ahorro: 0,
      polla: 0,
      mora: 0,
      prestamos: 800_000,
      rifas: 80_000,
      total: 880_000,
    },
    totalAEntregar: 410_000,
  },
};

function esPdf(valor: Buffer): boolean {
  return valor.subarray(0, 5).toString("latin1") === "%PDF-";
}

describe("PDF de liquidación", () => {
  it("genera el estado de cuenta de un socio", async () => {
    const pdf = await generarEstadoCuentaPdf(ESTADO_CUENTA, "16 dic 2026, 10:00");

    expect(esPdf(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(1_000);
  });

  it("genera el resumen general de liquidación", async () => {
    const pdf = await generarResumenLiquidacionPdf(LIQUIDACION, "16 dic 2026, 10:00");

    expect(esPdf(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(1_000);
  });
});
