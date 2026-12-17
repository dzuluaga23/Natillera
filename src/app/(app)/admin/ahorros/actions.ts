"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  auditoria,
  configuracionPeriodo,
  cuotas,
  moras,
  pagos,
  periodoSocios,
  periodos,
  socios,
} from "@/db/schema";
import { fechaHoyBogota } from "@/lib/fecha";
import { requireAdmin } from "@/lib/session";
import { calcularDiasAtraso, sugerirMora } from "@/modules/ahorros/domain/mora";
import { CONFIGURACION_AHORRO_DEFECTO } from "@/modules/ahorros/queries";
import { type CuotaInput, cuotaSchema } from "@/modules/ahorros/schema";

export type ResultadoCuota = { ok: true } | { ok: false; error: string };

function revalidar() {
  revalidatePath("/admin/ahorros");
  revalidatePath("/admin");
  revalidatePath("/mi/ahorros");
  revalidatePath("/mi");
  revalidatePath("/admin/liquidacion");
  revalidatePath("/mi/liquidacion");
}

/**
 * Guarda (o corrige) la cuota de un socio para un mes.
 * El pago se registra con su fecha real y la mora queda con el valor sugerido
 * y el valor final que decidió el administrador.
 */
export async function guardarCuota(
  periodoId: string,
  socioId: string,
  mes: number,
  datos: CuotaInput,
): Promise<ResultadoCuota> {
  const session = await requireAdmin();

  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return { ok: false, error: "El mes debe estar entre diciembre y noviembre." };
  }

  const parsed = cuotaSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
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

  const [asignacion] = await db
    .select({
      socioId: periodoSocios.socioId,
      nombre: socios.nombre,
      cuotaBase: periodoSocios.cuotaAhorro,
      estado: periodoSocios.estado,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(
      and(
        eq(periodoSocios.periodoId, periodoId),
        eq(periodoSocios.socioId, socioId),
        isNull(periodoSocios.deletedAt),
      ),
    )
    .limit(1);

  if (!asignacion) {
    return { ok: false, error: "Ese socio no pertenece al periodo seleccionado." };
  }

  const [configFila] = await db
    .select()
    .from(configuracionPeriodo)
    .where(eq(configuracionPeriodo.periodoId, periodoId))
    .limit(1);

  const config = {
    moraBase: configFila?.moraBase ?? CONFIGURACION_AHORRO_DEFECTO.moraBase,
    moraDiasBase: configFila?.moraDiasBase ?? CONFIGURACION_AHORRO_DEFECTO.moraDiasBase,
    moraPorDia: configFila?.moraPorDia ?? CONFIGURACION_AHORRO_DEFECTO.moraPorDia,
    valorPolla: configFila?.valorPolla ?? CONFIGURACION_AHORRO_DEFECTO.valorPolla,
  };

  const {
    valorAhorro,
    fechaLimite,
    fechaPago,
    valorPagado,
    pollaPagada,
    pollaValorPagado,
    pollaFechaPago,
    moraFinal,
    moraPagada,
    nota,
  } = parsed.data;

  const diasAtraso = fechaPago ? calcularDiasAtraso(fechaLimite, fechaPago) : 0;
  const moraSugerida = fechaPago ? sugerirMora(fechaLimite, fechaPago, config).monto : 0;

  await db.transaction(async (tx) => {
    const [cuotaActual] = await tx
      .select()
      .from(cuotas)
      .where(
        and(
          eq(cuotas.periodoId, periodoId),
          eq(cuotas.socioId, socioId),
          eq(cuotas.mes, mes),
          isNull(cuotas.deletedAt),
        ),
      )
      .limit(1);

    const [pagoActual] = cuotaActual
      ? await tx
          .select()
          .from(pagos)
          .where(
            and(
              eq(pagos.cuotaId, cuotaActual.id),
              eq(pagos.concepto, "ahorro"),
              isNull(pagos.deletedAt),
            ),
          )
          .limit(1)
      : [];

    const [moraActual] = cuotaActual
      ? await tx
          .select()
          .from(moras)
          .where(and(eq(moras.cuotaId, cuotaActual.id), isNull(moras.deletedAt)))
          .limit(1)
      : [];

    const [pagoPollaActual] = cuotaActual
      ? await tx
          .select()
          .from(pagos)
          .where(
            and(
              eq(pagos.cuotaId, cuotaActual.id),
              eq(pagos.concepto, "polla"),
              isNull(pagos.deletedAt),
            ),
          )
          .limit(1)
      : [];

    const antes = {
      valorAhorro: cuotaActual?.valorAhorro ?? null,
      valorPolla: cuotaActual?.valorPolla ?? null,
      fechaLimite: cuotaActual?.fechaLimite ?? null,
      pago: pagoActual
        ? {
            id: pagoActual.id,
            monto: pagoActual.monto,
            fechaPago: pagoActual.fechaPago,
            nota: pagoActual.nota,
          }
        : null,
      mora: moraActual
        ? {
            id: moraActual.id,
            diasAtraso: moraActual.diasAtraso,
            montoSugerido: moraActual.montoSugerido,
            montoFinal: moraActual.montoFinal,
            pagada: moraActual.pagada,
          }
        : null,
      polla: pagoPollaActual
        ? {
            id: pagoPollaActual.id,
            monto: pagoPollaActual.monto,
            fechaPago: pagoPollaActual.fechaPago,
          }
        : null,
    };

    const valoresCuota = {
      fechaLimite,
      valorAhorro,
      valorPolla: cuotaActual?.valorPolla ?? config.valorPolla,
      updatedAt: new Date(),
    };

    const cuotaGuardada = cuotaActual
      ? (
          await tx
            .update(cuotas)
            .set(valoresCuota)
            .where(eq(cuotas.id, cuotaActual.id))
            .returning({ id: cuotas.id })
        )[0]
      : (
          await tx
            .insert(cuotas)
            .values({
              periodoId,
              socioId,
              mes,
              ...valoresCuota,
            })
            .returning({ id: cuotas.id })
        )[0];

    if (!cuotaGuardada) {
      throw new Error("No pudimos guardar la cuota.");
    }

    // Un solo pago vigente por cuota: si el admin edita, se actualiza el registro.
    if (pagoActual) {
      if (fechaPago) {
        await tx
          .update(pagos)
          .set({
            monto: valorPagado,
            fechaPago,
            nota: nota || null,
            updatedAt: new Date(),
          })
          .where(eq(pagos.id, pagoActual.id));
      } else {
        await tx
          .update(pagos)
          .set({ deletedAt: new Date(), deletedBy: session.user.id, updatedAt: new Date() })
          .where(eq(pagos.id, pagoActual.id));
      }
    } else if (fechaPago) {
      await tx.insert(pagos).values({
        periodoId,
        socioId,
        cuotaId: cuotaGuardada.id,
        concepto: "ahorro",
        monto: valorPagado,
        fechaPago,
        nota: nota || null,
      });
    }

    if (moraActual) {
      await tx
        .update(moras)
        .set({
          diasAtraso,
          montoSugerido: moraSugerida,
          montoFinal: moraFinal,
          pagada: moraFinal > 0 ? moraPagada : false,
          updatedAt: new Date(),
        })
        .where(eq(moras.id, moraActual.id));
    } else if (moraFinal > 0) {
      await tx.insert(moras).values({
        cuotaId: cuotaGuardada.id,
        diasAtraso,
        montoSugerido: moraSugerida,
        montoFinal: moraFinal,
        pagada: moraPagada,
      });
    }

    // La polla se registra como un pago aparte ligado a la cuota del mes.
    // Así el sorteo puede saber si el ganador estaba al día.
    if (pagoPollaActual) {
      if (pollaPagada && pollaFechaPago) {
        await tx
          .update(pagos)
          .set({
            monto: pollaValorPagado,
            fechaPago: pollaFechaPago,
            updatedAt: new Date(),
          })
          .where(eq(pagos.id, pagoPollaActual.id));
      } else {
        await tx
          .update(pagos)
          .set({ deletedAt: new Date(), deletedBy: session.user.id, updatedAt: new Date() })
          .where(eq(pagos.id, pagoPollaActual.id));
      }
    } else if (pollaPagada && pollaFechaPago) {
      await tx.insert(pagos).values({
        periodoId,
        socioId,
        cuotaId: cuotaGuardada.id,
        concepto: "polla",
        monto: pollaValorPagado,
        fechaPago: pollaFechaPago,
      });
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: cuotaActual ? "actualizar" : "crear",
      tabla: "cuotas",
      registroId: cuotaGuardada.id,
      antes,
      despues: {
        periodoId,
        socioId,
        mes,
        nombreSocio: asignacion.nombre,
        valorAhorro,
        valorPolla: cuotaActual?.valorPolla ?? config.valorPolla,
        fechaLimite,
        pago: fechaPago ? { monto: valorPagado, fechaPago, nota: nota || null } : null,
        polla:
          pollaPagada && pollaFechaPago
            ? { monto: pollaValorPagado, fechaPago: pollaFechaPago }
            : null,
        mora: {
          diasAtraso,
          montoSugerido: moraSugerida,
          montoFinal: moraFinal,
          pagada: moraFinal > 0 ? moraPagada : false,
        },
      },
    });
  });

  revalidar();
  return { ok: true };
}

/** Fecha de hoy del servidor, para el atajo "pagar hoy" del formulario. */
export async function obtenerHoy(): Promise<string> {
  await requireAdmin();
  return fechaHoyBogota();
}
