"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, periodoSocios, periodos, prestamoPagos, prestamos } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import {
  type PagoPrestamoInput,
  type PrestamoInput,
  pagoPrestamoSchema,
  prestamoSchema,
} from "@/modules/prestamos/schema";

export type ResultadoPrestamo = { ok: true; prestamoId?: string } | { ok: false; error: string };
export type ResultadoPagoPrestamo = { ok: true } | { ok: false; error: string };

function revalidar() {
  revalidatePath("/admin/prestamos");
  revalidatePath("/admin/banco");
  revalidatePath("/admin");
  revalidatePath("/mi/prestamos");
  revalidatePath("/mi");
  revalidatePath("/admin/liquidacion");
  revalidatePath("/mi/liquidacion");
}

function primerError(issues: { message: string }[] | undefined, respaldo: string) {
  return issues?.[0]?.message ?? respaldo;
}

async function contextoEditable(periodoId: string) {
  const [periodo] = await db
    .select({ id: periodos.id, estado: periodos.estado })
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) return { ok: false as const, error: "El periodo no existe." };
  if (periodo.estado !== "activo") {
    return {
      ok: false as const,
      error: "Este periodo no está activo. Reábrelo desde Configuración para editarlo.",
    };
  }

  return { ok: true as const, periodo };
}

async function socioDelPeriodo(periodoId: string, socioId: string) {
  const [asignacion] = await db
    .select({ socioId: periodoSocios.socioId })
    .from(periodoSocios)
    .where(
      and(
        eq(periodoSocios.periodoId, periodoId),
        eq(periodoSocios.socioId, socioId),
        isNull(periodoSocios.deletedAt),
      ),
    )
    .limit(1);

  return asignacion ?? null;
}

/** Registra un préstamo desembolsado a un socio del periodo. */
export async function crearPrestamo(
  periodoId: string,
  datos: PrestamoInput,
): Promise<ResultadoPrestamo> {
  const session = await requireAdmin();
  const parsed = prestamoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const contexto = await contextoEditable(periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const asignacion = await socioDelPeriodo(periodoId, parsed.data.socioId);

  if (!asignacion) {
    return { ok: false, error: "Ese socio no pertenece al periodo." };
  }

  const { socioId, monto, tasaMensual, fechaDesembolso, nota } = parsed.data;

  const prestamoId = await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(prestamos)
      .values({
        periodoId,
        socioId,
        monto,
        tasaMensual,
        fechaDesembolso,
        saldoCapital: monto,
        nota: nota || null,
      })
      .returning({ id: prestamos.id });

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "crear",
      tabla: "prestamos",
      registroId: creado.id,
      antes: null,
      despues: { periodoId, socioId, monto, tasaMensual, fechaDesembolso },
    });

    return creado.id;
  });

  revalidar();
  return { ok: true, prestamoId };
}

/** Edita un préstamo. El capital original solo se cambia si aún no hay abonos. */
export async function actualizarPrestamo(
  prestamoId: string,
  datos: PrestamoInput,
): Promise<ResultadoPrestamo> {
  const session = await requireAdmin();
  const parsed = prestamoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [prestamo] = await db
    .select()
    .from(prestamos)
    .where(and(eq(prestamos.id, prestamoId), isNull(prestamos.deletedAt)))
    .limit(1);

  if (!prestamo) {
    return { ok: false, error: "Ese préstamo no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(prestamo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const asignacion = await socioDelPeriodo(prestamo.periodoId, parsed.data.socioId);

  if (!asignacion) {
    return { ok: false, error: "Ese socio no pertenece al periodo del préstamo." };
  }

  const pagos = await db
    .select({ capital: prestamoPagos.capital })
    .from(prestamoPagos)
    .where(and(eq(prestamoPagos.prestamoId, prestamo.id), isNull(prestamoPagos.deletedAt)));

  const capitalPagado = pagos.reduce((total, pago) => total + pago.capital, 0);
  const { socioId, monto, tasaMensual, fechaDesembolso, nota } = parsed.data;

  if (monto !== prestamo.monto && pagos.length > 0) {
    return {
      ok: false,
      error:
        "Este préstamo ya tiene abonos. Elimina los abonos antes de cambiar el monto original.",
    };
  }

  const saldoCapital = Math.max(0, monto - capitalPagado);

  await db.transaction(async (tx) => {
    await tx
      .update(prestamos)
      .set({
        socioId,
        monto,
        tasaMensual,
        fechaDesembolso,
        saldoCapital,
        nota: nota || null,
        updatedAt: new Date(),
      })
      .where(eq(prestamos.id, prestamo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "prestamos",
      registroId: prestamo.id,
      antes: {
        socioId: prestamo.socioId,
        monto: prestamo.monto,
        tasaMensual: prestamo.tasaMensual,
        fechaDesembolso: prestamo.fechaDesembolso,
        saldoCapital: prestamo.saldoCapital,
        nota: prestamo.nota,
      },
      despues: { socioId, monto, tasaMensual, fechaDesembolso, saldoCapital, nota },
    });
  });

  revalidar();
  return { ok: true, prestamoId: prestamo.id };
}

/** Baja lógica del préstamo y de todos sus abonos. */
export async function eliminarPrestamo(prestamoId: string): Promise<ResultadoPrestamo> {
  const session = await requireAdmin();

  const [prestamo] = await db
    .select()
    .from(prestamos)
    .where(and(eq(prestamos.id, prestamoId), isNull(prestamos.deletedAt)))
    .limit(1);

  if (!prestamo) {
    return { ok: false, error: "Ese préstamo no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(prestamo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  await db.transaction(async (tx) => {
    const ahora = new Date();

    await tx
      .update(prestamos)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(eq(prestamos.id, prestamo.id));

    await tx
      .update(prestamoPagos)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(and(eq(prestamoPagos.prestamoId, prestamo.id), isNull(prestamoPagos.deletedAt)));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "prestamos",
      registroId: prestamo.id,
      antes: {
        periodoId: prestamo.periodoId,
        socioId: prestamo.socioId,
        monto: prestamo.monto,
        saldoCapital: prestamo.saldoCapital,
      },
      despues: null,
    });
  });

  revalidar();
  return { ok: true, prestamoId: prestamo.id };
}

