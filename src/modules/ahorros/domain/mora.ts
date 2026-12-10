import { differenceInCalendarDays, parseISO } from "date-fns";

/**
 * Regla de mora del periodo. Los valores salen de `configuracion_periodo`
 * y el administrador puede sobrescribir el monto final de cada cuota.
 */
export type ReglaMora = {
  moraBase: number;
  moraDiasBase: number;
  moraPorDia: number;
};

export type MoraSugerida = {
  diasAtraso: number;
  monto: number;
};

export const REGLA_MORA_DEFECTO: ReglaMora = {
  moraBase: 5_000,
  moraDiasBase: 3,
  moraPorDia: 1_000,
};

function fechaValida(fecha: string): boolean {
  return !Number.isNaN(parseISO(fecha).getTime());
}

/** Días calendario de atraso; nunca negativo. */
export function calcularDiasAtraso(fechaLimite: string, fechaPago: string): number {
  if (!fechaValida(fechaLimite) || !fechaValida(fechaPago)) return 0;

  return Math.max(0, differenceInCalendarDays(parseISO(fechaPago), parseISO(fechaLimite)));
}

/**
 * Mora sugerida solo sobre el ahorro:
 * - Hasta la fecha límite: $0.
 * - Dentro de los días de gracia: mora base.
 * - Después: mora base + mora por día por cada día extra.
 *
 * Con los valores por defecto y pago el día 24 (límite 20): $6.000.
 */
export function sugerirMora(
  fechaLimite: string,
  fechaPago: string,
  regla: ReglaMora = REGLA_MORA_DEFECTO,
): MoraSugerida {
  const diasAtraso = calcularDiasAtraso(fechaLimite, fechaPago);

  if (diasAtraso <= 0) {
    return { diasAtraso: 0, monto: 0 };
  }

  const base = Math.max(0, Math.trunc(regla.moraBase));
  const diasBase = Math.max(0, Math.trunc(regla.moraDiasBase));
  const porDia = Math.max(0, Math.trunc(regla.moraPorDia));

  if (diasAtraso <= diasBase) {
    return { diasAtraso, monto: base };
  }

  return {
    diasAtraso,
    monto: base + porDia * (diasAtraso - diasBase),
  };
}
