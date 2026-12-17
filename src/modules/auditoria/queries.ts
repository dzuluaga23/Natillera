import { and, desc, eq, gte, isNotNull, isNull, lt, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  auditoria,
  bolsillos,
  cuotas,
  movimientos,
  pagos,
  pollaSorteos,
  prestamoPagos,
  prestamos,
  rifaBoletas,
  rifas,
  socios,
  user,
} from "@/db/schema";
import { formatFechaHoraBogota } from "@/lib/fecha";
import { MESES_PERIODO } from "@/lib/periods";

export const LIMITE_AUDITORIA = 100;

export type FiltrosAuditoria = {
  tabla?: string;
  accion?: string;
  desde?: string;
  hasta?: string;
};

export type AuditoriaFila = {
  id: string;
  fecha: string;
  fechaIso: string;
  usuarioId: string | null;
  usuario: string;
  accion: string;
  tabla: string;
  registroId: string | null;
  antes: unknown;
  despues: unknown;
};

export type VistaAuditoria = {
  filas: AuditoriaFila[];
  tablas: string[];
  acciones: string[];
  limite: number;
};

function esFechaValida(fecha: string | undefined): fecha is string {
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const valor = new Date(`${fecha}T00:00:00-05:00`);
  return !Number.isNaN(valor.getTime());
}

function inicioDiaBogota(fecha: string): Date {
  return new Date(`${fecha}T00:00:00-05:00`);
}

/**
 * Historial de cambios con filtros por tabla, acción y rango de fechas
 * (días completos en America/Bogota). Devuelve los más recientes primero.
 */
export async function cargarAuditoria(filtros: FiltrosAuditoria = {}): Promise<VistaAuditoria> {
  const condiciones: SQL[] = [];

  if (filtros.tabla) condiciones.push(eq(auditoria.tabla, filtros.tabla));
  if (filtros.accion) condiciones.push(eq(auditoria.accion, filtros.accion));

  if (esFechaValida(filtros.desde)) {
    condiciones.push(gte(auditoria.fecha, inicioDiaBogota(filtros.desde)));
  }

  if (esFechaValida(filtros.hasta)) {
    const diaSiguiente = new Date(inicioDiaBogota(filtros.hasta).getTime() + 24 * 60 * 60 * 1000);
    condiciones.push(lt(auditoria.fecha, diaSiguiente));
  }

  const where = condiciones.length > 0 ? and(...condiciones) : undefined;

  const [filas, tablas, acciones] = await Promise.all([
    db
      .select({
        id: auditoria.id,
        fecha: auditoria.fecha,
        usuarioId: auditoria.usuarioId,
        usuarioNombre: user.name,
        usuarioUsername: user.username,
        accion: auditoria.accion,
        tabla: auditoria.tabla,
        registroId: auditoria.registroId,
        antes: auditoria.antes,
        despues: auditoria.despues,
      })
      .from(auditoria)
      .leftJoin(user, eq(auditoria.usuarioId, user.id))
      .where(where)
      .orderBy(desc(auditoria.fecha))
      .limit(LIMITE_AUDITORIA),
    db.selectDistinct({ tabla: auditoria.tabla }).from(auditoria).orderBy(auditoria.tabla),
    db.selectDistinct({ accion: auditoria.accion }).from(auditoria).orderBy(auditoria.accion),
  ]);

  return {
    filas: filas.map((fila) => ({
      id: fila.id,
      fecha: formatFechaHoraBogota(fila.fecha),
      fechaIso: fila.fecha.toISOString(),
      usuarioId: fila.usuarioId,
      usuario: fila.usuarioNombre
        ? fila.usuarioUsername
          ? `${fila.usuarioNombre} (${fila.usuarioUsername})`
          : fila.usuarioNombre
        : "Sistema",
      accion: fila.accion,
      tabla: fila.tabla,
      registroId: fila.registroId,
      antes: fila.antes,
      despues: fila.despues,
    })),
    tablas: tablas.map((fila) => fila.tabla),
    acciones: acciones.map((fila) => fila.accion),
    limite: LIMITE_AUDITORIA,
  };
}

export type PagoEnPapelera = {
  id: string;
  concepto: string;
  monto: number;
  fechaPago: string;
  nota: string | null;
  nombreSocio: string;
  mes: number | null;
  eliminadoEl: string;
};

export type MovimientoEnPapelera = {
  id: string;
  tipo: string;
  concepto: string;
  monto: number;
  fecha: string;
  motivo: string | null;
  referencia: string | null;
  bolsillo: string;
  bolsilloDestino: string | null;
  eliminadoEl: string;
};

