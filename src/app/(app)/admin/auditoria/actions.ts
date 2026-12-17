"use server";

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  auditoria,
  bolsillos,
  cuotas,
  movimientos,
  pagos,
  periodoSocios,
  periodos,
  pollaSorteos,
  prestamoPagos,
  prestamos,
  rifaBoletas,
  rifas,
  socios,
} from "@/db/schema";
import { requireAdmin } from "@/lib/session";

export type ResultadoRestauracion = { ok: true } | { ok: false; error: string };

function revalidar() {
  const rutas = [
    "/admin/auditoria",
    "/admin",
    "/admin/ahorros",
    "/admin/polla",
    "/admin/prestamos",
    "/admin/rifas",
    "/admin/banco",
    "/admin/socios",
    "/admin/liquidacion",
    "/mi",
    "/mi/ahorros",
    "/mi/prestamos",
    "/mi/rifas",
    "/mi/polla",
    "/mi/liquidacion",
  ];

  for (const ruta of rutas) {
    revalidatePath(ruta);
  }
}

async function contextoEditable(periodoId: string) {
  const [periodo] = await db
    .select({ id: periodos.id, estado: periodos.estado })
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) {
    return { ok: false as const, error: "El periodo no existe." };
  }

  if (periodo.estado !== "activo") {
    return {
      ok: false as const,
      error:
        "Solo puedes restaurar registros en un periodo activo. Reábrelo desde Configuración para editarlo.",
    };
  }

  return { ok: true as const, periodo };
}

async function socioActivoEnPeriodo(periodoId: string, socioId: string): Promise<boolean> {
  const [asignacion] = await db
    .select({ id: periodoSocios.id })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(
      and(
        eq(periodoSocios.periodoId, periodoId),
        eq(periodoSocios.socioId, socioId),
        isNull(periodoSocios.deletedAt),
        isNull(socios.deletedAt),
      ),
    )
    .limit(1);

  return Boolean(asignacion);
}

/** Restaura un pago eliminado al desmarcar "Ya pagó" o quitarlo de la cuota. */
export async function restaurarPago(pagoId: string): Promise<ResultadoRestauracion> {
  const session = await requireAdmin();

  const [pago] = await db
    .select()
    .from(pagos)
    .where(and(eq(pagos.id, pagoId), isNotNull(pagos.deletedAt)))
    .limit(1);

  if (!pago?.deletedAt) {
    return { ok: false, error: "Ese pago no está en la papelera." };
  }

  const eliminadoAt = pago.deletedAt;
  const contexto = await contextoEditable(pago.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  if (!(await socioActivoEnPeriodo(pago.periodoId, pago.socioId))) {
    return {
      ok: false,
      error: "El socio del pago ya no está activo en el periodo. Restáuralo primero en Socios.",
    };
  }

  if (pago.cuotaId) {
    const [cuota] = await db
      .select({ id: cuotas.id })
      .from(cuotas)
      .where(and(eq(cuotas.id, pago.cuotaId), isNull(cuotas.deletedAt)))
      .limit(1);

    if (!cuota) {
      return { ok: false, error: "La cuota asociada al pago ya no existe o está eliminada." };
    }

    const [duplicado] = await db
      .select({ id: pagos.id })
      .from(pagos)
      .where(
        and(
          eq(pagos.cuotaId, pago.cuotaId),
          eq(pagos.concepto, pago.concepto),
          isNull(pagos.deletedAt),
        ),
      )
      .limit(1);

    if (duplicado) {
      return {
        ok: false,
        error:
          "Ya hay un pago vigente de ese concepto para la cuota. Elimínalo antes de restaurar.",
      };
    }
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(pagos)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(pagos.id, pago.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "pagos",
      registroId: pago.id,
      antes: {
        periodoId: pago.periodoId,
        socioId: pago.socioId,
        cuotaId: pago.cuotaId,
        concepto: pago.concepto,
        monto: pago.monto,
        fechaPago: pago.fechaPago,
        nota: pago.nota,
        deletedAt: eliminadoAt,
        deletedBy: pago.deletedBy,
      },
      despues: {
        periodoId: pago.periodoId,
        socioId: pago.socioId,
        cuotaId: pago.cuotaId,
        concepto: pago.concepto,
        monto: pago.monto,
        fechaPago: pago.fechaPago,
        nota: pago.nota,
        restaurado: true,
      },
    });
  });

  revalidar();
  return { ok: true };
}

