import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  bolsillos,
  cuotas,
  moras,
  movimientos,
  pagos,
  periodos,
  pollaSorteos,
  prestamoPagos,
  prestamos,
  rifaBoletas,
  rifas,
} from "@/db/schema";
import {
  type ComponentesConciliacion,
  type Conciliacion,
  calcularConciliacion,
} from "./domain/conciliacion";

export type BolsilloVista = {
  id: string;
  nombre: string;
  tipo: "efectivo" | "banco" | "billetera" | "otro";
  saldo: number;
  activo: boolean;
  nota: string | null;
};

export type MovimientoVista = {
  id: string;
  bolsilloId: string;
  bolsillo: string;
  tipo: "ingreso" | "egreso" | "transferencia";
  monto: number;
  bolsilloDestinoId: string | null;
  bolsilloDestino: string | null;
  concepto: string;
  referencia: string | null;
  motivo: string | null;
  fecha: string;
};

export type BancoVista = {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  bolsillos: BolsilloVista[];
  movimientos: MovimientoVista[];
  componentes: ComponentesConciliacion;
  conciliacion: Conciliacion;
  cartera: number;
  resumen: {
    totalBolsillos: number;
    activos: number;
    totalMovimientos: number;
  };
};

export async function cargarBanco(periodoId: string): Promise<BancoVista | null> {
  const [periodo] = await db
    .select()
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) return null;

  const bolsillosGuardados = await db
    .select()
    .from(bolsillos)
    .where(and(eq(bolsillos.periodoId, periodo.id), isNull(bolsillos.deletedAt)))
    .orderBy(asc(bolsillos.nombre));

  const movimientosGuardados = await db
    .select({
      id: movimientos.id,
      bolsilloId: movimientos.bolsilloId,
      bolsillo: bolsillos.nombre,
      tipo: movimientos.tipo,
      monto: movimientos.monto,
      bolsilloDestinoId: movimientos.bolsilloDestinoId,
      concepto: movimientos.concepto,
      referencia: movimientos.referencia,
      motivo: movimientos.motivo,
      fecha: movimientos.fecha,
    })
    .from(movimientos)
    .innerJoin(bolsillos, eq(movimientos.bolsilloId, bolsillos.id))
    .where(and(eq(movimientos.periodoId, periodo.id), isNull(movimientos.deletedAt)))
    .orderBy(desc(movimientos.fecha), desc(movimientos.createdAt));

  const nombresBolsillo = new Map(bolsillosGuardados.map((fila) => [fila.id, fila.nombre]));

  const movimientosVista: MovimientoVista[] = movimientosGuardados.map((fila) => ({
    id: fila.id,
    bolsilloId: fila.bolsilloId,
    bolsillo: fila.bolsillo,
    tipo: fila.tipo === "ingreso" || fila.tipo === "transferencia" ? fila.tipo : "egreso",
    monto: fila.monto,
    bolsilloDestinoId: fila.bolsilloDestinoId,
    bolsilloDestino: fila.bolsilloDestinoId
      ? (nombresBolsillo.get(fila.bolsilloDestinoId) ?? null)
      : null,
    concepto: fila.concepto,
    referencia: fila.referencia,
    motivo: fila.motivo,
    fecha: fila.fecha,
  }));

  const pagosGuardados = await db
    .select({ monto: pagos.monto, concepto: pagos.concepto })
    .from(pagos)
    .where(and(eq(pagos.periodoId, periodo.id), isNull(pagos.deletedAt)));

  let ahorros = 0;
  let polla = 0;

  for (const pago of pagosGuardados) {
    if (pago.concepto === "ahorro") ahorros += pago.monto;
    if (pago.concepto === "polla") polla += pago.monto;
  }

  const morasGuardadas = await db
    .select({ montoFinal: moras.montoFinal })
    .from(moras)
    .innerJoin(cuotas, eq(moras.cuotaId, cuotas.id))
    .where(
      and(
        eq(cuotas.periodoId, periodo.id),
        eq(moras.pagada, true),
        isNull(moras.deletedAt),
        isNull(cuotas.deletedAt),
      ),
    );

  const mora = morasGuardadas.reduce((total, fila) => total + fila.montoFinal, 0);

  const rifasGuardadas = await db
    .select({ id: rifas.id, valorBoleta: rifas.valorBoleta, premio: rifas.premio })
    .from(rifas)
    .where(and(eq(rifas.periodoId, periodo.id), isNull(rifas.deletedAt)));

  const idsRifas = rifasGuardadas.map((rifa) => rifa.id);

  const boletasPagadas =
    idsRifas.length > 0
      ? await db
          .select({ rifaId: rifaBoletas.rifaId, numero: rifaBoletas.numero })
          .from(rifaBoletas)
          .where(
            and(
              inArray(rifaBoletas.rifaId, idsRifas),
              eq(rifaBoletas.pagada, true),
              isNull(rifaBoletas.deletedAt),
            ),
          )
      : [];

  const valorPorRifa = new Map(rifasGuardadas.map((rifa) => [rifa.id, rifa.valorBoleta]));
  const rifasPagadas = boletasPagadas.reduce(
    (total, boleta) => total + (valorPorRifa.get(boleta.rifaId) ?? 0),
    0,
  );
  const premiosRifas = rifasGuardadas.reduce((total, rifa) => total + rifa.premio, 0);

  const sorteosGuardados = await db
    .select({ premio: pollaSorteos.premio })
    .from(pollaSorteos)
    .where(and(eq(pollaSorteos.periodoId, periodo.id), isNull(pollaSorteos.deletedAt)));

  const premiosPolla = sorteosGuardados.reduce((total, sorteo) => total + sorteo.premio, 0);

  const prestamosGuardados = await db
    .select({ id: prestamos.id, monto: prestamos.monto, saldoCapital: prestamos.saldoCapital })
    .from(prestamos)
    .where(and(eq(prestamos.periodoId, periodo.id), isNull(prestamos.deletedAt)));

  const idsPrestamos = prestamosGuardados.map((prestamo) => prestamo.id);

  const pagosPrestamo =
    idsPrestamos.length > 0
      ? await db
          .select({ interes: prestamoPagos.interes, capital: prestamoPagos.capital })
          .from(prestamoPagos)
          .where(
            and(inArray(prestamoPagos.prestamoId, idsPrestamos), isNull(prestamoPagos.deletedAt)),
          )
      : [];

  const intereses = pagosPrestamo.reduce((total, pago) => total + pago.interes, 0);
  const capitalRecuperado = pagosPrestamo.reduce((total, pago) => total + pago.capital, 0);
  const capitalPrestado = prestamosGuardados.reduce((total, prestamo) => total + prestamo.monto, 0);
  const cartera = prestamosGuardados.reduce((total, prestamo) => total + prestamo.saldoCapital, 0);

  let otrosIngresos = 0;
  let otrosEgresos = 0;

  for (const movimiento of movimientosVista) {
    if (!["gasto", "ajuste", "otro"].includes(movimiento.concepto)) continue;
    if (movimiento.tipo === "ingreso") otrosIngresos += movimiento.monto;
    if (movimiento.tipo === "egreso") otrosEgresos += movimiento.monto;
  }

  const componentes: ComponentesConciliacion = {
    ahorros,
    polla,
    rifas: rifasPagadas,
    mora,
    intereses,
    capitalRecuperado,
    premiosPolla,
    premiosRifas,
    capitalPrestado,
    otrosIngresos,
    otrosEgresos,
  };

  const enBolsillos = bolsillosGuardados.reduce((total, bolsillo) => total + bolsillo.saldo, 0);

  return {
    periodo: {
      id: periodo.id,
      nombre: periodo.nombre,
      fechaInicio: periodo.fechaInicio,
      fechaFin: periodo.fechaFin,
      estado: periodo.estado,
    },
    bolsillos: bolsillosGuardados.map((bolsillo) => ({
      id: bolsillo.id,
      nombre: bolsillo.nombre,
      tipo:
        bolsillo.tipo === "banco" || bolsillo.tipo === "billetera" || bolsillo.tipo === "otro"
          ? bolsillo.tipo
          : "efectivo",
      saldo: bolsillo.saldo,
      activo: bolsillo.activo,
      nota: bolsillo.nota,
    })),
    movimientos: movimientosVista,
    componentes,
    conciliacion: calcularConciliacion(componentes, enBolsillos),
    cartera,
    resumen: {
      totalBolsillos: bolsillosGuardados.length,
      activos: bolsillosGuardados.filter((bolsillo) => bolsillo.activo).length,
      totalMovimientos: movimientosVista.length,
    },
  };
}
