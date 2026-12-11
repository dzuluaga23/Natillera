import { listarNumerosPolla, normalizarNumeroPolla } from "@/modules/polla/domain/numero-polla";

/**
 * Reglas de las rifas.
 *
 * Cada rifa usa los 100 números del 00 al 99. Con 25 socios se reparten 4
 * boletas por socio: su propio número de polla más 3 al azar. Si la cantidad
 * de socios no divide exacto, el sobrante se reparte entre los primeros y el
 * administrador puede ajustarlo a mano.
 */

export const TOTAL_NUMEROS_RIFA = listarNumerosPolla().length;

export type SocioRifa = {
  socioId: string;
  numeroPolla: string;
};

export type RepartoBoletas = {
  socioId: string;
  numeros: string[];
};

export type CupoBoletas = {
  porSocio: number;
  sobrante: number;
};

export function calcularCupo(totalSocios: number): CupoBoletas {
  if (totalSocios <= 0) return { porSocio: 0, sobrante: 0 };

  const porSocio = Math.floor(TOTAL_NUMEROS_RIFA / totalSocios);

  return { porSocio, sobrante: TOTAL_NUMEROS_RIFA - porSocio * totalSocios };
}

/** Baraja en sitio con Fisher-Yates usando el generador recibido. */
function barajar<T>(valores: T[], rng: () => number): T[] {
  for (let indice = valores.length - 1; indice > 0; indice -= 1) {
    const destino = Math.floor(rng() * (indice + 1));
    [valores[indice], valores[destino]] = [valores[destino], valores[indice]];
  }

  return valores;
}

/**
 * Reparte las 100 boletas entre los socios. Cada uno recibe su número de
 * polla y completa su cupo con números libres barajados. Lanza un error si
 * los números de polla se repiten o si hay más de 100 socios.
 */
export function repartirBoletas(
  socios: SocioRifa[],
  rng: () => number = Math.random,
): RepartoBoletas[] {
  if (socios.length > TOTAL_NUMEROS_RIFA) {
    throw new Error("No puede haber más socios que números de rifa.");
  }

  const propios = new Set<string>();

  for (const socio of socios) {
    const numero = normalizarNumeroPolla(socio.numeroPolla);

    if (!numero) {
      throw new Error(`El número de polla "${socio.numeroPolla}" no es válido.`);
    }

    if (propios.has(numero)) {
      throw new Error(`El número de polla ${numero} está repetido entre los socios.`);
    }

    propios.add(numero);
  }

  const cupo = calcularCupo(socios.length);
  const libres = barajar(
    listarNumerosPolla().filter((numero) => !propios.has(numero)),
    rng,
  );

  let cursor = 0;
  const reparto: RepartoBoletas[] = socios.map((socio) => ({
    socioId: socio.socioId,
    numeros: [normalizarNumeroPolla(socio.numeroPolla) as string],
  }));

  for (const item of reparto) {
    while (item.numeros.length < cupo.porSocio && cursor < libres.length) {
      item.numeros.push(libres[cursor]);
      cursor += 1;
    }
  }

  for (let indice = 0; indice < cupo.sobrante && cursor < libres.length; indice += 1) {
    reparto[indice].numeros.push(libres[cursor]);
    cursor += 1;
  }

  return reparto.map((item) => ({
    ...item,
    numeros: [...item.numeros].sort((a, b) => a.localeCompare(b)),
  }));
}

export function calcularRecaudoRifa(valorBoleta: number, cantidadBoletas: number): number {
  return Math.max(0, Math.trunc(valorBoleta)) * Math.max(0, Math.trunc(cantidadBoletas));
}

/** Ganancia de la rifa: lo recaudado menos el premio. Nunca negativa. */
export function calcularGananciaRifa(recaudo: number, premio: number): number {
  return Math.max(0, Math.trunc(recaudo) - Math.trunc(premio));
}

/** Parte igual de la ganancia para cada socio activo. */
export function gananciaRifaPorSocio(ganancia: number, sociosActivos: number): number {
  if (sociosActivos <= 0) return 0;

  return Math.floor(Math.max(0, Math.trunc(ganancia)) / sociosActivos);
}
