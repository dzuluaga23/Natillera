"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, periodoSocios, periodos, rifaBoletas, rifas, socios } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import {
  calcularGananciaRifa,
  calcularRecaudoRifa,
  repartirBoletas,
} from "@/modules/rifas/domain/rifa";
import {
  type BoletaRifaInput,
  boletaRifaSchema,
  type RifaEdicionInput,
  type RifaInput,
  rifaEdicionSchema,
  rifaSchema,
} from "@/modules/rifas/schema";

export type ResultadoRifa = { ok: true; rifaId?: string } | { ok: false; error: string };
export type ResultadoBoleta = { ok: true } | { ok: false; error: string };

function revalidar() {
  revalidatePath("/admin/rifas");
  revalidatePath("/admin");
  revalidatePath("/mi/rifas");
  revalidatePath("/mi");
  revalidatePath("/admin/liquidacion");
  revalidatePath("/mi/liquidacion");
}

function primerError(issues: { message: string }[] | undefined, respaldo: string) {
  return issues?.[0]?.message ?? respaldo;
}

/** Verifica que el periodo exista y esté activo. */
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

async function sociosActivosDelPeriodo(periodoId: string) {
  return db
    .select({
      socioId: periodoSocios.socioId,
      nombre: socios.nombre,
      numeroPolla: periodoSocios.numeroPolla,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(
      and(
        eq(periodoSocios.periodoId, periodoId),
        eq(periodoSocios.estado, "activo"),
        isNull(periodoSocios.deletedAt),
      ),
    )
    .orderBy(periodoSocios.numeroPolla);
}

/**
 * Crea una rifa y reparte las 100 boletas entre los socios activos:
 * su número de polla más los números libres que hagan falta.
 */
export async function crearRifa(periodoId: string, datos: RifaInput): Promise<ResultadoRifa> {
  const session = await requireAdmin();
  const parsed = rifaSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const contexto = await contextoEditable(periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const sociosPeriodo = await sociosActivosDelPeriodo(periodoId);

  if (sociosPeriodo.length === 0) {
    return { ok: false, error: "El periodo no tiene socios activos para repartir boletas." };
  }

  let reparto: { socioId: string; numeros: string[] }[];

  try {
    reparto = repartirBoletas(
      sociosPeriodo.map((socio) => ({
        socioId: socio.socioId,
        numeroPolla: socio.numeroPolla,
      })),
    );
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "No pudimos repartir las boletas.",
    };
  }

  const { nombre, premio, valorBoleta, fecha, numeroGanador, nota } = parsed.data;
  const totalBoletas = reparto.reduce((total, item) => total + item.numeros.length, 0);
  const recaudo = calcularRecaudoRifa(valorBoleta, totalBoletas);
  const ganancia = calcularGananciaRifa(recaudo, premio);

  const rifaId = await db.transaction(async (tx) => {
    const [creada] = await tx
      .insert(rifas)
      .values({
        periodoId,
        nombre,
        premio,
        valorBoleta,
        fecha,
        numeroGanador: numeroGanador || null,
        recaudo,
        ganancia,
        estado: "abierta",
        nota: nota || null,
      })
      .returning({ id: rifas.id });

    await tx.insert(rifaBoletas).values(
      reparto.flatMap((item) =>
        item.numeros.map((numero) => ({
          rifaId: creada.id,
          numero,
          socioId: item.socioId,
          pagada: false,
        })),
      ),
    );

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "crear",
      tabla: "rifas",
      registroId: creada.id,
      antes: null,
      despues: {
        periodoId,
        nombre,
        premio,
        valorBoleta,
        fecha,
        recaudo,
        ganancia,
        totalBoletas,
      },
    });

    return creada.id;
  });

  revalidar();
  return { ok: true, rifaId };
}

/** Actualiza los datos editables de la rifa y sus totales. */
export async function actualizarRifa(
  rifaId: string,
  datos: RifaEdicionInput,
): Promise<ResultadoRifa> {
  const session = await requireAdmin();
  const parsed = rifaEdicionSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [rifa] = await db
    .select()
    .from(rifas)
    .where(and(eq(rifas.id, rifaId), isNull(rifas.deletedAt)))
    .limit(1);

  if (!rifa) {
    return { ok: false, error: "Esa rifa no existe o ya fue eliminada." };
  }

  const contexto = await contextoEditable(rifa.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const { nombre, premio, valorBoleta, fecha, numeroGanador, recaudo, ganancia, estado, nota } =
    parsed.data;

  await db.transaction(async (tx) => {
    await tx
      .update(rifas)
      .set({
        nombre,
        premio,
        valorBoleta,
        fecha,
        numeroGanador: numeroGanador || null,
        recaudo,
        ganancia,
        estado,
        nota: nota || null,
        updatedAt: new Date(),
      })
      .where(eq(rifas.id, rifa.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "rifas",
      registroId: rifa.id,
      antes: {
        nombre: rifa.nombre,
        premio: rifa.premio,
        valorBoleta: rifa.valorBoleta,
        fecha: rifa.fecha,
        numeroGanador: rifa.numeroGanador,
        recaudo: rifa.recaudo,
        ganancia: rifa.ganancia,
        estado: rifa.estado,
        nota: rifa.nota,
      },
      despues: {
        nombre,
        premio,
        valorBoleta,
        fecha,
        numeroGanador,
        recaudo,
        ganancia,
        estado,
        nota,
      },
    });
  });

  revalidar();
  return { ok: true, rifaId: rifa.id };
}

/** Baja lógica de la rifa y sus boletas. */
export async function eliminarRifa(rifaId: string): Promise<ResultadoRifa> {
  const session = await requireAdmin();

  const [rifa] = await db
    .select()
    .from(rifas)
    .where(and(eq(rifas.id, rifaId), isNull(rifas.deletedAt)))
    .limit(1);

  if (!rifa) {
    return { ok: false, error: "Esa rifa no existe o ya fue eliminada." };
  }

  const contexto = await contextoEditable(rifa.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  await db.transaction(async (tx) => {
    const ahora = new Date();

    await tx
      .update(rifas)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(eq(rifas.id, rifa.id));

    await tx
      .update(rifaBoletas)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(and(eq(rifaBoletas.rifaId, rifa.id), isNull(rifaBoletas.deletedAt)));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "eliminar",
      tabla: "rifas",
      registroId: rifa.id,
      antes: {
        periodoId: rifa.periodoId,
        nombre: rifa.nombre,
        premio: rifa.premio,
        valorBoleta: rifa.valorBoleta,
        fecha: rifa.fecha,
      },
      despues: null,
    });
  });

  revalidar();
  return { ok: true, rifaId: rifa.id };
}