export type SorteoEnPapelera = {
  id: string;
  mes: number;
  nombreMes: string;
  fechaJuego: string;
  numeroLoteria: string | null;
  recaudo: number;
  premio: number;
  ganancia: number;
  eliminadoEl: string;
};

export type PrestamoEnPapelera = {
  id: string;
  nombreSocio: string;
  monto: number;
  saldoCapital: number;
  tasaMensual: number;
  fechaDesembolso: string;
  eliminadoEl: string;
};

export type PagoPrestamoEnPapelera = {
  id: string;
  prestamoId: string;
  nombreSocio: string;
  montoPrestamo: number;
  fecha: string;
  interes: number;
  capital: number;
  eliminadoEl: string;
};

export type RifaEnPapelera = {
  id: string;
  nombre: string;
  premio: number;
  recaudo: number;
  ganancia: number;
  fecha: string;
  boletasRestaurables: number;
  eliminadoEl: string;
};

export type PapeleraGeneral = {
  pagos: PagoEnPapelera[];
  movimientos: MovimientoEnPapelera[];
  sorteos: SorteoEnPapelera[];
  prestamos: PrestamoEnPapelera[];
  pagosPrestamo: PagoPrestamoEnPapelera[];
  rifas: RifaEnPapelera[];
};

/**
 * Papelera de los registros del periodo seleccionado. Los socios se consultan
 * aparte con `cargarPapeleraSocios` porque también incluye bajas globales.
 */
