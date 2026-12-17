import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { periodoSocios, periodos, prestamoPagos, prestamos, socios } from "@/db/schema";
import {
  calcularInteresSugerido,
  calcularTotalesPrestamo,
  estadoPrestamo,
} from "./domain/prestamo";

export type PagoPrestamoVista = {
  id: string;
  fecha: string;
  interes: number;
  capital: number;
  total: number;
  nota: string | null;
};

export type PrestamoVista = {
  id: string;
  socioId: string;
  socio: string;
  numeroPolla: string;
  monto: number;
  tasaMensual: number;
  fechaDesembolso: string;
  saldoCapital: number;
  interesSugerido: number;
  interesPagado: number;
  capitalPagado: number;
  totalPagado: number;
  estado: "activo" | "pagado";
  nota: string | null;
  pagos: PagoPrestamoVista[];
};

export type SocioPrestamo = {
  socioId: string;
  nombre: string;
  numeroPolla: string;
  estado: "activo" | "retirado";
};

export type PrestamosVista = {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  socios: SocioPrestamo[];
  prestamos: PrestamoVista[];
  resumen: {
    totalPrestamos: number;
    activos: number;
    pagados: number;
    totalPrestado: number;
    cartera: number;
    interesesCobrados: number;
    capitalRecuperado: number;
    interesSugerido: number;
  };
};

type OpcionesPrestamos = {
  /** Limita la vista a un socio; se usa en "Mis préstamos". */
  socioId?: string;
};

export async function cargarPrestamos(
  periodoId: string,
  opciones: OpcionesPrestamos = {},
): Promise<PrestamosVista | null> {
  const [periodo] = await db
    .select()
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) return null;

  const asignaciones = await db
    .select({
      socioId: periodoSocios.socioId,
      nombre: socios.nombre,
      numeroPolla: periodoSocios.numeroPolla,
      estado: periodoSocios.estado,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(and(eq(periodoSocios.periodoId, periodo.id), isNull(periodoSocios.deletedAt)))
    .orderBy(periodoSocios.numeroPolla);

  const asignacionPorSocio = new Map(asignaciones.map((fila) => [fila.socioId, fila]));

  const filas = await db
    .select()
    .from(prestamos)
    .where(
      and(
        eq(prestamos.periodoId, periodo.id),
        isNull(prestamos.deletedAt),
        opciones.socioId ? eq(prestamos.socioId, opciones.socioId) : undefined,
      ),
    )
    .orderBy(desc(prestamos.fechaDesembolso), desc(prestamos.createdAt));

  const ids = filas.map((prestamo) => prestamo.id);

  const pagosGuardados =
    ids.length > 0
      ? await db
          .select()
          .from(prestamoPagos)
          .where(and(inArray(prestamoPagos.prestamoId, ids), isNull(prestamoPagos.deletedAt)))
          .orderBy(asc(prestamoPagos.fecha), asc(prestamoPagos.createdAt))
      : [];

  const pagosPorPrestamo = new Map<string, PagoPrestamoVista[]>();

  for (const pago of pagosGuardados) {
    const lista = pagosPorPrestamo.get(pago.prestamoId) ?? [];
    lista.push({
      id: pago.id,
      fecha: pago.fecha,
      interes: pago.interes,
      capital: pago.capital,
      total: pago.interes + pago.capital,
      nota: pago.nota,
    });
    pagosPorPrestamo.set(pago.prestamoId, lista);
  }

  const vista: PrestamoVista[] = filas.map((prestamo) => {
    const asignacion = asignacionPorSocio.get(prestamo.socioId);
    const pagos = pagosPorPrestamo.get(prestamo.id) ?? [];
    const totales = calcularTotalesPrestamo(prestamo.monto, prestamo.tasaMensual, pagos);

    return {
      id: prestamo.id,
      socioId: prestamo.socioId,
      socio: asignacion?.nombre ?? "Socio retirado",
      numeroPolla: asignacion?.numeroPolla ?? "—",
      monto: prestamo.monto,
      tasaMensual: prestamo.tasaMensual,
      fechaDesembolso: prestamo.fechaDesembolso,
      saldoCapital: totales.saldoCapital,
      interesSugerido: calcularInteresSugerido(totales.saldoCapital, prestamo.tasaMensual),
      interesPagado: totales.interesPagado,
      capitalPagado: totales.capitalPagado,
      totalPagado: totales.totalPagado,
      estado: estadoPrestamo(totales.saldoCapital),
      nota: prestamo.nota,
      pagos,
    };
  });

  const resumen = {
    totalPrestamos: vista.length,
    activos: vista.filter((prestamo) => prestamo.estado === "activo").length,
    pagados: vista.filter((prestamo) => prestamo.estado === "pagado").length,
    totalPrestado: vista.reduce((total, prestamo) => total + prestamo.monto, 0),
    cartera: vista.reduce((total, prestamo) => total + prestamo.saldoCapital, 0),
    interesesCobrados: vista.reduce((total, prestamo) => total + prestamo.interesPagado, 0),
    capitalRecuperado: vista.reduce((total, prestamo) => total + prestamo.capitalPagado, 0),
    interesSugerido: vista.reduce((total, prestamo) => total + prestamo.interesSugerido, 0),
  };

  return {
    periodo: {
      id: periodo.id,
      nombre: periodo.nombre,
      fechaInicio: periodo.fechaInicio,
      fechaFin: periodo.fechaFin,
      estado: periodo.estado,
    },
    socios: asignaciones.map((fila) => ({
      socioId: fila.socioId,
      nombre: fila.nombre,
      numeroPolla: fila.numeroPolla,
      estado: fila.estado === "retirado" ? "retirado" : "activo",
    })),
    prestamos: vista,
    resumen,
  };
}
