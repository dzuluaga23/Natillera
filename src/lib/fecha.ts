import { differenceInCalendarDays, parseISO } from "date-fns";

/** Fecha de hoy en America/Bogota con formato YYYY-MM-DD. */
export function fechaHoyBogota(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

/** Días calendario entre hoy y una fecha ISO; negativo si la fecha ya pasó. */
export function diasHasta(fecha: string, hoy = fechaHoyBogota()): number {
  const destino = parseISO(fecha);
  const origen = parseISO(hoy);

  if (Number.isNaN(destino.getTime()) || Number.isNaN(origen.getTime())) return 0;

  return differenceInCalendarDays(destino, origen);
}

/** Formatea una fecha y hora en español, siempre en America/Bogota. */
export function formatFechaHoraBogota(fecha: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(fecha);
}
