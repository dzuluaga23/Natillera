"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, cuotas, pagos, periodoSocios, periodos, pollaSorteos } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { buscarGanador } from "@/modules/polla/domain/sorteo";
import { type SorteoInput, sorteoSchema } from "@/modules/polla/schema";

export type ResultadoSorteo = { ok: true } | { ok: false; error: string };

function revalidar() {
  revalidatePath("/admin/polla");
  revalidatePath("/admin");
  revalidatePath("/mi/polla");
  revalidatePath("/mi");
  revalidatePath("/admin/liquidacion");
  revalidatePath("/mi/liquidacion");
}

function primerError(issues: { message: string }[] | undefined, respaldo: string) {
  return issues?.[0]?.message ?? respaldo;
}

/**
 * Guarda el resultado de la polla de un mes. El ganador se detecta por las
 * dos últimas cifras de la lotería; el admin puede forzar otro socio activo.
 * `estabaAlDia` se calcula con el pago de polla registrado en la cuota del mes.
 */
export async function guardarSorteo(
  periodoId: string,
  mes: number,
  datos: SorteoInput,
): Promise<ResultadoSorteo> {
  const session = await requireAdmin();

  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return { ok: false, error: "El mes debe estar entre diciembre y noviembre." };
  }

  const parsed = sorteoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [periodo] = await db
    .select({ id: periodos.id, estado: periodos.estado })
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) {
    return { ok: false, error: "El periodo no existe." };
  }

  if (periodo.estado !== "activo") {
    return {
      ok: false,
      error: "Este periodo no está activo. Reábrelo desde Configuración para editarlo.",
    };
  }

  const asignaciones = await db
    .select({
      socioId: periodoSocios.socioId,
      numeroPolla: periodoSocios.numeroPolla,
      estado: periodoSocios.estado,
    })
    .from(periodoSocios)
    .where(and(eq(periodoSocios.periodoId, periodoId), isNull(periodoSocios.deletedAt)));

  const automatico = buscarGanador(asignaciones, parsed.data.numeroLoteria);
  const ganadorId = parsed.data.socioGanadorId || automatico?.socioId || null;

  if (ganadorId) {
    const activo = asignaciones.some(
      (asignacion) => asignacion.socioId === ganadorId && asignacion.estado === "activo",
    );

    if (!activo) {
      return { ok: false, error: "El ganador debe ser un socio activo del periodo." };
    }
  }

  let estabaAlDia = false;

  if (ganadorId) {
    const [cuota] = await db
      .select({ id: cuotas.id })
      .from(cuotas)
      .where(
        and(
          eq(cuotas.periodoId, periodoId),
          eq(cuotas.socioId, ganadorId),
          eq(cuotas.mes, mes),
          isNull(cuotas.deletedAt),
        ),
      )
      .limit(1);

    if (cuota) {
      const [pagoPolla] = await db
        .select({ id: pagos.id })
        .from(pagos)
        .where(
          and(eq(pagos.cuotaId, cuota.id), eq(pagos.concepto, "polla"), isNull(pagos.deletedAt)),
        )
        .limit(1);

      estabaAlDia = Boolean(pagoPolla);
    }
  }

  const { fechaJuego, numeroLoteria, recaudo, premio, ganancia, nota } = parsed.data;

  const [actual] = await db
    .select()
    .from(pollaSorteos)
    .where(
      and(
        eq(pollaSorteos.periodoId, periodoId),
        eq(pollaSorteos.mes, mes),
        isNull(pollaSorteos.deletedAt),
      ),
    )
    .limit(1);

  const valores = {
    fechaJuego,
    numeroLoteria: numeroLoteria || null,
    socioGanadorId: ganadorId,
    estabaAlDia,
    recaudo,
    premio,
    ganancia,
    nota: nota || null,
    updatedAt: new Date(),
  };

  await db.transaction(async (tx) => {
    if (actual) {
      await tx.update(pollaSorteos).set(valores).where(eq(pollaSorteos.id, actual.id));
    } else {
      await tx.insert(pollaSorteos).values({ periodoId, mes, ...valores });
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: actual ? "actualizar" : "crear",
      tabla: "polla_sorteos",
      registroId: actual?.id ?? null,
      antes: actual
        ? {
            fechaJuego: actual.fechaJuego,
            numeroLoteria: actual.numeroLoteria,
            socioGanadorId: actual.socioGanadorId,
            estabaAlDia: actual.estabaAlDia,
            recaudo: actual.recaudo,
            premio: actual.premio,
            ganancia: actual.ganancia,
            nota: actual.nota,
          }
        : null,
      despues: { periodoId, mes, ...valores },
    });
  });

  revalidar();
  return { ok: true };
}

/** Borra lógicamente el resultado de un mes para volverlo a registrar. */
export async function eliminarSorteo(periodoId: string, mes: number): Promise<ResultadoSorteo> {
  const session = await requireAdmin();

  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return { ok: false, error: "El mes debe estar entre diciembre y noviembre." };
  }

  const [periodo] = await db
    .select({ estado: periodos.estado })
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) {
    return { ok: false, error: "El periodo no existe." };
  }

  if (periodo.estado !== "activo") {
    return { ok: false, error: "Solo puedes editar un periodo activo." };
  }

  const [actual] = await db
    .select()
    .from(pollaSorteos)
    .where(
      and(
        eq(pollaSorteos.periodoId, periodoId),
        eq(pollaSorteos.mes, mes),
        isNull(pollaSorteos.deletedAt),
      ),
    )
    .limit(1);

  if (!actual) {
    return { ok: true };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(pollaSorteos)
      .set({ deletedAt: new Date(), deletedBy: session.user.id, updatedAt: new Date() })
      .where(eq(pollaSorteos.id, actual.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "polla_sorteos",
      registroId: actual.id,
      antes: {
        periodoId: actual.periodoId,
        mes: actual.mes,
        numeroLoteria: actual.numeroLoteria,
        recaudo: actual.recaudo,
        premio: actual.premio,
        ganancia: actual.ganancia,
      },
      despues: null,
    });
  });

  revalidar();
  return { ok: true };
}
