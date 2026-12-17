/**
 * Reglas de la liquidación del periodo.
 *
 * Total a entregar = ahorros acumulados
 *   + parte igual de las ganancias comunes
 *   − deudas pendientes (ahorro, polla, mora, préstamos y boletas de rifa).
 *
 * Las ganancias se reparten solo entre los socios activos. Los retirados
 * conservan sus ahorros, pero no participan del reparto.
 */

export type EstadoSocioLiquidacion = "activo" | "retirado";

export type AportesSocioLiquidacion = {
  socioId: string;
  nombre: string;
  numeroPolla: string;
  estado: EstadoSocioLiquidacion;
  ahorros: number;
  deudaAhorro: number;
  deudaPolla: number;
  deudaMora: number;
  deudaPrestamos: number;
  deudaRifas: number;
};

export type GananciasComunes = {
  mora: number;
  polla: number;
  rifas: number;
  intereses: number;
};

export type DeudasLiquidacion = {
  ahorro: number;
  polla: number;
  mora: number;
  prestamos: number;
  rifas: number;
  total: number;
};

export type LiquidacionSocio = AportesSocioLiquidacion & {
  deudas: number;
  parteGanancias: number;
  total: number;
};

export type ResumenLiquidacion = {
  sociosActivos: number;
  sociosRetirados: number;
  ganancias: GananciasComunes;
  totalGanancias: number;
  parteGanancias: number;
  totalGananciasRepartidas: number;
  gananciasSinRepartir: number;
  totalAhorros: number;
  deudas: DeudasLiquidacion;
  totalAEntregar: number;
};

export type ResultadoLiquidacion = {
  socios: LiquidacionSocio[];
  resumen: ResumenLiquidacion;
};

function enteroNoNegativo(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.max(0, Math.trunc(valor));
}

function sumar(valores: number[]): number {
  return valores.reduce((total, valor) => total + valor, 0);
}

export function calcularLiquidacion(
  socios: AportesSocioLiquidacion[],
  ganancias: GananciasComunes,
): ResultadoLiquidacion {
  const gananciasNormalizadas: GananciasComunes = {
    mora: enteroNoNegativo(ganancias.mora),
    polla: enteroNoNegativo(ganancias.polla),
    rifas: enteroNoNegativo(ganancias.rifas),
    intereses: enteroNoNegativo(ganancias.intereses),
  };

  const totalGanancias = sumar(Object.values(gananciasNormalizadas));
  const sociosActivos = socios.filter((socio) => socio.estado === "activo").length;
  const parteGanancias = sociosActivos > 0 ? Math.floor(totalGanancias / sociosActivos) : 0;

  const filas: LiquidacionSocio[] = socios.map((socio) => {
    const ahorros = enteroNoNegativo(socio.ahorros);
    const deudaAhorro = enteroNoNegativo(socio.deudaAhorro);
    const deudaPolla = enteroNoNegativo(socio.deudaPolla);
    const deudaMora = enteroNoNegativo(socio.deudaMora);
    const deudaPrestamos = enteroNoNegativo(socio.deudaPrestamos);
    const deudaRifas = enteroNoNegativo(socio.deudaRifas);
    const deudas = sumar([deudaAhorro, deudaPolla, deudaMora, deudaPrestamos, deudaRifas]);
    const parte = socio.estado === "activo" ? parteGanancias : 0;

    return {
      ...socio,
      ahorros,
      deudaAhorro,
      deudaPolla,
      deudaMora,
      deudaPrestamos,
      deudaRifas,
      deudas,
      parteGanancias: parte,
      total: ahorros + parte - deudas,
    };
  });

  const deudas: DeudasLiquidacion = {
    ahorro: sumar(filas.map((fila) => fila.deudaAhorro)),
    polla: sumar(filas.map((fila) => fila.deudaPolla)),
    mora: sumar(filas.map((fila) => fila.deudaMora)),
    prestamos: sumar(filas.map((fila) => fila.deudaPrestamos)),
    rifas: sumar(filas.map((fila) => fila.deudaRifas)),
    total: sumar(filas.map((fila) => fila.deudas)),
  };

  const totalGananciasRepartidas = parteGanancias * sociosActivos;

  return {
    socios: filas,
    resumen: {
      sociosActivos,
      sociosRetirados: filas.length - sociosActivos,
      ganancias: gananciasNormalizadas,
      totalGanancias,
      parteGanancias,
      totalGananciasRepartidas,
      gananciasSinRepartir: totalGanancias - totalGananciasRepartidas,
      totalAhorros: sumar(filas.map((fila) => fila.ahorros)),
      deudas,
      totalAEntregar: sumar(filas.map((fila) => fila.total)),
    },
  };
}
