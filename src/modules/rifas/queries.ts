import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { periodoSocios, periodos, rifaBoletas, rifas, socios } from "@/db/schema";
import { gananciaRifaPorSocio } from "./domain/rifa";

export type BoletaVista = {
  id: string;
  numero: string;
  socioId: string | null;
  socio: string | null;
  numeroPolla: string | null;
  pagada: boolean;
};

export type RifaSocio = {
  socioId: string;
  nombre: string;
  numeroPolla: string;
  boletas: string[];
  pagadas: number;
  debe: number;
};

export type RifaVista = {
  id: string;
  nombre: string;
  premio: number;
  valorBoleta: number;
  fecha: string;
  numeroGanador: string | null;
  socioGanador: string | null;
  recaudo: number;
  ganancia: number;
  gananciaPorSocio: number;
  estado: "abierta" | "cerrada";
  nota: string | null;
  boletas: BoletaVista[];
  totalBoletas: number;
  boletasPagadas: number;
  boletasPendientes: number;
  recaudoPagado: number;
  recaudoPendiente: number;
  porSocio: RifaSocio[];
};

export type SocioRifaVista = {
  socioId: string;
  nombre: string;
  numeroPolla: string;
  estado: "activo" | "retirado";
};

export type RifasVista = {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  rifas: RifaVista[];
  socios: SocioRifaVista[];
  resumen: {
    totalRifas: number;
    abiertas: number;
    recaudo: number;
    premios: number;
    ganancia: number;
    gananciaPorSocio: number;
  };
};

/**
 * Carga las rifas del periodo con sus 100 boletas, dueños y pagos. Los
 * valores de recaudo y ganancia salen de la rifa (editables) y el reparto se
 * sugiere por socio activo.
 */
export async function cargarRifas(periodoId: string): Promise<RifasVista | null> {
  const [periodo] = await db
    .select()
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) return null;

  const asignaciones = await db
    .select({
      socioId: periodoSocios.socioId,
      nombre: socios.nombre,
      numeroPolla: periodoSocios.numeroPolla,
      estado: periodoSocios.estado,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(and(eq(periodoSocios.periodoId, periodo.id), isNull(periodoSocios.deletedAt)))
    .orderBy(periodoSocios.numeroPolla);

  const asignacionPorSocio = new Map(asignaciones.map((fila) => [fila.socioId, fila]));
  const sociosActivos = asignaciones.filter((fila) => fila.estado === "activo").length;

  const rifasGuardadas = await db
    .select()
    .from(rifas)
    .where(and(eq(rifas.periodoId, periodo.id), isNull(rifas.deletedAt)))
    .orderBy(desc(rifas.fecha), desc(rifas.createdAt));

  const ids = rifasGuardadas.map((rifa) => rifa.id);

  const boletasGuardadas =
    ids.length > 0
      ? await db
          .select({
            id: rifaBoletas.id,
            rifaId: rifaBoletas.rifaId,
            numero: rifaBoletas.numero,
            socioId: rifaBoletas.socioId,
            socio: socios.nombre,
            pagada: rifaBoletas.pagada,
          })
          .from(rifaBoletas)
          .leftJoin(socios, eq(rifaBoletas.socioId, socios.id))
          .where(and(inArray(rifaBoletas.rifaId, ids), isNull(rifaBoletas.deletedAt)))
          .orderBy(rifaBoletas.numero)
      : [];

  const boletasPorRifa = new Map<string, BoletaVista[]>();

  for (const boleta of boletasGuardadas) {
    const lista = boletasPorRifa.get(boleta.rifaId) ?? [];

    lista.push({
      id: boleta.id,
      numero: boleta.numero,
      socioId: boleta.socioId,
      socio: boleta.socio,
      numeroPolla: boleta.socioId
        ? (asignacionPorSocio.get(boleta.socioId)?.numeroPolla ?? null)
        : null,
      pagada: boleta.pagada,
    });

    boletasPorRifa.set(boleta.rifaId, lista);
  }

  const vista: RifaVista[] = rifasGuardadas.map((rifa) => {
    const boletas = boletasPorRifa.get(rifa.id) ?? [];
    const pagadas = boletas.filter((boleta) => boleta.pagada);
    const totalBoletas = boletas.length;
    const valorBoleta = rifa.valorBoleta;
    const recaudo = rifa.recaudo || totalBoletas * valorBoleta;
    const ganancia = rifa.ganancia || Math.max(0, recaudo - rifa.premio);

    const porSocioMap = new Map<string, RifaSocio>();

    for (const boleta of boletas) {
      if (!boleta.socioId || !boleta.socio) continue;

      const actual = porSocioMap.get(boleta.socioId);

      if (actual) {
        actual.boletas.push(boleta.numero);
        if (boleta.pagada) actual.pagadas += 1;
        actual.debe = (actual.boletas.length - actual.pagadas) * valorBoleta;
        continue;
      }

      porSocioMap.set(boleta.socioId, {
        socioId: boleta.socioId,
        nombre: boleta.socio,
        numeroPolla: boleta.numeroPolla ?? "",
        boletas: [boleta.numero],
        pagadas: boleta.pagada ? 1 : 0,
        debe: boleta.pagada ? 0 : valorBoleta,
      });
    }

    const ganadora = rifa.numeroGanador
      ? boletas.find((boleta) => boleta.numero === rifa.numeroGanador)
      : undefined;

    return {
      id: rifa.id,
      nombre: rifa.nombre,
      premio: rifa.premio,
      valorBoleta,
      fecha: rifa.fecha,
      numeroGanador: rifa.numeroGanador,
      socioGanador: ganadora?.socio ?? null,
      recaudo,
      ganancia,
      gananciaPorSocio: gananciaRifaPorSocio(ganancia, sociosActivos),
      estado: rifa.estado === "cerrada" ? "cerrada" : "abierta",
      nota: rifa.nota,
      boletas,
      totalBoletas,
      boletasPagadas: pagadas.length,
      boletasPendientes: totalBoletas - pagadas.length,
      recaudoPagado: pagadas.length * valorBoleta,
      recaudoPendiente: (totalBoletas - pagadas.length) * valorBoleta,
      porSocio: [...porSocioMap.values()].sort((a, b) =>
        a.numeroPolla.localeCompare(b.numeroPolla),
      ),
    };
  });

  const resumen = {
    totalRifas: vista.length,
    abiertas: vista.filter((rifa) => rifa.estado === "abierta").length,
    recaudo: vista.reduce((total, rifa) => total + rifa.recaudoPagado, 0),
    premios: vista.reduce((total, rifa) => total + rifa.premio, 0),
    ganancia: vista.reduce((total, rifa) => total + rifa.ganancia, 0),
    gananciaPorSocio: gananciaRifaPorSocio(
      vista.reduce((total, rifa) => total + rifa.ganancia, 0),
      sociosActivos,
    ),
  };

  return {
    periodo: {
      id: periodo.id,
      nombre: periodo.nombre,
      fechaInicio: periodo.fechaInicio,
      fechaFin: periodo.fechaFin,
      estado: periodo.estado,
    },
    rifas: vista,
    socios: asignaciones.map((fila) => ({
      socioId: fila.socioId,
      nombre: fila.nombre,
      numeroPolla: fila.numeroPolla,
      estado: fila.estado === "retirado" ? "retirado" : "activo",
    })),
    resumen,
  };
}

/** Rifas del periodo en las que un socio tiene al menos una boleta. */
export function rifasDelSocio(vista: RifasVista, socioId: string): RifaVista[] {
  return vista.rifas.filter((rifa) => rifa.boletas.some((boleta) => boleta.socioId === socioId));
}