export async function cargarPapeleraGeneral(periodoId: string): Promise<PapeleraGeneral> {
  const [
    pagosFilas,
    movimientosFilas,
    bolsillosFilas,
    sorteosFilas,
    prestamosFilas,
    pagosPrestamoFilas,
    rifasFilas,
    boletasFilas,
  ] = await Promise.all([
    db
      .select({
        id: pagos.id,
        concepto: pagos.concepto,
        monto: pagos.monto,
        fechaPago: pagos.fechaPago,
        nota: pagos.nota,
        nombreSocio: socios.nombre,
        mes: cuotas.mes,
        deletedAt: pagos.deletedAt,
      })
      .from(pagos)
      .innerJoin(socios, eq(pagos.socioId, socios.id))
      .leftJoin(cuotas, eq(pagos.cuotaId, cuotas.id))
      .where(and(eq(pagos.periodoId, periodoId), isNotNull(pagos.deletedAt)))
      .orderBy(desc(pagos.deletedAt)),
    db
      .select()
      .from(movimientos)
      .where(and(eq(movimientos.periodoId, periodoId), isNotNull(movimientos.deletedAt)))
      .orderBy(desc(movimientos.deletedAt)),
    db
      .select({ id: bolsillos.id, nombre: bolsillos.nombre })
      .from(bolsillos)
      .where(eq(bolsillos.periodoId, periodoId)),
    db
      .select()
      .from(pollaSorteos)
      .where(and(eq(pollaSorteos.periodoId, periodoId), isNotNull(pollaSorteos.deletedAt)))
      .orderBy(desc(pollaSorteos.deletedAt)),
    db
      .select({
        id: prestamos.id,
        monto: prestamos.monto,
        saldoCapital: prestamos.saldoCapital,
        tasaMensual: prestamos.tasaMensual,
        fechaDesembolso: prestamos.fechaDesembolso,
        nombreSocio: socios.nombre,
        deletedAt: prestamos.deletedAt,
      })
      .from(prestamos)
      .innerJoin(socios, eq(prestamos.socioId, socios.id))
      .where(and(eq(prestamos.periodoId, periodoId), isNotNull(prestamos.deletedAt)))
      .orderBy(desc(prestamos.deletedAt)),
    db
      .select({
        id: prestamoPagos.id,
        prestamoId: prestamoPagos.prestamoId,
        nombreSocio: socios.nombre,
        montoPrestamo: prestamos.monto,
        fecha: prestamoPagos.fecha,
        interes: prestamoPagos.interes,
        capital: prestamoPagos.capital,
        deletedAt: prestamoPagos.deletedAt,
      })
      .from(prestamoPagos)
      .innerJoin(prestamos, eq(prestamoPagos.prestamoId, prestamos.id))
      .innerJoin(socios, eq(prestamos.socioId, socios.id))
      .where(
        and(
          eq(prestamos.periodoId, periodoId),
          isNull(prestamos.deletedAt),
          isNotNull(prestamoPagos.deletedAt),
        ),
      )
      .orderBy(desc(prestamoPagos.deletedAt)),
    db
      .select()
      .from(rifas)
      .where(and(eq(rifas.periodoId, periodoId), isNotNull(rifas.deletedAt)))
      .orderBy(desc(rifas.deletedAt)),
    db
      .select({ rifaId: rifaBoletas.rifaId, deletedAt: rifaBoletas.deletedAt })
      .from(rifaBoletas)
      .innerJoin(rifas, eq(rifaBoletas.rifaId, rifas.id))
      .where(and(eq(rifas.periodoId, periodoId), isNotNull(rifaBoletas.deletedAt))),
  ]);

  const nombreBolsillo = new Map(bolsillosFilas.map((fila) => [fila.id, fila.nombre]));
  const boletasPorRifa = new Map<string, number>();

  for (const boleta of boletasFilas) {
    if (!boleta.deletedAt) continue;
    const clave = `${boleta.rifaId}|${boleta.deletedAt.getTime()}`;
    boletasPorRifa.set(clave, (boletasPorRifa.get(clave) ?? 0) + 1);
  }

  return {
    pagos: pagosFilas.flatMap((fila) =>
      fila.deletedAt
        ? [
            {
              id: fila.id,
              concepto: fila.concepto,
              monto: fila.monto,
              fechaPago: fila.fechaPago,
              nota: fila.nota,
              nombreSocio: fila.nombreSocio,
              mes: fila.mes,
              eliminadoEl: formatFechaHoraBogota(fila.deletedAt),
            },
          ]
        : [],
    ),
    movimientos: movimientosFilas.flatMap((fila) =>
      fila.deletedAt
        ? [
            {
              id: fila.id,
              tipo: fila.tipo,
              concepto: fila.concepto,
              monto: fila.monto,
              fecha: fila.fecha,
              motivo: fila.motivo,
              referencia: fila.referencia,
              bolsillo: nombreBolsillo.get(fila.bolsilloId) ?? "Bolsillo eliminado",
              bolsilloDestino: fila.bolsilloDestinoId
                ? (nombreBolsillo.get(fila.bolsilloDestinoId) ?? "Bolsillo eliminado")
                : null,
              eliminadoEl: formatFechaHoraBogota(fila.deletedAt),
            },
          ]
        : [],
    ),
    sorteos: sorteosFilas.flatMap((fila) =>
      fila.deletedAt
        ? [
            {
              id: fila.id,
              mes: fila.mes,
              nombreMes: MESES_PERIODO[fila.mes - 1] ?? `Mes ${fila.mes}`,
              fechaJuego: fila.fechaJuego,
              numeroLoteria: fila.numeroLoteria,
              recaudo: fila.recaudo,
              premio: fila.premio,
              ganancia: fila.ganancia,
              eliminadoEl: formatFechaHoraBogota(fila.deletedAt),
            },
          ]
        : [],
    ),
    prestamos: prestamosFilas.flatMap((fila) =>
      fila.deletedAt
        ? [
            {
              id: fila.id,
              nombreSocio: fila.nombreSocio,
              monto: fila.monto,
              saldoCapital: fila.saldoCapital,
              tasaMensual: fila.tasaMensual,
              fechaDesembolso: fila.fechaDesembolso,
              eliminadoEl: formatFechaHoraBogota(fila.deletedAt),
            },
          ]
        : [],
    ),
    pagosPrestamo: pagosPrestamoFilas.flatMap((fila) =>
      fila.deletedAt
        ? [
            {
              id: fila.id,
              prestamoId: fila.prestamoId,
              nombreSocio: fila.nombreSocio,
              montoPrestamo: fila.montoPrestamo,
              fecha: fila.fecha,
              interes: fila.interes,
              capital: fila.capital,
              eliminadoEl: formatFechaHoraBogota(fila.deletedAt),
            },
          ]
        : [],
    ),
    rifas: rifasFilas.flatMap((fila) =>
      fila.deletedAt
        ? [
            {
              id: fila.id,
              nombre: fila.nombre,
              premio: fila.premio,
              recaudo: fila.recaudo,
              ganancia: fila.ganancia,
              fecha: fila.fecha,
              boletasRestaurables:
                boletasPorRifa.get(`${fila.id}|${fila.deletedAt.getTime()}`) ?? 0,
              eliminadoEl: formatFechaHoraBogota(fila.deletedAt),
            },
          ]
        : [],
    ),
  };
}
