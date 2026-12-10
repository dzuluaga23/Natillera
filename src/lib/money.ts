const copFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 0,
});

/** Formatea un valor entero en pesos colombianos. */
export function formatCOP(value: number | bigint | null | undefined): string {
  if (value === null || value === undefined) return copFormatter.format(0);
  return copFormatter.format(Number(value));
}

/** Formatea un número entero con separadores de miles. */
export function formatNumber(value: number | bigint | null | undefined): string {
  if (value === null || value === undefined) return numberFormatter.format(0);
  return numberFormatter.format(Number(value));
}

/**
 * Formato corto para celdas de matriz: $50k, $1,2M.
 * No se usa para valores legales o liquidaciones; allí va `formatCOP`.
 */
export function formatCOPCompacto(value: number | bigint | null | undefined): string {
  const monto = Number(value ?? 0);

  if (monto >= 1_000_000) {
    const millones = monto / 1_000_000;
    return `$${millones.toLocaleString("es-CO", { maximumFractionDigits: 1 })}M`;
  }

  if (monto >= 1_000) {
    return `$${Math.round(monto / 1_000)}k`;
  }

  return `$${monto}`;
}

/** Convierte texto libre en un entero de pesos. Acepta "$ 50.000" o "50000". */
export function parseCOP(input: string): number {
  const digits = input.replace(/[^\d-]/g, "");
  const value = Number.parseInt(digits, 10);
  return Number.isNaN(value) ? 0 : value;
}

/** Redondea a pesos enteros. La natillera no usa centavos. */
export function toCOP(value: number): number {
  return Math.round(value);
}