/** Restaura un movimiento y vuelve a aplicar su efecto en los saldos. */
export async function restaurarMovimiento(movimientoId: string): Promise<ResultadoRestauracion> {
  const session = await requireAdmin();

  const [movimiento] = await db
    .select()
    .from(movimientos)
    .where(and(eq(movimientos.id, movimientoId), isNotNull(movimientos.deletedAt)))
    .limit(1);

  if (!movimiento?.deletedAt) {
    return { ok: false, error: "Ese movimiento no está en la papelera." };
  }

  const eliminadoAt = movimiento.deletedAt;
  const contexto = await contextoEditable(movimiento.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const [origen] = await db
    .select()
    .from(bolsillos)
    .where(
      and(
        eq(bolsillos.id, movimiento.bolsilloId),
        eq(bolsillos.periodoId, movimiento.periodoId),
        isNull(bolsillos.deletedAt),
      ),
    )
    .limit(1);

  if (!origen) {
    return {
      ok: false,
      error: "El bolsillo del movimiento ya no existe o está eliminado.",
    };
  }

  let destino: typeof bolsillos.$inferSelect | null = null;

  if (movimiento.tipo === "transferencia") {
    if (!movimiento.bolsilloDestinoId) {
      return { ok: false, error: "La transferencia no tiene bolsillo destino." };
    }

    const [bolsilloDestino] = await db
      .select()
      .from(bolsillos)
      .where(
        and(
          eq(bolsillos.id, movimiento.bolsilloDestinoId),
          eq(bolsillos.periodoId, movimiento.periodoId),
          isNull(bolsillos.deletedAt),
        ),
      )
      .limit(1);

    if (!bolsilloDestino) {
      return {
        ok: false,
        error: "El bolsillo destino de la transferencia ya no existe o está eliminado.",
      };
    }

    destino = bolsilloDestino;
  }

  if (movimiento.tipo === "egreso" && origen.saldo < movimiento.monto) {
    return {
      ok: false,
      error: "El bolsillo no tiene saldo suficiente para restaurar este egreso.",
    };
  }

  if (movimiento.tipo === "transferencia" && origen.saldo < movimiento.monto) {
    return {
      ok: false,
      error: "El bolsillo origen no tiene saldo suficiente para restaurar esta transferencia.",
    };
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(movimientos)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(movimientos.id, movimiento.id));

    if (movimiento.tipo === "ingreso") {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo + movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, origen.id));
    }

    if (movimiento.tipo === "egreso") {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo - movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, origen.id));
    }

    if (movimiento.tipo === "transferencia" && destino) {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo - movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, origen.id));

      await tx
        .update(bolsillos)
        .set({ saldo: destino.saldo + movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, destino.id));
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "movimientos",
      registroId: movimiento.id,
      antes: {
        periodoId: movimiento.periodoId,
        tipo: movimiento.tipo,
        concepto: movimiento.concepto,
        monto: movimiento.monto,
        bolsilloId: movimiento.bolsilloId,
        bolsilloDestinoId: movimiento.bolsilloDestinoId,
        motivo: movimiento.motivo,
        fecha: movimiento.fecha,
        deletedAt: eliminadoAt,
        deletedBy: movimiento.deletedBy,
      },
      despues: {
        periodoId: movimiento.periodoId,
        tipo: movimiento.tipo,
        concepto: movimiento.concepto,
        monto: movimiento.monto,
        bolsilloId: movimiento.bolsilloId,
        bolsilloDestinoId: movimiento.bolsilloDestinoId,
        motivo: movimiento.motivo,
        fecha: movimiento.fecha,
        restaurado: true,
      },
    });
  });

  revalidar();
  return { ok: true };
}

