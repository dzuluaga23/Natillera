import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  configuracionPeriodo,
  cuotas,
  moras,
  pagos,
  periodoSocios,
  periodos,
  socios,
} from "@/db/schema";
import { fechaHoyBogota } from "@/lib/fecha";
import { calcularPeriodo } from "@/lib/periods";
import { calcularEstadoCuota, type EstadoCuota } from "./domain/estado-cuota";
import { sugerirMora } from "./domain/mora";

export type ConfiguracionAhorro = {
  diaPago: number;
  moraBase: number;
  moraDiasBase: number;
  moraPorDia: number;
  valorPolla: number;
  interesPrestamo: number;
};

export const CONFIGURACION_AHORRO_DEFECTO: ConfiguracionAhorro = {
  diaPago: 20,
  moraBase: 5_000,
  moraDiasBase: 3,
  moraPorDia: 1_000,
  valorPolla: 10_000,
  interesPrestamo: 5,
};

export type CuotaVista = {
  cuotaId: string | null;
  socioId: string;
  mes: number;
  nombreMes: string;
  fechaLimite: string;
  valorAhorro: number;
  valorPolla: number;
  pagoId: string | null;
  fechaPago: string | null;
  valorPagado: number;
  pollaPagoId: string | null;
  pollaPagada: boolean;
  pollaValorPagado: number;
  pollaFechaPago: string | null;
  moraId: string | null;
  diasAtraso: number;
  moraSugerida: number;
  moraFinal: number;
  moraPagada: boolean;
  nota: string | null;
  estado: EstadoCuota;
};

export type SocioAhorro = {
  socioId: string;
  nombre: string;
  telefono: string | null;
  numeroPolla: string;
  estado: "activo" | "retirado";
  cuotaBase: number;
  cuotas: CuotaVista[];
  totalAhorrado: number;
  totalEsperado: number;
  totalPollaEsperado: number;
  totalPollaPagado: number;
  totalMoraPagada: number;
  totalMoraPendiente: number;
  cuotasPagadas: number;
  cuotasVencidas: number;
  saldoPendiente: number;
};

export type TotalMes = {
  mes: number;
  nombreMes: string;
  esperado: number;
  recaudado: number;
  pollaEsperado: number;
  pollaRecaudado: number;
  mora: number;
  cuotasPagadas: number;
  cuotasVencidas: number;
};

export type ResumenAhorros = {
  sociosActivos: number;
  sociosRetirados: number;
  totalEsperado: number;
  totalRecaudado: number;
  totalPollaEsperado: number;
  totalPollaRecaudado: number;
  totalMoraRecaudada: number;
  totalMoraPendiente: number;
  cuotasPagadas: number;
  cuotasVencidas: number;
  saldoPendiente: number;
};

export type MatrizAhorros = {
  periodo: {
    id: string;
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
    estado: string;
  };
  configuracion: ConfiguracionAhorro;
  hoy: string;
  meses: { mes: number; nombre: string; fechaLimite: string }[];
  socios: SocioAhorro[];
  totalesPorMes: TotalMes[];
  resumen: ResumenAhorros;
};

type OpcionesMatriz = {
  /** Limita la matriz a un socio; se usa en la vista de "Mis ahorros". */
  socioId?: string;
};

function clave(socioId: string, mes: number): string {
  return `${socioId}:${mes}`;
}

function sumar(acumulado: number, valor: number): number {
  return acumulado + valor;
}

