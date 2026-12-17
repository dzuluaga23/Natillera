"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, bolsillos, movimientos, periodos } from "@/db/schema";
import { fechaHoyBogota } from "@/lib/fecha";
import { requireAdmin } from "@/lib/session";
import {
  type AjusteSaldoInput,
  ajusteSaldoSchema,
  type BolsilloInput,
  bolsilloSchema,
  type MovimientoInput,
  movimientoSchema,
} from "@/modules/banco/schema";

export type ResultadoBolsillo = { ok: true; bolsilloId?: string } | { ok: false; error: string };
export type ResultadoMovimiento = { ok: true } | { ok: false; error: string };

function revalidar() {
  revalidatePath("/admin/banco");
  revalidatePath("/admin");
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

async function bolsilloDelPeriodo(periodoId: string, bolsilloId: string) {
  const [bolsillo] = await db
    .select()
    .from(bolsillos)
    .where(
      and(
        eq(bolsillos.id, bolsilloId),
        eq(bolsillos.periodoId, periodoId),
        isNull(bolsillos.deletedAt),
      ),
    )
    .limit(1);

  return bolsillo ?? null;
}

export async function crearBolsillo(
  periodoId: string,
  datos: BolsilloInput,
): Promise<ResultadoBolsillo> {
  const session = await requireAdmin();
  const parsed = bolsilloSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const contexto = await contextoEditable(periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const [existente] = await db
    .select({ id: bolsillos.id })
    .from(bolsillos)
    .where(
      and(
        eq(bolsillos.periodoId, periodoId),
        eq(bolsillos.nombre, parsed.data.nombre),
        isNull(bolsillos.deletedAt),
      ),
    )
    .limit(1);

  if (existente) {
    return { ok: false, error: "Ya existe un bolsillo con ese nombre en el periodo." };
  }

  const bolsilloId = await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(bolsillos)
      .values({
        periodoId,
        nombre: parsed.data.nombre,
        tipo: parsed.data.tipo,
        activo: parsed.data.activo,
        nota: parsed.data.nota || null,
      })
      .returning({ id: bolsillos.id });

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "crear",
      tabla: "bolsillos",
      registroId: creado.id,
      antes: null,
      despues: { periodoId, ...parsed.data },
    });

    return creado.id;
  });

  revalidar();
  return { ok: true, bolsilloId };
}