/** Restaura el resultado de la polla de un mes si sigue libre. */
export async function restaurarSorteo(sorteoId: string): Promise<ResultadoRestauracion> {
  const session = await requireAdmin();

  const [sorteo] = await db
    .select()
    .from(pollaSorteos)
    .where(and(eq(pollaSorteos.id, sorteoId), isNotNull(pollaSorteos.deletedAt)))
    .limit(1);

  if (!sorteo?.deletedAt) {
    return { ok: false, error: "Ese sorteo no está en la papelera." };
  }

  const eliminadoAt = sorteo.deletedAt;
  const contexto = await contextoEditable(sorteo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const [duplicado] = await db
    .select({ id: pollaSorteos.id })
    .from(pollaSorteos)
    .where(
      and(
        eq(pollaSorteos.periodoId, sorteo.periodoId),
        eq(pollaSorteos.mes, sorteo.mes),
        isNull(pollaSorteos.deletedAt),
      ),
    )
    .limit(1);

  if (duplicado) {
    return {
      ok: false,
      error: "Ya hay un sorteo activo para ese mes. Elimínalo antes de restaurar este.",
    };
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(pollaSorteos)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(pollaSorteos.id, sorteo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "polla_sorteos",
      registroId: sorteo.id,
      antes: {
        periodoId: sorteo.periodoId,
        mes: sorteo.mes,
        fechaJuego: sorteo.fechaJuego,
        numeroLoteria: sorteo.numeroLoteria,
        socioGanadorId: sorteo.socioGanadorId,
        recaudo: sorteo.recaudo,
        premio: sorteo.premio,
        ganancia: sorteo.ganancia,
        deletedAt: eliminadoAt,
        deletedBy: sorteo.deletedBy,
      },
      despues: {
        periodoId: sorteo.periodoId,
        mes: sorteo.mes,
        fechaJuego: sorteo.fechaJuego,
        numeroLoteria: sorteo.numeroLoteria,
        socioGanadorId: sorteo.socioGanadorId,
        recaudo: sorteo.recaudo,
        premio: sorteo.premio,
        ganancia: sorteo.ganancia,
        restaurado: true,
      },
    });
  });

  revalidar();
  return { ok: true };
}

/** Restaura un préstamo junto con los abonos que se dieron de baja con él. */
export async function restaurarPrestamo(prestamoId: string): Promise<ResultadoRestauracion> {
  const session = await requireAdmin();

  const [prestamo] = await db
    .select()
    .from(prestamos)
    .where(and(eq(prestamos.id, prestamoId), isNotNull(prestamos.deletedAt)))
    .limit(1);

  if (!prestamo?.deletedAt) {
    return { ok: false, error: "Ese préstamo no está en la papelera." };
  }

  const eliminadoAt = prestamo.deletedAt;
  const contexto = await contextoEditable(prestamo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  if (!(await socioActivoEnPeriodo(prestamo.periodoId, prestamo.socioId))) {
    return {
      ok: false,
      error: "El socio del préstamo ya no está activo en el periodo. Restáuralo primero en Socios.",
    };
  }

  const pagosRestaurables = await db
    .select({
      id: prestamoPagos.id,
      fecha: prestamoPagos.fecha,
      interes: prestamoPagos.interes,
      capital: prestamoPagos.capital,
    })
    .from(prestamoPagos)
    .where(
      and(eq(prestamoPagos.prestamoId, prestamo.id), eq(prestamoPagos.deletedAt, eliminadoAt)),
    );

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(prestamos)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(prestamos.id, prestamo.id));

    if (pagosRestaurables.length > 0) {
      await tx
        .update(prestamoPagos)
        .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
        .where(
          and(eq(prestamoPagos.prestamoId, prestamo.id), eq(prestamoPagos.deletedAt, eliminadoAt)),
        );
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "prestamos",
      registroId: prestamo.id,
      antes: {
        periodoId: prestamo.periodoId,
        socioId: prestamo.socioId,
        monto: prestamo.monto,
        tasaMensual: prestamo.tasaMensual,
        fechaDesembolso: prestamo.fechaDesembolso,
        saldoCapital: prestamo.saldoCapital,
        pagos: pagosRestaurables,
        deletedAt: eliminadoAt,
        deletedBy: prestamo.deletedBy,
      },
      despues: {
        periodoId: prestamo.periodoId,
        socioId: prestamo.socioId,
        monto: prestamo.monto,
        tasaMensual: prestamo.tasaMensual,
        fechaDesembolso: prestamo.fechaDesembolso,
        saldoCapital: prestamo.saldoCapital,
        pagosRestaurados: pagosRestaurables.map((pago) => pago.id),
        restaurado: true,
      },
    });

    if (pagosRestaurables.length > 0) {
      await tx.insert(auditoria).values(
        pagosRestaurables.map((pago) => ({
          usuarioId: session.user.id,
          accion: "restaurar",
          tabla: "prestamo_pagos",
          registroId: pago.id,
          antes: {
            prestamoId: prestamo.id,
            ...pago,
            deletedAt: eliminadoAt,
            deletedBy: prestamo.deletedBy,
          },
          despues: {
            prestamoId: prestamo.id,
            ...pago,
            restaurado: true,
          },
        })),
      );
    }
  });

  revalidar();
  return { ok: true };
}