export async function cargarMatrizAhorros(
  periodoId: string,
  opciones: OpcionesMatriz = {},
): Promise<MatrizAhorros | null> {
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

  const configuracion: ConfiguracionAhorro = {
    diaPago: configFila?.diaPago ?? CONFIGURACION_AHORRO_DEFECTO.diaPago,
    moraBase: configFila?.moraBase ?? CONFIGURACION_AHORRO_DEFECTO.moraBase,
    moraDiasBase: configFila?.moraDiasBase ?? CONFIGURACION_AHORRO_DEFECTO.moraDiasBase,
    moraPorDia: configFila?.moraPorDia ?? CONFIGURACION_AHORRO_DEFECTO.moraPorDia,
    valorPolla: configFila?.valorPolla ?? CONFIGURACION_AHORRO_DEFECTO.valorPolla,
    interesPrestamo: configFila?.interesPrestamo ?? CONFIGURACION_AHORRO_DEFECTO.interesPrestamo,
  };

  const anioInicio = Number(periodo.fechaInicio.slice(0, 4));
  const mesesCalculados = calcularPeriodo(anioInicio, configuracion.diaPago).meses;
  const meses = mesesCalculados.map((mes) => ({
    mes: mes.indice,
    nombre: mes.nombre,
    fechaLimite: mes.fechaLimite,
  }));

  const sociosDelPeriodo = await db
    .select({
      socioId: periodoSocios.socioId,
      nombre: socios.nombre,
      telefono: socios.telefono,
      numeroPolla: periodoSocios.numeroPolla,
      estado: periodoSocios.estado,
      cuotaBase: periodoSocios.cuotaAhorro,
    })
    .from(periodoSocios)
    .innerJoin(socios, eq(periodoSocios.socioId, socios.id))
    .where(
      and(
        eq(periodoSocios.periodoId, periodo.id),
        isNull(periodoSocios.deletedAt),
        opciones.socioId ? eq(periodoSocios.socioId, opciones.socioId) : undefined,
      ),
    )
    .orderBy(periodoSocios.numeroPolla);

  const cuotasGuardadas = await db
    .select()
    .from(cuotas)
    .where(
      and(
        eq(cuotas.periodoId, periodo.id),
        isNull(cuotas.deletedAt),
        opciones.socioId ? eq(cuotas.socioId, opciones.socioId) : undefined,
      ),
    );

  const idsCuotas = cuotasGuardadas.map((cuota) => cuota.id);

  const pagosGuardados = await db
    .select()
    .from(pagos)
    .where(
      and(
        eq(pagos.periodoId, periodo.id),
        inArray(pagos.concepto, ["ahorro", "polla"]),
        isNull(pagos.deletedAt),
        opciones.socioId ? eq(pagos.socioId, opciones.socioId) : undefined,
      ),
    );

  const morasGuardadas =
    idsCuotas.length > 0
      ? await db
          .select()
          .from(moras)
          .where(and(inArray(moras.cuotaId, idsCuotas), isNull(moras.deletedAt)))
      : [];

  const cuotaPorClave = new Map(
    cuotasGuardadas.map((cuota) => [clave(cuota.socioId, cuota.mes), cuota]),
  );

  type PagoCuota = { pagoId: string; monto: number; fechaPago: string; nota: string | null };

  function agruparPagos(concepto: "ahorro" | "polla"): Map<string, PagoCuota> {
    const mapa = new Map<string, PagoCuota>();

    for (const pago of pagosGuardados) {
      if (!pago.cuotaId || pago.concepto !== concepto) continue;

      const actual = mapa.get(pago.cuotaId);

      if (!actual) {
        mapa.set(pago.cuotaId, {
          pagoId: pago.id,
          monto: pago.monto,
          fechaPago: pago.fechaPago,
          nota: pago.nota,
        });
        continue;
      }

      mapa.set(pago.cuotaId, {
        pagoId: actual.pagoId,
        monto: actual.monto + pago.monto,
        fechaPago:
          pago.fechaPago.localeCompare(actual.fechaPago) > 0 ? pago.fechaPago : actual.fechaPago,
        nota: pago.nota ?? actual.nota,
      });
    }

    return mapa;
  }

  const pagosPorCuota = agruparPagos("ahorro");
  const pollasPorCuota = agruparPagos("polla");

  const moraPorCuota = new Map(morasGuardadas.map((mora) => [mora.cuotaId, mora]));
  const hoy = fechaHoyBogota();

  const filas: SocioAhorro[] = sociosDelPeriodo.map((socio) => {
    const cuotasVista: CuotaVista[] = meses.map((mes) => {
      const cuota = cuotaPorClave.get(clave(socio.socioId, mes.mes));
      const pago = cuota ? pagosPorCuota.get(cuota.id) : undefined;
      const pagoPolla = cuota ? pollasPorCuota.get(cuota.id) : undefined;
      const mora = cuota ? moraPorCuota.get(cuota.id) : undefined;

      const fechaLimite = cuota?.fechaLimite ?? mes.fechaLimite;
      const valorAhorro = cuota?.valorAhorro ?? socio.cuotaBase;
      const fechaPago = pago?.fechaPago ?? null;
      const valorPagado = pago?.monto ?? 0;
      const calculoMora = fechaPago
        ? sugerirMora(fechaLimite, fechaPago, configuracion)
        : { diasAtraso: 0, monto: 0 };

      return {
        cuotaId: cuota?.id ?? null,
        socioId: socio.socioId,
        mes: mes.mes,
        nombreMes: mes.nombre,
        fechaLimite,
        valorAhorro,
        valorPolla: cuota?.valorPolla ?? configuracion.valorPolla,
        pagoId: pago?.pagoId ?? null,
        fechaPago,
        valorPagado,
        pollaPagoId: pagoPolla?.pagoId ?? null,
        pollaPagada: Boolean(pagoPolla?.fechaPago),
        pollaValorPagado: pagoPolla?.monto ?? 0,
        pollaFechaPago: pagoPolla?.fechaPago ?? null,
        moraId: mora?.id ?? null,
        diasAtraso: mora?.diasAtraso ?? calculoMora.diasAtraso,
        moraSugerida: calculoMora.monto,
        moraFinal: mora?.montoFinal ?? 0,
        moraPagada: mora?.pagada ?? false,
        nota: pago?.nota ?? null,
        estado: calcularEstadoCuota({
          valorAhorro,
          valorPagado,
          fechaPago,
          fechaLimite,
          hoy,
          retirado: socio.estado === "retirado",
        }),
      };
    });

    const totalAhorrado = cuotasVista.reduce((total, cuota) => sumar(total, cuota.valorPagado), 0);
    const totalEsperado = cuotasVista.reduce((total, cuota) => sumar(total, cuota.valorAhorro), 0);
    const totalPollaEsperado = cuotasVista.reduce(
      (total, cuota) => sumar(total, cuota.valorPolla),
      0,
    );
    const totalPollaPagado = cuotasVista.reduce(
      (total, cuota) => sumar(total, cuota.pollaValorPagado),
      0,
    );
    const totalMoraPagada = cuotasVista.reduce(
      (total, cuota) => sumar(total, cuota.moraPagada ? cuota.moraFinal : 0),
      0,
    );
    const totalMoraPendiente = cuotasVista.reduce(
      (total, cuota) => sumar(total, cuota.moraPagada ? 0 : cuota.moraFinal),
      0,
    );
    const cuotasPagadas = cuotasVista.filter(
      (cuota) => cuota.estado === "a_tiempo" || cuota.estado === "con_mora",
    ).length;
    const cuotasVencidas = cuotasVista.filter(
      (cuota) => cuota.estado === "pendiente" || cuota.estado === "parcial",
    ).length;
    const saldoPendiente = cuotasVista.reduce(
      (total, cuota) => sumar(total, Math.max(0, cuota.valorAhorro - cuota.valorPagado)),
      0,
    );

    return {
      socioId: socio.socioId,
      nombre: socio.nombre,
      telefono: socio.telefono,
      numeroPolla: socio.numeroPolla,
      estado: socio.estado === "retirado" ? "retirado" : "activo",
      cuotaBase: socio.cuotaBase,
      cuotas: cuotasVista,
      totalAhorrado,
      totalEsperado,
      totalPollaEsperado,
      totalPollaPagado,
      totalMoraPagada,
      totalMoraPendiente,
      cuotasPagadas,
      cuotasVencidas,
      saldoPendiente,
    };
  });

  const totalesPorMes: TotalMes[] = meses.map((mes) => {
    const cuotasDelMes = filas.map((fila) => fila.cuotas[mes.mes - 1]);

    return {
      mes: mes.mes,
      nombreMes: mes.nombre,
      esperado: cuotasDelMes.reduce((total, cuota) => sumar(total, cuota.valorAhorro), 0),
      recaudado: cuotasDelMes.reduce((total, cuota) => sumar(total, cuota.valorPagado), 0),
      pollaEsperado: cuotasDelMes.reduce((total, cuota) => sumar(total, cuota.valorPolla), 0),
      pollaRecaudado: cuotasDelMes.reduce(
        (total, cuota) => sumar(total, cuota.pollaValorPagado),
        0,
      ),
      mora: cuotasDelMes.reduce((total, cuota) => sumar(total, cuota.moraFinal), 0),
      cuotasPagadas: cuotasDelMes.filter(
        (cuota) => cuota.estado === "a_tiempo" || cuota.estado === "con_mora",
      ).length,
      cuotasVencidas: cuotasDelMes.filter(
        (cuota) => cuota.estado === "pendiente" || cuota.estado === "parcial",
      ).length,
    };
  });

  const resumen: ResumenAhorros = {
    sociosActivos: filas.filter((fila) => fila.estado === "activo").length,
    sociosRetirados: filas.filter((fila) => fila.estado === "retirado").length,
    totalEsperado: filas.reduce((total, fila) => sumar(total, fila.totalEsperado), 0),
    totalRecaudado: filas.reduce((total, fila) => sumar(total, fila.totalAhorrado), 0),
    totalPollaEsperado: filas.reduce((total, fila) => sumar(total, fila.totalPollaEsperado), 0),
    totalPollaRecaudado: filas.reduce((total, fila) => sumar(total, fila.totalPollaPagado), 0),
    totalMoraRecaudada: filas.reduce((total, fila) => sumar(total, fila.totalMoraPagada), 0),
    totalMoraPendiente: filas.reduce((total, fila) => sumar(total, fila.totalMoraPendiente), 0),
    cuotasPagadas: filas.reduce((total, fila) => sumar(total, fila.cuotasPagadas), 0),
    cuotasVencidas: filas.reduce((total, fila) => sumar(total, fila.cuotasVencidas), 0),
    saldoPendiente: filas.reduce((total, fila) => sumar(total, fila.saldoPendiente), 0),
  };

  return {
    periodo: {
      id: periodo.id,
      nombre: periodo.nombre,
      fechaInicio: periodo.fechaInicio,
      fechaFin: periodo.fechaFin,
      estado: periodo.estado,
    },
    configuracion,
    hoy,
    meses,
    socios: filas,
    totalesPorMes,
    resumen,
  };
}

/**
 * Trae la cuota de un socio con sus totales. Devuelve null si el socio no
 * pertenece al periodo. La usa la vista "Mis ahorros".
 */
export async function cargarMisAhorros(periodoId: string, socioId: string) {
  const matriz = await cargarMatrizAhorros(periodoId, { socioId });
  const socio = matriz?.socios[0] ?? null;

  return { matriz, socio };
}

/** IDs de cuotas de un periodo, para consultas de mora. */
export async function listarCuotasDelPeriodo(periodoId: string) {
  return db
    .select({ id: cuotas.id, socioId: cuotas.socioId, mes: cuotas.mes })
    .from(cuotas)
    .where(and(eq(cuotas.periodoId, periodoId), isNull(cuotas.deletedAt)));
}

/** Pagos de ahorro activos de un periodo, ordenados por fecha. */
export async function listarPagosAhorro(periodoId: string) {
  return db
    .select()
    .from(pagos)
    .where(
      and(
        eq(pagos.periodoId, periodoId),
        eq(pagos.concepto, "ahorro"),
        isNull(pagos.deletedAt),
        isNotNull(pagos.cuotaId),
      ),
    )
    .orderBy(pagos.fechaPago);
}
