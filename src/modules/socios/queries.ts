import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { periodoSocios, periodos, socios } from "@/db/schema";
import { formatFechaHoraBogota } from "@/lib/fecha";

export type AsignacionEnPapelera = {
  periodoNombre: string;
  numeroPolla: string;
};

export type SocioEnPapelera = {
  id: string;
  nombre: string;
  telefono: string | null;
  eliminadoEl: string;
  asignaciones: AsignacionEnPapelera[];
};

export type AsignacionPeriodoEnPapelera = {
  id: string;
  socioId: string;
  nombre: string;
  telefono: string | null;
  numeroPolla: string;
  estado: string;
  eliminadoEl: string;
};

/**
 * Papelera de socios:
 * - Socios eliminados globalmente (con las asignaciones que se dieron de baja en
 *   esa misma operación).
 * - Asignaciones quitadas de un periodo sin eliminar el registro global.
 */
export async function cargarPapeleraSocios(periodoId: string): Promise<{
  sociosEliminados: SocioEnPapelera[];
  asignacionesEliminadas: AsignacionPeriodoEnPapelera[];
}> {
  const [sociosEliminadosFilas, asignacionesGlobales, asignacionesEliminadasFilas] =
    await Promise.all([
      db
        .select({
          id: socios.id,
          nombre: socios.nombre,
          telefono: socios.telefono,
          deletedAt: socios.deletedAt,
        })
        .from(socios)
        .where(isNotNull(socios.deletedAt))
        .orderBy(desc(socios.deletedAt), socios.nombre),
      db
        .select({
          socioId: periodoSocios.socioId,
          periodoNombre: periodos.nombre,
          numeroPolla: periodoSocios.numeroPolla,
        })
        .from(periodoSocios)
        .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
        .innerJoin(periodos, eq(periodoSocios.periodoId, periodos.id))
        .where(
          and(isNotNull(socios.deletedAt), sql`${periodoSocios.deletedAt} = ${socios.deletedAt}`),
        )
        .orderBy(periodos.nombre),
      db
        .select({
          id: periodoSocios.id,
          socioId: periodoSocios.socioId,
          nombre: socios.nombre,
          telefono: socios.telefono,
          numeroPolla: periodoSocios.numeroPolla,
          estado: periodoSocios.estado,
          deletedAt: periodoSocios.deletedAt,
        })
        .from(periodoSocios)
        .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
        .where(
          and(
            eq(periodoSocios.periodoId, periodoId),
            isNotNull(periodoSocios.deletedAt),
            isNull(socios.deletedAt),
            sql`not exists (
              select 1 from periodo_socios activa
              where activa.periodo_id = ${periodoSocios.periodoId}
                and activa.socio_id = ${periodoSocios.socioId}
                and activa.deleted_at is null
            )`,
          ),
        )
        .orderBy(desc(periodoSocios.deletedAt)),
    ]);

  const asignacionesPorSocio = new Map<string, AsignacionEnPapelera[]>();

  for (const asignacion of asignacionesGlobales) {
    const lista = asignacionesPorSocio.get(asignacion.socioId) ?? [];
    lista.push({
      periodoNombre: asignacion.periodoNombre,
      numeroPolla: asignacion.numeroPolla,
    });
    asignacionesPorSocio.set(asignacion.socioId, lista);
  }

  return {
    sociosEliminados: sociosEliminadosFilas.flatMap((socio) => {
      if (!socio.deletedAt) return [];
      return [
        {
          id: socio.id,
          nombre: socio.nombre,
          telefono: socio.telefono,
          eliminadoEl: formatFechaHoraBogota(socio.deletedAt),
          asignaciones: asignacionesPorSocio.get(socio.id) ?? [],
        },
      ];
    }),
    asignacionesEliminadas: asignacionesEliminadasFilas.flatMap((asignacion) => {
      if (!asignacion.deletedAt) return [];
      return [
        {
          id: asignacion.id,
          socioId: asignacion.socioId,
          nombre: asignacion.nombre,
          telefono: asignacion.telefono,
          numeroPolla: asignacion.numeroPolla,
          estado: asignacion.estado,
          eliminadoEl: formatFechaHoraBogota(asignacion.deletedAt),
        },
      ];
    }),
  };
}