/** Restaura un abono individual y devuelve su capital al saldo del préstamo. */
export async function restaurarPagoPrestamo(pagoId: string): Promise<ResultadoRestauracion> {
  const session = await requireAdmin();

  const [pago] = await db
    .select()
    .from(prestamoPagos)
    .where(and(eq(prestamoPagos.id, pagoId), isNotNull(prestamoPagos.deletedAt)))
    .limit(1);

  if (!pago?.deletedAt) {
    return { ok: false, error: "Ese abono no está en la papelera." };
  }

  const eliminadoAt = pago.deletedAt;
  const [prestamo] = await db
    .select()
    .from(prestamos)
    .where(and(eq(prestamos.id, pago.prestamoId), isNull(prestamos.deletedAt)))
    .limit(1);

  if (!prestamo) {
    return {
      ok: false,
      error:
        "El préstamo de ese abono está eliminado. Restaura primero el préstamo desde la papelera.",
    };
  }

  const contexto = await contextoEditable(prestamo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  if (!(await socioActivoEnPeriodo(prestamo.periodoId, prestamo.socioId))) {
    return {
      ok: false,
      error: "El socio del préstamo ya no está activo en el periodo. Restáuralo primero en Socios.",
    };
  }

  const nuevoSaldo = prestamo.saldoCapital + pago.capital;

  if (nuevoSaldo > prestamo.monto) {
    return {
      ok: false,
      error: "Restaurar este abono superaría el monto original del préstamo.",
    };
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(prestamoPagos)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(prestamoPagos.id, pago.id));

    await tx
      .update(prestamos)
      .set({ saldoCapital: nuevoSaldo, updatedAt: ahora })
      .where(eq(prestamos.id, prestamo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "prestamo_pagos",
      registroId: pago.id,
      antes: {
        prestamoId: prestamo.id,
        fecha: pago.fecha,
        interes: pago.interes,
        capital: pago.capital,
        saldoCapital: prestamo.saldoCapital,
        deletedAt: eliminadoAt,
        deletedBy: pago.deletedBy,
      },
      despues: {
        prestamoId: prestamo.id,
        fecha: pago.fecha,
        interes: pago.interes,
        capital: pago.capital,
        saldoCapital: nuevoSaldo,
        restaurado: true,
      },
    });
  });

  revalidar();
  return { ok: true };
}

/** Restaura una rifa y las boletas que se dieron de baja junto con ella. */
export async function restaurarRifa(rifaId: string): Promise<ResultadoRestauracion> {
  const session = await requireAdmin();

  const [rifa] = await db
    .select()
    .from(rifas)
    .where(and(eq(rifas.id, rifaId), isNotNull(rifas.deletedAt)))
    .limit(1);

  if (!rifa?.deletedAt) {
    return { ok: false, error: "Esa rifa no está en la papelera." };
  }

  const eliminadoAt = rifa.deletedAt;
  const contexto = await contextoEditable(rifa.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const [boletaActiva] = await db
    .select({ id: rifaBoletas.id })
    .from(rifaBoletas)
    .where(and(eq(rifaBoletas.rifaId, rifa.id), isNull(rifaBoletas.deletedAt)))
    .limit(1);

  if (boletaActiva) {
    return {
      ok: false,
      error: "La rifa ya tiene boletas activas; no se puede restaurar la versión eliminada.",
    };
  }

  const boletasRestaurables = await db
    .select({ id: rifaBoletas.id })
    .from(rifaBoletas)
    .where(and(eq(rifaBoletas.rifaId, rifa.id), eq(rifaBoletas.deletedAt, eliminadoAt)));

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(rifas)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(rifas.id, rifa.id));

    if (boletasRestaurables.length > 0) {
      await tx
        .update(rifaBoletas)
        .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
        .where(and(eq(rifaBoletas.rifaId, rifa.id), eq(rifaBoletas.deletedAt, eliminadoAt)));
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "rifas",
      registroId: rifa.id,
      antes: {
        periodoId: rifa.periodoId,
        nombre: rifa.nombre,
        premio: rifa.premio,
        valorBoleta: rifa.valorBoleta,
        fecha: rifa.fecha,
        recaudo: rifa.recaudo,
        ganancia: rifa.ganancia,
        boletas: boletasRestaurables.length,
        deletedAt: eliminadoAt,
        deletedBy: rifa.deletedBy,
      },
      despues: {
        periodoId: rifa.periodoId,
        nombre: rifa.nombre,
        premio: rifa.premio,
        valorBoleta: rifa.valorBoleta,
        fecha: rifa.fecha,
        recaudo: rifa.recaudo,
        ganancia: rifa.ganancia,
        boletasRestauradas: boletasRestaurables.length,
        restaurado: true,
      },
    });
  });

  revalidar();
  return { ok: true };
}
