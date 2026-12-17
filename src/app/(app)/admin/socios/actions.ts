"use server";

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, periodoSocios, periodos, socios } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { validarNumeroPolla } from "@/modules/polla/domain/numero-polla";
import { type SocioInput, socioSchema } from "@/modules/socios/schema";

export type ResultadoSocio = { ok: true } | { ok: false; error: string };

type Ocupado = { numero: string; socio: string };

function fechaHoyBogota(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

function revalidar() {
  revalidatePath("/admin/socios");
  revalidatePath("/admin/polla");
  revalidatePath("/admin");
  revalidatePath("/mi");
  revalidatePath("/mi/polla");
  revalidatePath("/admin/liquidacion");
  revalidatePath("/mi/liquidacion");
}

async function ocupadosDelPeriodo(periodoId: string): Promise<Ocupado[]> {
  const filas = await db
    .select({ numero: periodoSocios.numeroPolla, socio: socios.nombre })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(
      and(
        eq(periodoSocios.periodoId, periodoId),
        isNull(periodoSocios.deletedAt),
        isNull(socios.deletedAt),
      ),
    );

  return filas;
}

function validar(datos: SocioInput, ocupados: Ocupado[], numeroActual?: string | null) {
  const parsed = socioSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const numero = validarNumeroPolla(parsed.data.numero, {
    ocupados: ocupados.map((item) => item.numero),
    numeroActual,
  });

  if (!numero.ok) {
    return { ok: false as const, error: numero.error };
  }

  return { ok: true as const, datos: parsed.data, numero: numero.numero };
}

async function nombreDuplicado(nombre: string, socioId?: string) {
  const [fila] = await db
    .select({ id: socios.id })
    .from(socios)
    .where(
      and(
        isNull(socios.deletedAt),
        sql`lower(${socios.nombre}) = ${nombre.toLowerCase()}`,
        socioId ? sql`${socios.id} <> ${socioId}` : undefined,
      ),
    )
    .limit(1);

  return Boolean(fila);
}

export async function crearSocio(periodoId: string, datos: SocioInput): Promise<ResultadoSocio> {
  const session = await requireAdmin();
  const ocupados = await ocupadosDelPeriodo(periodoId);
  const resultado = validar(datos, ocupados);

  if (!resultado.ok) return resultado;

  const { nombre, telefono, cuota, estado, motivoRetiro } = resultado.datos;

  if (await nombreDuplicado(nombre)) {
    return { ok: false, error: "Ya existe un socio con ese nombre." };
  }

  const retirado = estado === "retirado";

  await db.transaction(async (tx) => {
    const [socio] = await tx
      .insert(socios)
      .values({ nombre, telefono: telefono || null })
      .returning({ id: socios.id });

    await tx.insert(periodoSocios).values({
      periodoId,
      socioId: socio.id,
      numeroPolla: resultado.numero,
      cuotaAhorro: cuota,
      estado,
      fechaRetiro: retirado ? fechaHoyBogota() : null,
      motivoRetiro: retirado ? motivoRetiro || null : null,
    });

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "crear",
      tabla: "socios",
      registroId: socio.id,
      despues: {
        periodoId,
        nombre,
        telefono: telefono || null,
        numeroPolla: resultado.numero,
        cuotaAhorro: cuota,
        estado,
      },
    });
  });

  revalidar();
  return { ok: true };
}

export async function actualizarSocio(
  periodoId: string,
  socioId: string,
  datos: SocioInput,
): Promise<ResultadoSocio> {
  const session = await requireAdmin();

  const [actual] = await db
    .select({
      nombre: socios.nombre,
      telefono: socios.telefono,
      numeroPolla: periodoSocios.numeroPolla,
      cuotaAhorro: periodoSocios.cuotaAhorro,
      estado: periodoSocios.estado,
      fechaRetiro: periodoSocios.fechaRetiro,
      motivoRetiro: periodoSocios.motivoRetiro,
      asignacionId: periodoSocios.id,
    })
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

  if (!actual) {
    return { ok: false, error: "Ese socio no pertenece al periodo seleccionado." };
  }

  const ocupados = await ocupadosDelPeriodo(periodoId);
  const resultado = validar(datos, ocupados, actual.numeroPolla);

  if (!resultado.ok) return resultado;

  const { nombre, telefono, cuota, estado, motivoRetiro } = resultado.datos;

  if (await nombreDuplicado(nombre, socioId)) {
    return { ok: false, error: "Ya existe otro socio con ese nombre." };
  }

  const retirado = estado === "retirado";
  const fechaRetiro = retirado ? (actual.fechaRetiro ?? fechaHoyBogota()) : null;

  await db.transaction(async (tx) => {
    await tx
      .update(socios)
      .set({ nombre, telefono: telefono || null, updatedAt: new Date() })
      .where(eq(socios.id, socioId));

    await tx
      .update(periodoSocios)
      .set({
        numeroPolla: resultado.numero,
        cuotaAhorro: cuota,
        estado,
        fechaRetiro,
        motivoRetiro: retirado ? motivoRetiro || null : null,
        updatedAt: new Date(),
      })
      .where(eq(periodoSocios.id, actual.asignacionId));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "periodo_socios",
      registroId: actual.asignacionId,
      antes: {
        nombre: actual.nombre,
        telefono: actual.telefono,
        numeroPolla: actual.numeroPolla,
        cuotaAhorro: actual.cuotaAhorro,
        estado: actual.estado,
        fechaRetiro: actual.fechaRetiro,
        motivoRetiro: actual.motivoRetiro,
      },
      despues: {
        nombre,
        telefono: telefono || null,
        numeroPolla: resultado.numero,
        cuotaAhorro: cuota,
        estado,
        fechaRetiro,
        motivoRetiro: retirado ? motivoRetiro || null : null,
      },
    });
  });

  revalidar();
  return { ok: true };
}

