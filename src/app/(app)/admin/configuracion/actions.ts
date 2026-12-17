"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, configuracionPeriodo, periodos } from "@/db/schema";
import { calcularPeriodo } from "@/lib/periods";
import { requireAdmin } from "@/lib/session";
import { CONFIGURACION_AHORRO_DEFECTO } from "@/modules/ahorros/queries";
import {
  type ConfiguracionInput,
  configuracionSchema,
  type EstadoPeriodo,
  estadoPeriodoSchema,
  type NuevoPeriodoInput,
  nuevoPeriodoSchema,
} from "@/modules/periodos/schema";

export type ResultadoPeriodo = { ok: true; periodoId?: string } | { ok: false; error: string };

function revalidarPeriodos() {
  revalidatePath("/admin/configuracion");
  revalidatePath("/admin/ahorros");
  revalidatePath("/admin/socios");
  revalidatePath("/admin");
  revalidatePath("/mi");
  revalidatePath("/mi/ahorros");
  revalidatePath("/admin/liquidacion");
  revalidatePath("/mi/liquidacion");
}

function primerError(issues: { message: string }[] | undefined, respaldo: string) {
  return issues?.[0]?.message ?? respaldo;
}

export async function guardarConfiguracion(
  periodoId: string,
  datos: ConfiguracionInput,
): Promise<ResultadoPeriodo> {
  const session = await requireAdmin();
  const parsed = configuracionSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [periodo] = await db
    .select({ id: periodos.id, estado: periodos.estado, nombre: periodos.nombre })
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) {
    return { ok: false, error: "El periodo no existe." };
  }

  if (periodo.estado !== "activo") {
    return {
      ok: false,
      error: "Solo puedes editar la configuración de un periodo activo. Reábrelo primero.",
    };
  }

  const [actual] = await db
    .select()
    .from(configuracionPeriodo)
    .where(eq(configuracionPeriodo.periodoId, periodoId))
    .limit(1);

  const valores = { ...parsed.data, updatedAt: new Date() };

  await db.transaction(async (tx) => {
    if (actual) {
      await tx
        .update(configuracionPeriodo)
        .set(valores)
        .where(eq(configuracionPeriodo.id, actual.id));
    } else {
      await tx.insert(configuracionPeriodo).values({ periodoId, ...valores });
    }

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: actual ? "actualizar" : "crear",
      tabla: "configuracion_periodo",
      registroId: actual?.id ?? periodoId,
      antes: actual
        ? {
            diaPago: actual.diaPago,
            moraBase: actual.moraBase,
            moraDiasBase: actual.moraDiasBase,
            moraPorDia: actual.moraPorDia,
            valorPolla: actual.valorPolla,
            interesPrestamo: actual.interesPrestamo,
          }
        : null,
      despues: parsed.data,
    });
  });

  revalidarPeriodos();
  return { ok: true };
}

export async function crearPeriodo(datos: NuevoPeriodoInput): Promise<ResultadoPeriodo> {
  const session = await requireAdmin();
  const parsed = nuevoPeriodoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const { anioInicio, cerrarActivo } = parsed.data;
  const calculado = calcularPeriodo(anioInicio, CONFIGURACION_AHORRO_DEFECTO.diaPago);

  const [existente] = await db
    .select({ id: periodos.id })
    .from(periodos)
    .where(eq(periodos.nombre, calculado.nombre))
    .limit(1);

  if (existente) {
    return { ok: false, error: `El periodo ${calculado.nombre} ya existe.` };
  }

  const [activo] = await db
    .select({ id: periodos.id, nombre: periodos.nombre })
    .from(periodos)
    .where(and(eq(periodos.estado, "activo"), isNull(periodos.deletedAt)))
    .limit(1);

  if (activo && !cerrarActivo) {
    return {
      ok: false,
      error: `Ya hay un periodo activo (${activo.nombre}). Marca la opción para pasarlo a en liquidación antes de crear el nuevo.`,
    };
  }

  let nuevoId = "";

  await db.transaction(async (tx) => {
    if (activo && cerrarActivo) {
      await tx
        .update(periodos)
        .set({ estado: "en_liquidacion", updatedAt: new Date() })
        .where(eq(periodos.id, activo.id));

      await tx.insert(auditoria).values({
        usuarioId: session.user.id,
        accion: "actualizar",
        tabla: "periodos",
        registroId: activo.id,
        antes: { estado: "activo" },
        despues: { estado: "en_liquidacion", motivo: "apertura de un nuevo periodo" },
      });
    }

    const [nuevo] = await tx
      .insert(periodos)
      .values({
        nombre: calculado.nombre,
        fechaInicio: calculado.fechaInicio,
        fechaFin: calculado.fechaFin,
        estado: "activo",
      })
      .returning({ id: periodos.id });

    nuevoId = nuevo.id;

    await tx.insert(configuracionPeriodo).values({
      periodoId: nuevo.id,
      ...CONFIGURACION_AHORRO_DEFECTO,
    });

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "crear",
      tabla: "periodos",
      registroId: nuevo.id,
      despues: {
        nombre: calculado.nombre,
        fechaInicio: calculado.fechaInicio,
        fechaFin: calculado.fechaFin,
        estado: "activo",
        configuracion: CONFIGURACION_AHORRO_DEFECTO,
      },
    });
  });

  revalidarPeriodos();
  revalidatePath("/login");
  return { ok: true, periodoId: nuevoId };
}

const TRANSICIONES: Record<EstadoPeriodo, EstadoPeriodo[]> = {
  activo: ["en_liquidacion"],
  en_liquidacion: ["cerrado", "activo"],
  cerrado: ["activo"],
};

export async function cambiarEstadoPeriodo(
  periodoId: string,
  datos: { estado: EstadoPeriodo; confirmar: boolean },
): Promise<ResultadoPeriodo> {
  const session = await requireAdmin();
  const parsed = estadoPeriodoSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [periodo] = await db
    .select()
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) {
    return { ok: false, error: "El periodo no existe." };
  }

  const { estado, confirmar } = parsed.data;

  if (periodo.estado === estado) {
    return { ok: true };
  }

  if (!TRANSICIONES[periodo.estado as EstadoPeriodo]?.includes(estado)) {
    return {
      ok: false,
      error: `No se puede pasar de ${periodo.estado} a ${estado} directamente.`,
    };
  }

  if (estado === "activo") {
    if (!confirmar) {
      return { ok: false, error: "Confirma que quieres reabrir el periodo." };
    }

    const [otroActivo] = await db
      .select({ id: periodos.id, nombre: periodos.nombre })
      .from(periodos)
      .where(and(eq(periodos.estado, "activo"), isNull(periodos.deletedAt)))
      .limit(1);

    if (otroActivo && otroActivo.id !== periodoId) {
      return {
        ok: false,
        error: `Ya hay otro periodo activo (${otroActivo.nombre}). Ciérralo antes de reabrir este.`,
      };
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(periodos)
      .set({ estado, updatedAt: new Date() })
      .where(eq(periodos.id, periodoId));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "periodos",
      registroId: periodoId,
      antes: { estado: periodo.estado },
      despues: { estado, reapertura: estado === "activo" },
    });
  });

  revalidarPeriodos();
  return { ok: true };
}