/** Cambia el dueño y el estado de pago de una boleta. */
export async function guardarBoleta(
  rifaId: string,
  datos: BoletaRifaInput,
): Promise<ResultadoBoleta> {
  const session = await requireAdmin();
  const parsed = boletaRifaSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const [rifa] = await db
    .select()
    .from(rifas)
    .where(and(eq(rifas.id, rifaId), isNull(rifas.deletedAt)))
    .limit(1);

  if (!rifa) {
    return { ok: false, error: "Esa rifa no existe o ya fue eliminada." };
  }

  const contexto = await contextoEditable(rifa.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const [boleta] = await db
    .select()
    .from(rifaBoletas)
    .where(
      and(
        eq(rifaBoletas.rifaId, rifa.id),
        eq(rifaBoletas.numero, parsed.data.numero),
        isNull(rifaBoletas.deletedAt),
      ),
    )
    .limit(1);

  if (!boleta) {
    return { ok: false, error: "Ese número no pertenece a la rifa." };
  }

  const socioId = parsed.data.socioId || null;

  if (socioId) {
    const [asignacion] = await db
      .select({ socioId: periodoSocios.socioId })
      .from(periodoSocios)
      .where(
        and(
          eq(periodoSocios.periodoId, rifa.periodoId),
          eq(periodoSocios.socioId, socioId),
          isNull(periodoSocios.deletedAt),
        ),
      )
      .limit(1);

    if (!asignacion) {
      return { ok: false, error: "Ese socio no pertenece al periodo de la rifa." };
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(rifaBoletas)
      .set({ socioId, pagada: parsed.data.pagada, updatedAt: new Date() })
      .where(eq(rifaBoletas.id, boleta.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "rifa_boletas",
      registroId: boleta.id,
      antes: { socioId: boleta.socioId, pagada: boleta.pagada, numero: boleta.numero },
      despues: { socioId, pagada: parsed.data.pagada, numero: boleta.numero, rifaId: rifa.id },
    });
  });

  revalidar();
  return { ok: true };
}

/** Vuelve a repartir las boletas al azar entre los socios activos. */
export async function reasignarBoletas(rifaId: string): Promise<ResultadoRifa> {
  const session = await requireAdmin();

  const [rifa] = await db
    .select()
    .from(rifas)
    .where(and(eq(rifas.id, rifaId), isNull(rifas.deletedAt)))
    .limit(1);

  if (!rifa) {
    return { ok: false, error: "Esa rifa no existe o ya fue eliminada." };
  }

  const contexto = await contextoEditable(rifa.periodoId);

  if (!contexto.ok) return { ok: false, error: contexto.error };

  const sociosPeriodo = await sociosActivosDelPeriodo(rifa.periodoId);

  if (sociosPeriodo.length === 0) {
    return { ok: false, error: "El periodo no tiene socios activos." };
  }

  let reparto: { socioId: string; numeros: string[] }[];

  try {
    reparto = repartirBoletas(
      sociosPeriodo.map((socio) => ({
        socioId: socio.socioId,
        numeroPolla: socio.numeroPolla,
      })),
    );
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "No pudimos repartir las boletas.",
    };
  }

  await db.transaction(async (tx) => {
    const ahora = new Date();

    await tx
      .update(rifaBoletas)
      .set({ deletedAt: ahora, deletedBy: session.user.id, updatedAt: ahora })
      .where(and(eq(rifaBoletas.rifaId, rifa.id), isNull(rifaBoletas.deletedAt)));

    await tx.insert(rifaBoletas).values(
      reparto.flatMap((item) =>
        item.numeros.map((numero) => ({
          rifaId: rifa.id,
          numero,
          socioId: item.socioId,
          pagada: false,
        })),
      ),
    );

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "reasignar",
      tabla: "rifas",
      registroId: rifa.id,
      antes: null,
      despues: { rifaId: rifa.id, totalBoletas: reparto.flatMap((item) => item.numeros).length },
    });
  });

  revalidar();
  return { ok: true, rifaId: rifa.id };
}