/**
 * Quita al socio del periodo sin borrar su historial ni su registro global.
 * El número queda libre y el socio desaparece de la lista del periodo.
 */
export async function quitarSocioDelPeriodo(
  periodoId: string,
  socioId: string,
): Promise<ResultadoSocio> {
  const session = await requireAdmin();

  const [actual] = await db
    .select({
      asignacionId: periodoSocios.id,
      numeroPolla: periodoSocios.numeroPolla,
      estado: periodoSocios.estado,
    })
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

  if (!actual) {
    return { ok: false, error: "Ese socio no pertenece al periodo seleccionado." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(periodoSocios)
      .set({ deletedAt: new Date(), deletedBy: session.user.id })
      .where(eq(periodoSocios.id, actual.asignacionId));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "periodo_socios",
      registroId: actual.asignacionId,
      antes: { periodoId, socioId, ...actual },
    });
  });

  revalidar();
  return { ok: true };
}

/**
 * Elimina el registro global del socio y lo saca de todos los periodos activos
 * en una sola transacción. Todo queda en papelera y se puede restaurar.
 * Las asignaciones dadas de baja aquí comparten el mismo deletedAt que el socio,
 * para que al restaurar no se revivan bajas anteriores hechas por separado.
 */
export async function eliminarSocioGlobal(socioId: string): Promise<ResultadoSocio> {
  const session = await requireAdmin();

  const [socio] = await db
    .select({ id: socios.id, nombre: socios.nombre, telefono: socios.telefono })
    .from(socios)
    .where(and(eq(socios.id, socioId), isNull(socios.deletedAt)))
    .limit(1);

  if (!socio) {
    return { ok: false, error: "Ese socio no existe o ya fue eliminado." };
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    const asignaciones = await tx
      .update(periodoSocios)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(and(eq(periodoSocios.socioId, socioId), isNull(periodoSocios.deletedAt)))
      .returning({
        id: periodoSocios.id,
        periodoId: periodoSocios.periodoId,
        numeroPolla: periodoSocios.numeroPolla,
        cuotaAhorro: periodoSocios.cuotaAhorro,
        estado: periodoSocios.estado,
      });

    await tx
      .update(socios)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(eq(socios.id, socioId));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "socios",
      registroId: socioId,
      antes: {
        nombre: socio.nombre,
        telefono: socio.telefono,
        asignaciones,
      },
    });

    if (asignaciones.length > 0) {
      await tx.insert(auditoria).values(
        asignaciones.map((asignacion) => ({
          usuarioId: session.user.id,
          accion: "eliminar",
          tabla: "periodo_socios",
          registroId: asignacion.id,
          antes: { socioId, ...asignacion, motivo: "eliminación global del socio" },
        })),
      );
    }
  });

  revalidar();
  return { ok: true };
}

