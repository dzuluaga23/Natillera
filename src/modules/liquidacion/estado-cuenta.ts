import { type EstadoCuota, ETIQUETA_ESTADO } from "@/modules/ahorros/domain/estado-cuota";
import { cargarMatrizAhorros } from "@/modules/ahorros/queries";
import { cargarPrestamos } from "@/modules/prestamos/queries";
import type { LiquidacionSocio } from "./domain/liquidacion";
import { cargarMiLiquidacion } from "./queries";

export type CuotaEstadoCuenta = {
  mes: number;
  nombreMes: string;
  fechaLimite: string;
  valorAhorro: number;
  valorPagado: number;
  fechaPago: string | null;
  estado: EstadoCuota;
  estadoEtiqueta: string;
};

export type PrestamoEstadoCuenta = {
  monto: number;
  tasaMensual: number;
  fechaDesembolso: string;
  saldoCapital: number;
  interesPagado: number;
  capitalPagado: number;
  estado: "activo" | "pagado";
};

export type EstadoCuenta = {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  hoy: string;
  esProyeccion: boolean;
  socio: LiquidacionSocio;
  cuotas: CuotaEstadoCuenta[];
  prestamos: PrestamoEstadoCuenta[];
};

/**
 * Reúne los datos del estado de cuenta de un socio: su liquidación, el detalle
 * de ahorro mes a mes y sus préstamos. La usan el admin y el propio socio a
 * través del endpoint de PDF (que valida el acceso).
 */
export async function cargarEstadoCuenta(
  periodoId: string,
  socioId: string,
): Promise<EstadoCuenta | null> {
  const [mi, matriz, prestamos] = await Promise.all([
    cargarMiLiquidacion(periodoId, socioId),
    cargarMatrizAhorros(periodoId, { socioId }),
    cargarPrestamos(periodoId, { socioId }),
  ]);

  if (!mi?.socio || !matriz || !prestamos) return null;

  const detalle = matriz.socios[0];

  if (!detalle) return null;

  const cuotas: CuotaEstadoCuenta[] = detalle.cuotas.map((cuota) => ({
    mes: cuota.mes,
    nombreMes: cuota.nombreMes,
    fechaLimite: cuota.fechaLimite,
    valorAhorro: cuota.valorAhorro,
    valorPagado: cuota.valorPagado,
    fechaPago: cuota.fechaPago,
    estado: cuota.estado,
    estadoEtiqueta: ETIQUETA_ESTADO[cuota.estado],
  }));

  const prestamosVista: PrestamoEstadoCuenta[] = prestamos.prestamos.map((prestamo) => ({
    monto: prestamo.monto,
    tasaMensual: prestamo.tasaMensual,
    fechaDesembolso: prestamo.fechaDesembolso,
    saldoCapital: prestamo.saldoCapital,
    interesPagado: prestamo.interesPagado,
    capitalPagado: prestamo.capitalPagado,
    estado: prestamo.estado,
  }));

  return {
    periodo: mi.periodo,
    hoy: mi.hoy,
    esProyeccion: mi.esProyeccion,
    socio: mi.socio,
    cuotas,
    prestamos: prestamosVista,
  };
}
