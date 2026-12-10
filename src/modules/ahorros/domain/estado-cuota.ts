export const ESTADOS_CUOTA = [
  "a_tiempo",
  "con_mora",
  "parcial",
  "pendiente",
  "programada",
  "retirado",
] as const;

export type EstadoCuota = (typeof ESTADOS_CUOTA)[number];

export const ETIQUETA_ESTADO: Record<EstadoCuota, string> = {
  a_tiempo: "A tiempo",
  con_mora: "Con mora",
  parcial: "Parcial",
  pendiente: "Pendiente",
  programada: "Programada",
  retirado: "Retirado",
};

export type DatosEstadoCuota = {
  valorAhorro: number;
  valorPagado: number;
  fechaPago: string | null;
  fechaLimite: string;
  /** Fecha de hoy en formato YYYY-MM-DD, en America/Bogota. */
  hoy: string;
  retirado?: boolean;
};

/**
 * Estado visible de una cuota en la matriz.
 * Las fechas ISO cortas se comparan como texto.
 */
export function calcularEstadoCuota({
  valorAhorro,
  valorPagado,
  fechaPago,
  fechaLimite,
  hoy,
  retirado = false,
}: DatosEstadoCuota): EstadoCuota {
  if (!fechaPago || valorPagado <= 0) {
    if (retirado) return "retirado";
    return fechaLimite < hoy ? "pendiente" : "programada";
  }

  if (valorPagado < valorAhorro) return "parcial";

  return fechaPago <= fechaLimite ? "a_tiempo" : "con_mora";
}