/** Restaura un socio eliminado globalmente junto con las asignaciones de esa baja. */
export async function restaurarSocioGlobal(socioId: string): Promise<ResultadoSocio> {
  const session = await requireAdmin();

  const [socio] = await db
    .select({
      id: socios.id,
      nombre: socios.nombre,
      telefono: socios.telefono,
      deletedAt: socios.deletedAt,
      deletedBy: socios.deletedBy,
    })
    .from(socios)
    .where(and(eq(socios.id, socioId), isNotNull(socios.deletedAt)))
    .limit(1);

  if (!socio?.deletedAt) {
    return { ok: false, error: "Ese socio no está en la papelera." };
  }

  const eliminadoAt = socio.deletedAt;

  if (await nombreDuplicado(socio.nombre, socioId)) {
    return { ok: false, error: "Ya existe un socio activo con ese nombre." };
  }

  const asignaciones = await db
    .select({
      id: periodoSocios.id,
      periodoId: periodoSocios.periodoId,
      numeroPolla: periodoSocios.numeroPolla,
      cuotaAhorro: periodoSocios.cuotaAhorro,
      estado: periodoSocios.estado,
    })
    .from(periodoSocios)
    .where(and(eq(periodoSocios.socioId, socioId), eq(periodoSocios.deletedAt, eliminadoAt)));

  for (const asignacion of asignaciones) {
    const [conflicto] = await db
      .select({ nombre: socios.nombre, periodoNombre: periodos.nombre })
      .from(periodoSocios)
      .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
      .innerJoin(periodos, eq(periodoSocios.periodoId, periodos.id))
      .where(
        and(
          eq(periodoSocios.periodoId, asignacion.periodoId),
          eq(periodoSocios.numeroPolla, asignacion.numeroPolla),
          isNull(periodoSocios.deletedAt),
        ),
      )
      .limit(1);

    if (conflicto) {
      return {
        ok: false,
        error: `El número ${asignacion.numeroPolla} ya está ocupado por ${conflicto.nombre} en ${conflicto.periodoNombre}.`,
      };
    }

    const [socioActivo] = await db
      .select({ id: periodoSocios.id })
      .from(periodoSocios)
      .where(
        and(
          eq(periodoSocios.periodoId, asignacion.periodoId),
          eq(periodoSocios.socioId, socioId),
          isNull(periodoSocios.deletedAt),
        ),
      )
      .limit(1);

    if (socioActivo) {
      return {
        ok: false,
        error: "El socio ya está activo en uno de los periodos que se iban a restaurar.",
      };
    }
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(socios)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(socios.id, socioId));

    await tx
      .update(periodoSocios)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(and(eq(periodoSocios.socioId, socioId), eq(periodoSocios.deletedAt, eliminadoAt)));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "socios",
      registroId: socioId,
      antes: {
        nombre: socio.nombre,
        telefono: socio.telefono,
        deletedAt: eliminadoAt,
        deletedBy: socio.deletedBy,
        asignaciones,
      },
      despues: {
        nombre: socio.nombre,
        telefono: socio.telefono,
        asignacionesRestauradas: asignaciones,
      },
    });

    if (asignaciones.length > 0) {
      await tx.insert(auditoria).values(
        asignaciones.map((asignacion) => ({
          usuarioId: session.user.id,
          accion: "restaurar",
          tabla: "periodo_socios",
          registroId: asignacion.id,
          antes: {
            socioId,
            ...asignacion,
            deletedAt: eliminadoAt,
            deletedBy: socio.deletedBy,
          },
          despues: { socioId, ...asignacion, restaurado: true },
        })),
      );
    }
  });

  revalidar();
  return { ok: true };
}

/** Restaura en el periodo una asignación que había sido quitada, validando el número. */
export async function restaurarSocioDelPeriodo(
  periodoId: string,
  asignacionId: string,
): Promise<ResultadoSocio> {
  const session = await requireAdmin();

  const [asignacion] = await db
    .select({
      id: periodoSocios.id,
      socioId: periodoSocios.socioId,
      numeroPolla: periodoSocios.numeroPolla,
      cuotaAhorro: periodoSocios.cuotaAhorro,
      estado: periodoSocios.estado,
      deletedAt: periodoSocios.deletedAt,
      deletedBy: periodoSocios.deletedBy,
      nombre: socios.nombre,
      socioDeletedAt: socios.deletedAt,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(
      and(
        eq(periodoSocios.id, asignacionId),
        eq(periodoSocios.periodoId, periodoId),
        isNotNull(periodoSocios.deletedAt),
      ),
    )
    .limit(1);

  if (!asignacion) {
    return { ok: false, error: "Esa asignación no está en la papelera del periodo." };
  }

  if (asignacion.socioDeletedAt) {
    return {
      ok: false,
      error: "El socio fue eliminado globalmente; restáuralo desde la papelera de socios.",
    };
  }

  const [socioActivo] = await db
    .select({ id: periodoSocios.id })
    .from(periodoSocios)
    .where(
      and(
        eq(periodoSocios.periodoId, periodoId),
        eq(periodoSocios.socioId, asignacion.socioId),
        isNull(periodoSocios.deletedAt),
      ),
    )
    .limit(1);

  if (socioActivo) {
    return { ok: false, error: "Ese socio ya está activo en el periodo." };
  }

  const ocupados = await ocupadosDelPeriodo(periodoId);
  const conflicto = ocupados.find((item) => item.numero === asignacion.numeroPolla);

  if (conflicto) {
    return {
      ok: false,
      error: `El número ${asignacion.numeroPolla} ya está ocupado por ${conflicto.socio} en este periodo.`,
    };
  }

  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(periodoSocios)
      .set({ deletedAt: null, deletedBy: null, updatedAt: ahora })
      .where(eq(periodoSocios.id, asignacionId));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "restaurar",
      tabla: "periodo_socios",
      registroId: asignacionId,
      antes: {
        periodoId,
        socioId: asignacion.socioId,
        nombre: asignacion.nombre,
        numeroPolla: asignacion.numeroPolla,
        cuotaAhorro: asignacion.cuotaAhorro,
        estado: asignacion.estado,
        deletedAt: asignacion.deletedAt,
        deletedBy: asignacion.deletedBy,
      },
      despues: {
        periodoId,
        socioId: asignacion.socioId,
        nombre: asignacion.nombre,
        numeroPolla: asignacion.numeroPolla,
        cuotaAhorro: asignacion.cuotaAhorro,
        estado: asignacion.estado,
        restaurado: true,
      },
    });
  });

  revalidar();
  return { ok: true };
}
