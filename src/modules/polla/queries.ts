import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  configuracionPeriodo,
  cuotas,
  pagos,
  periodoSocios,
  periodos,
  pollaSorteos,
  socios,
} from "@/db/schema";
import { fechaHoyBogota } from "@/lib/fecha";
import { calcularPeriodo, ultimoViernes } from "@/lib/periods";
import { listarNumerosPolla, TOTAL_NUMEROS_POLLA } from "./domain/numero-polla";
import {
  buscarGanador,
  calcularResultadoPolla,
  gananciaPorSocio,
  recaudoSugerido,
} from "./domain/sorteo";

export type NumeroPollaEstado = {
  numero: string;
  socioId: string | null;
  socio: string | null;
  estado: string | null;
};

export type SocioPolla = {
  socioId: string;
  nombre: string;
  numeroPolla: string;
  estado: "activo" | "retirado";
  /** Índice 0 = mes 1 (diciembre); true si pagó la polla de ese mes. */
  pollaPorMes: boolean[];
};

export type SorteoVista = {
  id: string | null;
  mes: number;
  nombreMes: string;
  anio: number;
  mesCalendario: number;
  fechaJuego: string;
  fechaJuegoSugerida: string;
  numeroLoteria: string | null;
  socioGanadorId: string | null;
  socioGanador: string | null;
  numeroGanador: string | null;
  ganadorAutomaticoId: string | null;
  estabaAlDia: boolean;
  recaudo: number;
  recaudoEsperado: number;
  recaudoReal: number;
  premio: number;
  premioSugerido: number;
  ganancia: number;
  gananciaSugerida: number;
  gananciaPorSocio: number;
  nota: string | null;
  guardado: boolean;
  jugado: boolean;
};

export type ResumenPolla = {
  sociosActivos: number;
  sociosRetirados: number;
  valorPolla: number;
  recaudoMensual: number;
  totalRecaudado: number;
  totalPremios: number;
  totalGanancia: number;
  sorteosJugados: number;
};

export type PollaVista = {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  padron: NumeroPollaEstado[];
  socios: SocioPolla[];
  sorteos: SorteoVista[];
  resumen: ResumenPolla;
  hoy: string;
};

/**
 * Devuelve los 100 números del periodo: cada uno con su socio o libre.
 * Es la vista base del padrón que usan el admin y los socios.
 */
