/** Reglas puras de los préstamos de la natillera. */

export type EstadoPrestamo = "activo" | "pagado";

/** Interés sugerido del mes: tasa mensual sobre el saldo de capital. */
export function calcularInteresSugerido(saldoCapital: number, tasaMensual: number): number {
  if (saldoCapital <= 0 || tasaMensual <= 0) return 0;
  return Math.round((saldoCapital * tasaMensual) / 100);
}

/** Saldo de capital después de sumar los abonos registrados. Nunca baja de cero. */
export function calcularSaldoCapital(monto: number, abonosCapital: number): number {
  return Math.max(0, monto - Math.max(0, abonosCapital));
}

/** Un préstamo queda pagado cuando ya no debe capital. */
export function estadoPrestamo(saldoCapital: number): EstadoPrestamo {
  return saldoCapital <= 0 ? "pagado" : "activo";
}

/** Un abono a capital no puede superar lo que se debe. */
export function abonoCapitalValido(capital: number, saldoCapital: number): boolean {
  return capital >= 0 && capital <= saldoCapital;
}

export type TotalesPrestamo = {
  interesPagado: number;
  capitalPagado: number;
  totalPagado: number;
  saldoCapital: number;
  interesSugerido: number;
};

/** Totales de un préstamo a partir de sus abonos. */
export function calcularTotalesPrestamo(
  monto: number,
  tasaMensual: number,
  pagos: { interes: number; capital: number }[],
): TotalesPrestamo {
  const interesPagado = pagos.reduce((total, pago) => total + pago.interes, 0);
  const capitalPagado = pagos.reduce((total, pago) => total + pago.capital, 0);
  const saldoCapital = calcularSaldoCapital(monto, capitalPagado);

  return {
    interesPagado,
    capitalPagado,
    totalPagado: interesPagado + capitalPagado,
    saldoCapital,
    interesSugerido: calcularInteresSugerido(saldoCapital, tasaMensual),
  };
}
