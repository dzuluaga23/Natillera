/**
 * Utilidades para exportar a CSV compatible con Excel en español.
 *
 * Se agrega BOM UTF-8 para que Excel reconozca las tildes y se usa punto y
 * coma como separador, que es el que espera Excel en configuración es-CO.
 */

export const SEPARADOR_CSV = ";";

export function escaparCeldaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return "";

  const texto = String(valor);

  if (/[";,\r\n]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }

  return texto;
}

export function construirCsv(
  filas: (string | number | null | undefined)[][],
  separador = SEPARADOR_CSV,
): string {
  const contenido = filas.map((fila) => fila.map(escaparCeldaCsv).join(separador)).join("\r\n");

  return `\uFEFF${contenido}\r\n`;
}

/** Convierte un texto en un nombre de archivo seguro y sin tildes. */
export function slugArchivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Cabecera HTTP de descarga para un archivo CSV. */
export function cabeceraCsv(nombreArchivo: string): HeadersInit {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
    "Cache-Control": "no-store",
  };
}