/** Registra un abono: interés (ganancia) y/o capital. */
export async function registrarPagoPrestamo(
  prestamoId: string,
  datos: PagoPrestamoInput,
): Promise<ResultadoPagoPrestamo> {
  const session = await requireAdmin();
  const parsed = pagoPrestamoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [prestamo] = await db
    .select()
    .from(prestamos)
    .where(and(eq(prestamos.id, prestamoId), isNull(prestamos.deletedAt)))
    .limit(1);

  if (!prestamo) {
    return { ok: false, error: "Ese préstamo no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(prestamo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const { fecha, interes, capital, nota } = parsed.data;

  if (capital > prestamo.saldoCapital) {
    return {
      ok: false,
      error: `El abono a capital no puede superar el saldo de ${prestamo.saldoCapital}.`,
    };
  }

  const nuevoSaldo = prestamo.saldoCapital - capital;

  await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(prestamoPagos)
      .values({
        prestamoId: prestamo.id,
        fecha,
        interes,
        capital,
        nota: nota || null,
      })
      .returning({ id: prestamoPagos.id });

    await tx
      .update(prestamos)
      .set({ saldoCapital: nuevoSaldo, updatedAt: new Date() })
      .where(eq(prestamos.id, prestamo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "registrar_pago",
      tabla: "prestamo_pagos",
      registroId: creado.id,
      antes: { saldoCapital: prestamo.saldoCapital },
      despues: { prestamoId: prestamo.id, fecha, interes, capital, saldoCapital: nuevoSaldo },
    });
  });

  revalidar();
  return { ok: true };
}

/** Baja lógica de un abono; devuelve el capital al saldo del préstamo. */
export async function eliminarPagoPrestamo(pagoId: string): Promise<ResultadoPagoPrestamo> {
  const session = await requireAdmin();

  const [pago] = await db
    .select()
    .from(prestamoPagos)
    .where(and(eq(prestamoPagos.id, pagoId), isNull(prestamoPagos.deletedAt)))
    .limit(1);

  if (!pago) {
    return { ok: false, error: "Ese abono no existe o ya fue eliminado." };
  }

  const [prestamo] = await db
    .select()
    .from(prestamos)
    .where(and(eq(prestamos.id, pago.prestamoId), isNull(prestamos.deletedAt)))
    .limit(1);

  if (!prestamo) {
    return { ok: false, error: "El préstamo de ese abono ya no existe." };
  }

  const contexto = await contextoEditable(prestamo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const nuevoSaldo = Math.min(prestamo.monto, prestamo.saldoCapital + pago.capital);

  await db.transaction(async (tx) => {
    const ahora = new Date();

    await tx
      .update(prestamoPagos)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(eq(prestamoPagos.id, pago.id));

    await tx
      .update(prestamos)
      .set({ saldoCapital: nuevoSaldo, updatedAt: ahora })
      .where(eq(prestamos.id, prestamo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar_pago",
      tabla: "prestamo_pagos",
      registroId: pago.id,
      antes: { interes: pago.interes, capital: pago.capital, saldoCapital: prestamo.saldoCapital },
      despues: { prestamoId: prestamo.id, saldoCapital: nuevoSaldo },
    });
  });

  revalidar();
  return { ok: true };
}