export async function actualizarBolsillo(
  bolsilloId: string,
  datos: BolsilloInput,
): Promise<ResultadoBolsillo> {
  const session = await requireAdmin();
  const parsed = bolsilloSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [bolsillo] = await db
    .select()
    .from(bolsillos)
    .where(and(eq(bolsillos.id, bolsilloId), isNull(bolsillos.deletedAt)))
    .limit(1);

  if (!bolsillo) {
    return { ok: false, error: "Ese bolsillo no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(bolsillo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const [existente] = await db
    .select({ id: bolsillos.id })
    .from(bolsillos)
    .where(
      and(
        eq(bolsillos.periodoId, bolsillo.periodoId),
        eq(bolsillos.nombre, parsed.data.nombre),
        ne(bolsillos.id, bolsillo.id),
        isNull(bolsillos.deletedAt),
      ),
    )
    .limit(1);

  if (existente) {
    return { ok: false, error: "Ya existe otro bolsillo con ese nombre." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(bolsillos)
      .set({
        nombre: parsed.data.nombre,
        tipo: parsed.data.tipo,
        activo: parsed.data.activo,
        nota: parsed.data.nota || null,
        updatedAt: new Date(),
      })
      .where(eq(bolsillos.id, bolsillo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "bolsillos",
      registroId: bolsillo.id,
      antes: {
        nombre: bolsillo.nombre,
        tipo: bolsillo.tipo,
        activo: bolsillo.activo,
        nota: bolsillo.nota,
      },
      despues: parsed.data,
    });
  });

  revalidar();
  return { ok: true, bolsilloId: bolsillo.id };
}

/** Corrige el saldo real de un bolsillo y deja el ajuste como movimiento auditado. */
export async function ajustarSaldoBolsillo(
  bolsilloId: string,
  datos: AjusteSaldoInput,
): Promise<ResultadoMovimiento> {
  const session = await requireAdmin();
  const parsed = ajusteSaldoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [bolsillo] = await db
    .select()
    .from(bolsillos)
    .where(and(eq(bolsillos.id, bolsilloId), isNull(bolsillos.deletedAt)))
    .limit(1);

  if (!bolsillo) {
    return { ok: false, error: "Ese bolsillo no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(bolsillo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const diferencia = parsed.data.nuevoSaldo - bolsillo.saldo;

  if (diferencia === 0) {
    return { ok: true };
  }

  const tipo = diferencia > 0 ? "ingreso" : "egreso";
  const monto = Math.abs(diferencia);

  await db.transaction(async (tx) => {
    const [movimiento] = await tx
      .insert(movimientos)
      .values({
        periodoId: bolsillo.periodoId,
        bolsilloId: bolsillo.id,
        tipo,
        monto,
        concepto: "ajuste",
        motivo: parsed.data.motivo,
        fecha: fechaHoyBogota(),
      })
      .returning({ id: movimientos.id });

    await tx
      .update(bolsillos)
      .set({ saldo: parsed.data.nuevoSaldo, updatedAt: new Date() })
      .where(eq(bolsillos.id, bolsillo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "ajustar_saldo",
      tabla: "bolsillos",
      registroId: bolsillo.id,
      antes: { saldo: bolsillo.saldo },
      despues: {
        saldo: parsed.data.nuevoSaldo,
        motivo: parsed.data.motivo,
        movimientoId: movimiento.id,
      },
    });
  });

  revalidar();
  return { ok: true };
}

/** Un bolsillo solo se elimina cuando ya no tiene dinero. */
export async function eliminarBolsillo(bolsilloId: string): Promise<ResultadoBolsillo> {
  const session = await requireAdmin();

  const [bolsillo] = await db
    .select()
    .from(bolsillos)
    .where(and(eq(bolsillos.id, bolsilloId), isNull(bolsillos.deletedAt)))
    .limit(1);

  if (!bolsillo) {
    return { ok: false, error: "Ese bolsillo no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(bolsillo.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  if (bolsillo.saldo !== 0) {
    return {
      ok: false,
      error: "Transfiere o ajusta el saldo a cero antes de eliminar el bolsillo.",
    };
  }

  await db.transaction(async (tx) => {
    const ahora = new Date();

    await tx
      .update(bolsillos)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(eq(bolsillos.id, bolsillo.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "bolsillos",
      registroId: bolsillo.id,
      antes: { nombre: bolsillo.nombre, tipo: bolsillo.tipo, saldo: bolsillo.saldo },
      despues: null,
    });
  });

  revalidar();
  return { ok: true, bolsilloId: bolsillo.id };
}

export async function crearMovimiento(
  periodoId: string,
  datos: MovimientoInput,
): Promise<ResultadoMovimiento> {
  const session = await requireAdmin();
  const parsed = movimientoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const contexto = await contextoEditable(periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const origen = await bolsilloDelPeriodo(periodoId, parsed.data.bolsilloId);

  if (!origen) {
    return { ok: false, error: "El bolsillo de origen no pertenece al periodo." };
  }

  if (!origen.activo) {
    return { ok: false, error: "El bolsillo de origen está inactivo." };
  }

  const destino =
    parsed.data.tipo === "transferencia"
      ? await bolsilloDelPeriodo(periodoId, parsed.data.bolsilloDestinoId)
      : null;

  if (parsed.data.tipo === "transferencia" && !destino) {
    return { ok: false, error: "El bolsillo destino no pertenece al periodo." };
  }

  if (destino && !destino.activo) {
    return { ok: false, error: "El bolsillo destino está inactivo." };
  }

  if (parsed.data.tipo === "egreso" && origen.saldo < parsed.data.monto) {
    return {
      ok: false,
      error: `El bolsillo ${origen.nombre} solo tiene ${origen.saldo} disponible.`,
    };
  }

  if (parsed.data.tipo === "transferencia" && origen.saldo < parsed.data.monto) {
    return {
      ok: false,
      error: `El bolsillo ${origen.nombre} solo tiene ${origen.saldo} disponible.`,
    };
  }

  await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(movimientos)
      .values({
        periodoId,
        bolsilloId: origen.id,
        tipo: parsed.data.tipo,
        monto: parsed.data.monto,
        bolsilloDestinoId: destino?.id ?? null,
        concepto: parsed.data.concepto,
        referencia: parsed.data.referencia || null,
        motivo: parsed.data.motivo || null,
        fecha: parsed.data.fecha,
      })
      .returning({ id: movimientos.id });

    if (parsed.data.tipo === "ingreso") {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo + parsed.data.monto, updatedAt: new Date() })
        .where(eq(bolsillos.id, origen.id));
    }

    if (parsed.data.tipo === "egreso") {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo - parsed.data.monto, updatedAt: new Date() })
        .where(eq(bolsillos.id, origen.id));
    }

    if (destino) {
      await tx
        .update(bolsillos)
        .set({ saldo: destino.saldo + parsed.data.monto, updatedAt: new Date() })
        .where(eq(bolsillos.id, destino.id));

      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo - parsed.data.monto, updatedAt: new Date() })
        .where(eq(bolsillos.id, origen.id));
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "crear",
      tabla: "movimientos",
      registroId: creado.id,
      antes: null,
      despues: { periodoId, ...parsed.data },
    });
  });

  revalidar();
  return { ok: true };
}

