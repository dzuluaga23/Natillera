/** Conciliación entre el dinero real en bolsillos y lo que dicen los registros. */

export type ComponentesConciliacion = {
  /** Entradas que vienen de los módulos de negocio. */
  ahorros: number;
  polla: number;
  rifas: number;
  mora: number;
  intereses: number;
  capitalRecuperado: number;
  /** Salidas que vienen de los módulos de negocio. */
  premiosPolla: number;
  premiosRifas: number;
  capitalPrestado: number;
  /** Movimientos manuales que no representan un pago o premio del sistema. */
  otrosIngresos: number;
  otrosEgresos: number;
};

export type Conciliacion = {
  ingresos: number;
  egresos: number;
  esperado: number;
  diferencia: number;
};

/**
 * El esperado suma los registros de negocio y los movimientos manuales
 * (gastos, ajustes y otros). Los movimientos que replican un pago o premio no
 * se suman aquí: ya están representados por los registros del módulo.
 */
export function calcularConciliacion(
  componentes: ComponentesConciliacion,
  enBolsillos: number,
): Conciliacion {
  const ingresos =
    componentes.ahorros +
    componentes.polla +
    componentes.rifas +
    componentes.mora +
    componentes.intereses +
    componentes.capitalRecuperado +
    componentes.otrosIngresos;

  const egresos =
    componentes.premiosPolla +
    componentes.premiosRifas +
    componentes.capitalPrestado +
    componentes.otrosEgresos;

  const esperado = ingresos - egresos;

  return {
    ingresos,
    egresos,
    esperado,
    diferencia: enBolsillos - esperado,
  };
}

export function conciliacionCuadra(diferencia: number): boolean {
  return diferencia === 0;
}
