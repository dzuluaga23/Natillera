/**
 * Reglas del sorteo mensual de la polla.
 *
 * Se juega el último viernes de cada mes con las dos últimas cifras de la
 * Lotería de Medellín. El premio y la ganancia que ve el administrador son
 * sugeridos; él puede sobrescribirlos antes de guardar.
 */

export type AsignacionPolla = {
  socioId: string;
  numeroPolla: string;
  estado: string;
};

export type GanadorPolla = {
  socioId: string;
  numeroPolla: string;
};

export type ResultadoPolla = {
  premio: number;
  ganancia: number;
};

/**
 * Toma las dos últimas cifras de un resultado de lotería.
 * Acepta `12345` → `"45"`, `"045"` → `"45"`, `"7"` → `"07"`.
 * Devuelve `null` si no es un número entero positivo.
 */
export function ultimasDosCifras(valor: string | number | null | undefined): string | null {
  if (valor === null || valor === undefined) return null;

  const texto = String(valor).trim();

  if (!/^\d+$/.test(texto)) return null;

  return texto.slice(-2).padStart(2, "0");
}

/**
 * Busca al socio dueño del número que cayó. Un número de un socio retirado
 * queda inactivo: se trata como si no hubiera caído nadie.
 */
export function buscarGanador(
  asignaciones: AsignacionPolla[],
  numeroLoteria: string | null | undefined,
): GanadorPolla | null {
  const numero = ultimasDosCifras(numeroLoteria);

  if (!numero) return null;

  const asignacion = asignaciones.find(
    (item) => item.numeroPolla === numero && item.estado === "activo",
  );

  return asignacion ? { socioId: asignacion.socioId, numeroPolla: asignacion.numeroPolla } : null;
}

/**
 * Recaudo sugerido: un aporte por cada socio activo del periodo.
 * Los retirados conservan su número, pero no participan.
 */
export function recaudoSugerido(valorPolla: number, sociosActivos: number): number {
  return Math.max(0, Math.trunc(valorPolla)) * Math.max(0, sociosActivos);
}

/**
 * Si cae el número de un socio al día, gana la mitad del recaudo y la otra
 * mitad es ganancia. Si no cae, o el ganador no estaba al día, todo el
 * recaudo pasa a ganancia.
 */
export function calcularResultadoPolla(opciones: {
  recaudo: number;
  hayGanador: boolean;
  estabaAlDia: boolean;
}): ResultadoPolla {
  const recaudo = Math.max(0, Math.trunc(opciones.recaudo));
  const premio = opciones.hayGanador && opciones.estabaAlDia ? Math.floor(recaudo / 2) : 0;

  return { premio, ganancia: recaudo - premio };
}

/** Parte igual de la ganancia para cada socio activo. */
export function gananciaPorSocio(ganancia: number, sociosActivos: number): number {
  if (sociosActivos <= 0) return 0;

  return Math.floor(Math.max(0, Math.trunc(ganancia)) / sociosActivos);
}