/** Baja lógica de un movimiento: revierte su efecto en los saldos. */
export async function eliminarMovimiento(movimientoId: string): Promise<ResultadoMovimiento> {
  const session = await requireAdmin();

  const [movimiento] = await db
    .select()
    .from(movimientos)
    .where(and(eq(movimientos.id, movimientoId), isNull(movimientos.deletedAt)))
    .limit(1);

  if (!movimiento) {
    return { ok: false, error: "Ese movimiento no existe o ya fue eliminado." };
  }

  const contexto = await contextoEditable(movimiento.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const origen = await bolsilloDelPeriodo(movimiento.periodoId, movimiento.bolsilloId);
  const destino = movimiento.bolsilloDestinoId
    ? await bolsilloDelPeriodo(movimiento.periodoId, movimiento.bolsilloDestinoId)
    : null;

  if (!origen) {
    return { ok: false, error: "El bolsillo del movimiento ya no existe." };
  }

  if (movimiento.tipo === "ingreso" && origen.saldo < movimiento.monto) {
    return {
      ok: false,
      error: "El bolsillo ya no tiene saldo suficiente para revertir este ingreso.",
    };
  }

  if (movimiento.tipo === "transferencia") {
    if (!destino) {
      return { ok: false, error: "El bolsillo destino del movimiento ya no existe." };
    }

    if (destino.saldo < movimiento.monto) {
      return {
        ok: false,
        error: "El bolsillo destino ya no tiene saldo suficiente para revertir la transferencia.",
      };
    }
  }

  await db.transaction(async (tx) => {
    const ahora = new Date();

    await tx
      .update(movimientos)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(eq(movimientos.id, movimiento.id));

    if (movimiento.tipo === "ingreso") {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo - movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, origen.id));
    }

    if (movimiento.tipo === "egreso") {
      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo + movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, origen.id));
    }

    if (movimiento.tipo === "transferencia" && destino) {
      await tx
        .update(bolsillos)
        .set({ saldo: destino.saldo - movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, destino.id));

      await tx
        .update(bolsillos)
        .set({ saldo: origen.saldo + movimiento.monto, updatedAt: ahora })
        .where(eq(bolsillos.id, origen.id));
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "movimientos",
      registroId: movimiento.id,
      antes: {
        tipo: movimiento.tipo,
        monto: movimiento.monto,
        bolsilloId: movimiento.bolsilloId,
        bolsilloDestinoId: movimiento.bolsilloDestinoId,
      },
      despues: null,
    });
  });

  revalidar();
  return { ok: true };
}