export async function cargarPadronPolla(periodoId: string): Promise<NumeroPollaEstado[]> {
  const asignados = await db
    .select({
      numero: periodoSocios.numeroPolla,
      socioId: periodoSocios.socioId,
      socio: socios.nombre,
      estado: periodoSocios.estado,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(and(eq(periodoSocios.periodoId, periodoId), isNull(periodoSocios.deletedAt)))
    .orderBy(periodoSocios.numeroPolla);

  const porNumero = new Map(asignados.map((fila) => [fila.numero, fila]));

  return listarNumerosPolla().map((numero) => {
    const fila = porNumero.get(numero);

    return {
      numero,
      socioId: fila?.socioId ?? null,
      socio: fila?.socio ?? null,
      estado: fila?.estado ?? null,
    };
  });
}

function clavePolla(socioId: string, mes: number): string {
  return `${socioId}:${mes}`;
}

/**
 * Carga todo lo necesario para la pantalla de polla: padrón, pagos de polla
 * por socio y mes, resultados de los 12 sorteos (jugados o pendientes) y
 * totales del periodo.
 */
export async function cargarPolla(periodoId: string): Promise<PollaVista | null> {
  const [periodo] = await db
    .select()
    .from(periodos)
    .where(and(eq(periodos.id, periodoId), isNull(periodos.deletedAt)))
    .limit(1);

  if (!periodo) return null;

  const [configFila] = await db
    .select()
    .from(configuracionPeriodo)
    .where(eq(configuracionPeriodo.periodoId, periodo.id))
    .limit(1);

  const valorPolla = configFila?.valorPolla ?? 10_000;
  const diaPago = configFila?.diaPago ?? 20;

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

  const cuotasPeriodo = await db
    .select({ id: cuotas.id, socioId: cuotas.socioId, mes: cuotas.mes })
    .from(cuotas)
    .where(and(eq(cuotas.periodoId, periodo.id), isNull(cuotas.deletedAt)));

  const cuotaPorId = new Map(cuotasPeriodo.map((cuota) => [cuota.id, cuota]));

  const pagosPolla = await db
    .select({ cuotaId: pagos.cuotaId, monto: pagos.monto })
    .from(pagos)
    .where(
      and(eq(pagos.periodoId, periodo.id), eq(pagos.concepto, "polla"), isNull(pagos.deletedAt)),
    );

  const pagadaPorClave = new Set<string>();
  const recaudoRealPorMes = new Map<number, number>();
  let totalRecaudado = 0;

  for (const pago of pagosPolla) {
    totalRecaudado += pago.monto;

    const cuota = pago.cuotaId ? cuotaPorId.get(pago.cuotaId) : undefined;

    if (!cuota) continue;

    pagadaPorClave.add(clavePolla(cuota.socioId, cuota.mes));
    recaudoRealPorMes.set(cuota.mes, (recaudoRealPorMes.get(cuota.mes) ?? 0) + pago.monto);
  }

  const guardados = await db
    .select()
    .from(pollaSorteos)
    .where(and(eq(pollaSorteos.periodoId, periodo.id), isNull(pollaSorteos.deletedAt)));

  const guardadoPorMes = new Map(guardados.map((sorteo) => [sorteo.mes, sorteo]));

  const sociosVista: SocioPolla[] = asignaciones.map((asignacion) => ({
    socioId: asignacion.socioId,
    nombre: asignacion.nombre,
    numeroPolla: asignacion.numeroPolla,
    estado: asignacion.estado === "retirado" ? "retirado" : "activo",
    pollaPorMes: Array.from({ length: 12 }, (_, indice) =>
      pagadaPorClave.has(clavePolla(asignacion.socioId, indice + 1)),
    ),
  }));

  const sociosActivos = sociosVista.filter((socio) => socio.estado === "activo");
  const sociosRetirados = sociosVista.length - sociosActivos.length;
  const recaudoMensual = recaudoSugerido(valorPolla, sociosActivos.length);

  const anioInicio = Number(periodo.fechaInicio.slice(0, 4));
  const meses = calcularPeriodo(anioInicio, diaPago).meses;

  const sorteos: SorteoVista[] = meses.map((mes) => {
    const guardado = guardadoPorMes.get(mes.indice);

    const asignacionesActivas = asignaciones.map((asignacion) => ({
      socioId: asignacion.socioId,
      numeroPolla: asignacion.numeroPolla,
      estado: asignacion.estado,
    }));

    const automatico = buscarGanador(asignacionesActivas, guardado?.numeroLoteria ?? null);
    const ganadorId = guardado?.socioGanadorId ?? automatico?.socioId ?? null;
    const ganador = ganadorId
      ? sociosVista.find((socio) => socio.socioId === ganadorId)
      : undefined;
    const estabaAlDia = ganador ? (ganador.pollaPorMes[mes.indice - 1] ?? false) : false;

    const recaudo = guardado?.recaudo ?? recaudoMensual;
    const sugerido = calcularResultadoPolla({
      recaudo,
      hayGanador: Boolean(ganador),
      estabaAlDia,
    });

    return {
      id: guardado?.id ?? null,
      mes: mes.indice,
      nombreMes: mes.nombre,
      anio: mes.anio,
      mesCalendario: mes.mes,
      fechaJuego: guardado?.fechaJuego ?? ultimoViernes(mes.anio, mes.mes),
      fechaJuegoSugerida: ultimoViernes(mes.anio, mes.mes),
      numeroLoteria: guardado?.numeroLoteria ?? null,
      socioGanadorId: ganadorId,
      socioGanador: ganador?.nombre ?? null,
      numeroGanador: ganador?.numeroPolla ?? null,
      ganadorAutomaticoId: automatico?.socioId ?? null,
      estabaAlDia,
      recaudo,
      recaudoEsperado: recaudoMensual,
      recaudoReal: recaudoRealPorMes.get(mes.indice) ?? 0,
      premio: guardado?.premio ?? sugerido.premio,
      premioSugerido: sugerido.premio,
      ganancia: guardado?.ganancia ?? sugerido.ganancia,
      gananciaSugerida: sugerido.ganancia,
      gananciaPorSocio: gananciaPorSocio(
        guardado?.ganancia ?? sugerido.ganancia,
        sociosActivos.length,
      ),
      nota: guardado?.nota ?? null,
      guardado: Boolean(guardado),
      jugado: Boolean(guardado?.numeroLoteria),
    };
  });

  const resumen: ResumenPolla = {
    sociosActivos: sociosActivos.length,
    sociosRetirados,
    valorPolla,
    recaudoMensual,
    totalRecaudado,
    totalPremios: sorteos.reduce(
      (total, sorteo) => total + (sorteo.guardado ? sorteo.premio : 0),
      0,
    ),
    totalGanancia: sorteos.reduce(
      (total, sorteo) => total + (sorteo.guardado ? sorteo.ganancia : 0),
      0,
    ),
    sorteosJugados: sorteos.filter((sorteo) => sorteo.jugado).length,
  };

  return {
    periodo: {
      id: periodo.id,
      nombre: periodo.nombre,
      fechaInicio: periodo.fechaInicio,
      fechaFin: periodo.fechaFin,
      estado: periodo.estado,
    },
    padron: await cargarPadronPolla(periodo.id),
    socios: sociosVista,
    sorteos,
    resumen,
    hoy: fechaHoyBogota(),
  };
}

/** Números libres del periodo, útil para las estadísticas de la cabecera. */
export function contarOcupados(padron: NumeroPollaEstado[]): number {
  return padron.filter((entrada) => entrada.socio !== null).length;
}

export { TOTAL_NUMEROS_POLLA };
