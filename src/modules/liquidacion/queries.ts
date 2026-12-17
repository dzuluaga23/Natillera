import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { periodoSocios } from "@/db/schema";
import { fechaHoyBogota } from "@/lib/fecha";
import { type CuotaVista, cargarMatrizAhorros } from "@/modules/ahorros/queries";
import { cargarPolla } from "@/modules/polla/queries";
import { cargarPrestamos } from "@/modules/prestamos/queries";
import { cargarRifas } from "@/modules/rifas/queries";
import {
  type AportesSocioLiquidacion,
  calcularLiquidacion,
  type GananciasComunes,
  type LiquidacionSocio,
  type ResultadoLiquidacion,
} from "./domain/liquidacion";

export type LiquidacionVista = ResultadoLiquidacion & {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  hoy: string;
  /**
   * En un periodo activo la liquidación es una proyección: solo cuentan como
   * deuda las cuotas vencidas. Al pasar a liquidación o cierre se incluyen
   * todas las cuotas pendientes del periodo.
   */
  esProyeccion: boolean;
};

/**
 * Arma la liquidación del periodo reutilizando las consultas de ahorros,
 * préstamos, rifas y polla. No duplica reglas de negocio: esas viven en cada
 * módulo y en `domain/liquidacion.ts`.
 */
export async function cargarLiquidacion(periodoId: string): Promise<LiquidacionVista | null> {
  const [matriz, prestamos, rifas, polla, asignaciones] = await Promise.all([
    cargarMatrizAhorros(periodoId),
    cargarPrestamos(periodoId),
    cargarRifas(periodoId),
    cargarPolla(periodoId),
    db
      .select({
        socioId: periodoSocios.socioId,
        fechaRetiro: periodoSocios.fechaRetiro,
      })
      .from(periodoSocios)
      .where(and(eq(periodoSocios.periodoId, periodoId), isNull(periodoSocios.deletedAt))),
  ]);

  if (!matriz || !prestamos || !rifas || !polla) return null;

  const hoy = fechaHoyBogota();
  const esProyeccion = matriz.periodo.estado === "activo";

  const retiroPorSocio = new Map(
    asignaciones.map((fila) => [fila.socioId, fila.fechaRetiro ?? null]),
  );

  const deudaPrestamoPorSocio = new Map<string, number>();

  for (const prestamo of prestamos.prestamos) {
    if (prestamo.saldoCapital <= 0) continue;
    deudaPrestamoPorSocio.set(
      prestamo.socioId,
      (deudaPrestamoPorSocio.get(prestamo.socioId) ?? 0) + prestamo.saldoCapital,
    );
  }

  const deudaRifaPorSocio = new Map<string, number>();

  for (const rifa of rifas.rifas) {
    for (const fila of rifa.porSocio) {
      if (fila.debe <= 0) continue;
      deudaRifaPorSocio.set(fila.socioId, (deudaRifaPorSocio.get(fila.socioId) ?? 0) + fila.debe);
    }
  }

  const aportes: AportesSocioLiquidacion[] = matriz.socios.map((socio) => {
    const fechaRetiro = retiroPorSocio.get(socio.socioId) ?? null;

    // Una cuota cuenta como deuda si su plazo ya venció o si el periodo ya
    // está en liquidación/cierre. Un socio retirado solo responde por los
    // meses anteriores a su retiro.
    const cuentaComoDeuda = (cuota: CuotaVista) => {
      if (socio.estado === "retirado") {
        return cuota.fechaLimite <= (fechaRetiro ?? hoy);
      }

      return !esProyeccion || cuota.fechaLimite < hoy;
    };

    let deudaAhorro = 0;
    let deudaPolla = 0;
    let deudaMora = 0;

    for (const cuota of socio.cuotas) {
      if (cuentaComoDeuda(cuota)) {
        deudaAhorro += Math.max(0, cuota.valorAhorro - cuota.valorPagado);
        deudaPolla += Math.max(0, cuota.valorPolla - cuota.pollaValorPagado);
      }

      if (!cuota.moraPagada) deudaMora += cuota.moraFinal;
    }

    return {
      socioId: socio.socioId,
      nombre: socio.nombre,
      numeroPolla: socio.numeroPolla,
      estado: socio.estado,
      ahorros: socio.totalAhorrado,
      deudaAhorro,
      deudaPolla,
      deudaMora,
      deudaPrestamos: deudaPrestamoPorSocio.get(socio.socioId) ?? 0,
      deudaRifas: deudaRifaPorSocio.get(socio.socioId) ?? 0,
    };
  });

  const ganancias: GananciasComunes = {
    mora: matriz.resumen.totalMoraRecaudada,
    polla: polla.resumen.totalGanancia,
    rifas: rifas.resumen.ganancia,
    intereses: prestamos.resumen.interesesCobrados,
  };

  const resultado = calcularLiquidacion(aportes, ganancias);

  return {
    ...resultado,
    periodo: matriz.periodo,
    hoy,
    esProyeccion,
  };
}

/** Liquidación de un solo socio; la usa la vista "Mi liquidación". */
export type MiLiquidacionVista = {
  periodo: LiquidacionVista["periodo"];
  hoy: string;
  esProyeccion: boolean;
  socio: LiquidacionSocio | null;
};

export async function cargarMiLiquidacion(
  periodoId: string,
  socioId: string,
): Promise<MiLiquidacionVista | null> {
  const vista = await cargarLiquidacion(periodoId);

  if (!vista) return null;

  return {
    periodo: vista.periodo,
    hoy: vista.hoy,
    esProyeccion: vista.esProyeccion,
    socio: vista.socios.find((fila) => fila.socioId === socioId) ?? null,
  };
}
