import { config } from "dotenv";

config({ path: ".env.local" });

import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { buscarGanador, calcularResultadoPolla } from "../modules/polla/domain/sorteo";
import {
  calcularGananciaRifa,
  calcularRecaudoRifa,
  repartirBoletas,
} from "../modules/rifas/domain/rifa";

const NOMBRES_DEMO = [
  "Ana María Restrepo",
  "Carlos Andrés Pérez",
  "Diana Carolina Gómez",
  "Juan Pablo Rodríguez",
  "Laura Sofía Martínez",
  "Andrés Felipe García",
  "Camila Torres",
  "Santiago Mejía",
  "Valentina Ramírez",
  "Sebastián Castro",
  "Natalia Herrera",
  "Diego Alejandro López",
  "Paula Andrea Ríos",
  "Julián Esteban Mora",
  "Manuela Cardona",
  "Felipe Ospina",
  "Sara Lucía Vargas",
  "Mateo Jaramillo",
  "Daniela Zapata",
  "Nicolás Arango",
  "Isabella Quintero",
  "Samuel Betancur",
  "Mariana Salazar",
  "Tomás Echeverri",
  "Gabriela Uribe",
];

const CUOTA_AHORRO_DEMO = 50_000;

/**
 * Números de polla demo: dispersos y elegidos, no consecutivos.
 * El padrón va de 00 a 99; nadie "hereda" el consecutivo de la lista de socios.
 */
const NUMEROS_POLLA_DEMO = [
  "03",
  "07",
  "11",
  "16",
  "22",
  "28",
  "31",
  "35",
  "41",
  "44",
  "47",
  "53",
  "58",
  "61",
  "66",
  "72",
  "77",
  "81",
  "85",
  "89",
  "92",
  "94",
  "96",
  "98",
  "99",
];

/** Resultados demo de la Lotería de Medellín, uno por mes. */
const NUMEROS_LOTERIA_DEMO = [
  "03",
  "45",
  "11",
  "88",
  "22",
  "16",
  "31",
  "99",
  "41",
  "70",
  "58",
  "92",
];

type Credenciales = {
  username: string;
  password: string;
  email: string;
  name: string;
  role: "admin" | "socio";
  socioId?: string;
};

async function main() {
  const { db } = await import("./index");
  const schema = await import("./schema");
  const { calcularPeriodo } = await import("../lib/periods");

  console.log("\n🌱 Sembrando datos demo de NatilleraApp...\n");

  async function asegurarPeriodo(anioInicio: number, estado: "activo" | "cerrado") {
    const calculado = calcularPeriodo(anioInicio);
    const [existente] = await db
      .select()
      .from(schema.periodos)
      .where(eq(schema.periodos.nombre, calculado.nombre))
      .limit(1);

    if (existente) {
      console.log(`  · periodo ${calculado.nombre} ya existe (${existente.estado})`);
      return existente;
    }

    const [periodo] = await db
      .insert(schema.periodos)
      .values({
        nombre: calculado.nombre,
        fechaInicio: calculado.fechaInicio,
        fechaFin: calculado.fechaFin,
        estado,
      })
      .returning();

    await db.insert(schema.configuracionPeriodo).values({
      periodoId: periodo.id,
      diaPago: 20,
      moraBase: 5_000,
      moraDiasBase: 3,
      moraPorDia: 1_000,
      valorPolla: 10_000,
      interesPrestamo: 5,
    });

    console.log(`  · periodo ${calculado.nombre} creado (${estado})`);
    return periodo;
  }

  async function asegurarSociosYAsignaciones(periodoId: string) {
    if (NUMEROS_POLLA_DEMO.length !== NOMBRES_DEMO.length) {
      throw new Error("La semilla necesita un número de polla por cada socio demo.");
    }

    for (const [indice, nombre] of NOMBRES_DEMO.entries()) {
      const [existenteSocio] = await db
        .select()
        .from(schema.socios)
        .where(and(eq(schema.socios.nombre, nombre), isNull(schema.socios.deletedAt)))
        .limit(1);

      let socio = existenteSocio;

      if (!socio) {
        const [creado] = await db
          .insert(schema.socios)
          .values({ nombre, telefono: `300 000 00${String(indice).padStart(2, "0")}` })
          .returning();
        socio = creado;
      }

      const numeroPolla = NUMEROS_POLLA_DEMO[indice];
      const [asignacion] = await db
        .select()
        .from(schema.periodoSocios)
        .where(
          and(
            eq(schema.periodoSocios.periodoId, periodoId),
            eq(schema.periodoSocios.socioId, socio.id),
          ),
        )
        .limit(1);

      if (!asignacion) {
        await db.insert(schema.periodoSocios).values({
          periodoId,
          socioId: socio.id,
          numeroPolla,
          cuotaAhorro: CUOTA_AHORRO_DEMO,
          estado: "activo",
        });
      }
    }

    console.log(`  · ${NOMBRES_DEMO.length} socios asegurados con 25 de los 100 números`);
  }

  /** Suma días a una fecha ISO corta sin depender de la zona horaria. */
  function sumarDias(fecha: string, dias: number): string {
    const valor = new Date(`${fecha}T12:00:00Z`);
    valor.setUTCDate(valor.getUTCDate() + dias);
    return valor.toISOString().slice(0, 10);
  }

  /**
   * Siembra cuotas, pagos y moras demo de forma idempotente.
   * El periodo anterior queda con historia completa; el activo con pagos adelantados.
   */
  async function sembrarAhorros(periodoId: string, anioInicio: number, esAnterior: boolean) {
    const meses = calcularPeriodo(anioInicio, 20).meses;
    const asignaciones = await db
      .select({
        socioId: schema.periodoSocios.socioId,
        numeroPolla: schema.periodoSocios.numeroPolla,
        estado: schema.periodoSocios.estado,
      })
      .from(schema.periodoSocios)
      .where(
        and(eq(schema.periodoSocios.periodoId, periodoId), isNull(schema.periodoSocios.deletedAt)),
      )
      .orderBy(schema.periodoSocios.numeroPolla);

    const numerosRetirados = new Set(["16", "85"]);
    let cuotasCreadas = 0;
    let pagosCreados = 0;
    let morasCreadas = 0;

    for (const [indice, asignacion] of asignaciones.entries()) {
      const esRetirado = esAnterior && numerosRetirados.has(asignacion.numeroPolla);

      if (esRetirado && asignacion.estado !== "retirado") {
        await db
          .update(schema.periodoSocios)
          .set({
            estado: "retirado",
            fechaRetiro: "2026-06-30",
            motivoRetiro: "Se retiró a mitad de periodo (demo)",
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.periodoSocios.periodoId, periodoId),
              eq(schema.periodoSocios.socioId, asignacion.socioId),
            ),
          );
      }

      for (const mes of meses) {
        const [cuotaExistente] = await db
          .select({ id: schema.cuotas.id })
          .from(schema.cuotas)
          .where(
            and(
              eq(schema.cuotas.periodoId, periodoId),
              eq(schema.cuotas.socioId, asignacion.socioId),
              eq(schema.cuotas.mes, mes.indice),
              isNull(schema.cuotas.deletedAt),
            ),
          )
          .limit(1);

        let cuotaId = cuotaExistente?.id;

        if (!cuotaId) {
          const [creada] = await db
            .insert(schema.cuotas)
            .values({
              periodoId,
              socioId: asignacion.socioId,
              mes: mes.indice,
              fechaLimite: mes.fechaLimite,
              valorAhorro: CUOTA_AHORRO_DEMO,
              valorPolla: 10_000,
            })
            .returning({ id: schema.cuotas.id });

          cuotaId = creada.id;
          cuotasCreadas += 1;
        }

        const [pagoExistente] = await db
          .select({ id: schema.pagos.id })
          .from(schema.pagos)
          .where(
            and(
              eq(schema.pagos.cuotaId, cuotaId),
              eq(schema.pagos.concepto, "ahorro"),
              isNull(schema.pagos.deletedAt),
            ),
          )
          .limit(1);

        if (pagoExistente) continue;

        const pagaEsteMes = esAnterior
          ? (!esRetirado || mes.indice <= 6) && !(indice % 9 === 4 && mes.indice >= 10)
          : mes.indice === 1;

        if (!pagaEsteMes) continue;

        const pagaTarde = esAnterior && (indice * 12 + mes.indice) % 17 === 0;
        const fechaPago = esAnterior
          ? sumarDias(mes.fechaLimite, pagaTarde ? 4 : -2)
          : sumarDias(mes.fechaLimite, -25);

        await db.insert(schema.pagos).values({
          periodoId,
          socioId: asignacion.socioId,
          cuotaId,
          concepto: "ahorro",
          monto: CUOTA_AHORRO_DEMO,
          fechaPago,
          nota: esAnterior ? null : "Pago adelantado antes de iniciar el periodo (demo)",
        });

        pagosCreados += 1;

        if (pagaTarde) {
          await db.insert(schema.moras).values({
            cuotaId,
            diasAtraso: 4,
            montoSugerido: 6_000,
            montoFinal: 6_000,
            pagada: true,
          });

          morasCreadas += 1;
        }
      }
    }

    console.log(
      `  · ahorros ${esAnterior ? "del periodo anterior" : "del periodo activo"}: ${cuotasCreadas} cuota(s), ${pagosCreados} pago(s), ${morasCreadas} mora(s) nuevas`,
    );
  }

  /**
   * Siembra pagos de polla y resultados mensuales. El periodo anterior queda
   * con los 12 sorteos jugados; el activo con el primer mes como demo.
   */
  async function sembrarPolla(periodoId: string, anioInicio: number, esAnterior: boolean) {
    const { calcularPeriodo, ultimoViernes } = await import("../lib/periods");
    const meses = calcularPeriodo(anioInicio, 20).meses;
    const asignaciones = await db
      .select({
        socioId: schema.periodoSocios.socioId,
        numeroPolla: schema.periodoSocios.numeroPolla,
        estado: schema.periodoSocios.estado,
      })
      .from(schema.periodoSocios)
      .where(
        and(eq(schema.periodoSocios.periodoId, periodoId), isNull(schema.periodoSocios.deletedAt)),
      );

    async function buscarPagoPolla(socioId: string, mes: number) {
      const [cuota] = await db
        .select({ id: schema.cuotas.id })
        .from(schema.cuotas)
        .where(
          and(
            eq(schema.cuotas.periodoId, periodoId),
            eq(schema.cuotas.socioId, socioId),
            eq(schema.cuotas.mes, mes),
            isNull(schema.cuotas.deletedAt),
          ),
        )
        .limit(1);

      if (!cuota) return null;

      const [pago] = await db
        .select({ id: schema.pagos.id })
        .from(schema.pagos)
        .where(
          and(
            eq(schema.pagos.cuotaId, cuota.id),
            eq(schema.pagos.concepto, "polla"),
            isNull(schema.pagos.deletedAt),
          ),
        )
        .limit(1);

      return { cuotaId: cuota.id, pagoId: pago?.id ?? null };
    }

    let pagosCreados = 0;
    let sorteosCreados = 0;

    for (const mes of meses) {
      for (const [indice, asignacion] of asignaciones.entries()) {
        // Los retirados dejan de pagar desde julio del periodo anterior.
        if (esAnterior && asignacion.estado === "retirado" && mes.indice > 7) continue;

        const debePagar = esAnterior ? (indice * 5 + mes.indice) % 23 !== 0 : mes.indice === 1;

        if (!debePagar) continue;

        const cuota = await buscarPagoPolla(asignacion.socioId, mes.indice);

        if (!cuota || cuota.pagoId) continue;

        await db.insert(schema.pagos).values({
          periodoId,
          socioId: asignacion.socioId,
          cuotaId: cuota.cuotaId,
          concepto: "polla",
          monto: 10_000,
          fechaPago: esAnterior ? sumarDias(mes.fechaLimite, -3) : sumarDias(mes.fechaLimite, -25),
          nota: esAnterior ? null : "Polla adelantada (demo)",
        });

        pagosCreados += 1;
      }

      // El periodo anterior tiene historia completa; el activo solo un demo.
      if (!esAnterior && mes.indice !== 1) continue;

      const [existente] = await db
        .select({ id: schema.pollaSorteos.id })
        .from(schema.pollaSorteos)
        .where(
          and(
            eq(schema.pollaSorteos.periodoId, periodoId),
            eq(schema.pollaSorteos.mes, mes.indice),
            isNull(schema.pollaSorteos.deletedAt),
          ),
        )
        .limit(1);

      if (existente) continue;

      const numeroLoteria = NUMEROS_LOTERIA_DEMO[mes.indice - 1];
      const ganador = buscarGanador(asignaciones, numeroLoteria);
      const activosMes = asignaciones.filter(
        (asignacion) => asignacion.estado === "activo" || mes.indice <= 7,
      ).length;
      const recaudo = 10_000 * activosMes;
      let estabaAlDia = false;

      if (ganador) {
        const cuota = await buscarPagoPolla(ganador.socioId, mes.indice);
        estabaAlDia = Boolean(cuota?.pagoId);
      }

      const resultado = calcularResultadoPolla({
        recaudo,
        hayGanador: Boolean(ganador),
        estabaAlDia,
      });

      await db.insert(schema.pollaSorteos).values({
        periodoId,
        mes: mes.indice,
        fechaJuego: ultimoViernes(mes.anio, mes.mes),
        numeroLoteria,
        socioGanadorId: ganador?.socioId ?? null,
        estabaAlDia,
        recaudo,
        premio: resultado.premio,
        ganancia: resultado.ganancia,
        nota: esAnterior ? null : "Resultado demo del primer mes",
      });

      sorteosCreados += 1;
    }

    console.log(
      `  · polla ${esAnterior ? "del periodo anterior" : "del periodo activo"}: ${pagosCreados} pago(s), ${sorteosCreados} sorteo(s) nuevos`,
    );
  }

  /**
   * Siembra una rifa demo por periodo con las 100 boletas repartidas.
   * La del periodo anterior queda cerrada y con boletas pagadas.
   */
  async function sembrarRifas(periodoId: string, esAnterior: boolean) {
    const nombre = esAnterior ? "Rifa de mitad de año" : "Rifa de Navidad";

    const [existente] = await db
      .select({ id: schema.rifas.id })
      .from(schema.rifas)
      .where(
        and(
          eq(schema.rifas.periodoId, periodoId),
          eq(schema.rifas.nombre, nombre),
          isNull(schema.rifas.deletedAt),
        ),
      )
      .limit(1);

    if (existente) {
      console.log(`  · rifa "${nombre}" ya existe`);
      return;
    }

    const asignaciones = await db
      .select({
        socioId: schema.periodoSocios.socioId,
        numeroPolla: schema.periodoSocios.numeroPolla,
      })
      .from(schema.periodoSocios)
      .where(
        and(
          eq(schema.periodoSocios.periodoId, periodoId),
          eq(schema.periodoSocios.estado, "activo"),
          isNull(schema.periodoSocios.deletedAt),
        ),
      );

    if (asignaciones.length === 0) return;

    const reparto = repartirBoletas(asignaciones);
    const boletas = reparto.flatMap((item) =>
      item.numeros.map((numero, orden) => ({ socioId: item.socioId, numero, orden })),
    );

    const premio = esAnterior ? 500_000 : 1_000_000;
    const valorBoleta = esAnterior ? 10_000 : 20_000;
    const recaudo = calcularRecaudoRifa(valorBoleta, boletas.length);
    const ganancia = calcularGananciaRifa(recaudo, premio);
    const numeroGanador = esAnterior ? (boletas[41]?.numero ?? null) : null;

    await db.transaction(async (tx) => {
      const [creada] = await tx
        .insert(schema.rifas)
        .values({
          periodoId,
          nombre,
          premio,
          valorBoleta,
          fecha: esAnterior ? "2026-06-20" : "2026-12-20",
          numeroGanador,
          recaudo,
          ganancia,
          estado: esAnterior ? "cerrada" : "abierta",
          nota: "Rifa demo de la semilla",
        })
        .returning({ id: schema.rifas.id });

      await tx.insert(schema.rifaBoletas).values(
        boletas.map((boleta, indice) => ({
          rifaId: creada.id,
          numero: boleta.numero,
          socioId: boleta.socioId,
          pagada: esAnterior ? indice < 60 : false,
        })),
      );
    });

    console.log(
      `  · rifa "${nombre}" creada con ${boletas.length} boleta(s) y ganancia ${ganancia}`,
    );
  }

  /**
   * Siembra préstamos demo con abonos. El periodo anterior queda con dos
   * préstamos ya pagados; el activo con cartera, intereses y un préstamo saldado.
   */
  async function sembrarPrestamos(periodoId: string, esAnterior: boolean) {
    const NOTA_DEMO = "Préstamo demo de la semilla";

    type PagoDemo = { fecha: string; interes: number; capital: number; nota: string | null };

    type PrestamoDemo = {
      numeroPolla: string;
      monto: number;
      fechaDesembolso: string;
      pagos: PagoDemo[];
    };

    const demo: PrestamoDemo[] = esAnterior
      ? [
          {
            numeroPolla: "41",
            monto: 1_000_000,
            fechaDesembolso: "2026-01-10",
            pagos: [
              { fecha: "2026-03-10", interes: 50_000, capital: 500_000, nota: "Primer abono" },
              { fecha: "2026-08-10", interes: 25_000, capital: 500_000, nota: "Saldo final" },
            ],
          },
          {
            numeroPolla: "47",
            monto: 600_000,
            fechaDesembolso: "2026-02-15",
            pagos: [{ fecha: "2026-06-15", interes: 30_000, capital: 600_000, nota: "Pago total" }],
          },
        ]
      : [
          {
            numeroPolla: "03",
            monto: 800_000,
            fechaDesembolso: "2026-12-05",
            pagos: [
              { fecha: "2026-12-15", interes: 40_000, capital: 0, nota: "Interés de diciembre" },
            ],
          },
          {
            numeroPolla: "07",
            monto: 1_200_000,
            fechaDesembolso: "2026-12-01",
            pagos: [
              {
                fecha: "2026-12-10",
                interes: 60_000,
                capital: 200_000,
                nota: "Interés y abono a capital",
              },
            ],
          },
          {
            numeroPolla: "11",
            monto: 500_000,
            fechaDesembolso: "2026-12-08",
            pagos: [],
          },
          {
            numeroPolla: "16",
            monto: 300_000,
            fechaDesembolso: "2026-12-02",
            pagos: [
              { fecha: "2026-12-12", interes: 15_000, capital: 300_000, nota: "Préstamo saldado" },
            ],
          },
        ];

    const asignaciones = await db
      .select({
        socioId: schema.periodoSocios.socioId,
        numeroPolla: schema.periodoSocios.numeroPolla,
      })
      .from(schema.periodoSocios)
      .where(
        and(eq(schema.periodoSocios.periodoId, periodoId), isNull(schema.periodoSocios.deletedAt)),
      );

    const socioPorNumero = new Map(
      asignaciones.map((asignacion) => [asignacion.numeroPolla, asignacion.socioId]),
    );

    let creados = 0;
    let pagosCreados = 0;

    for (const item of demo) {
      const socioId = socioPorNumero.get(item.numeroPolla);
      if (!socioId) continue;

      const [existente] = await db
        .select({ id: schema.prestamos.id })
        .from(schema.prestamos)
        .where(
          and(
            eq(schema.prestamos.periodoId, periodoId),
            eq(schema.prestamos.socioId, socioId),
            eq(schema.prestamos.nota, NOTA_DEMO),
            isNull(schema.prestamos.deletedAt),
          ),
        )
        .limit(1);

      if (existente) continue;

      const capitalPagado = item.pagos.reduce((total, pago) => total + pago.capital, 0);

      await db.transaction(async (tx) => {
        const [creado] = await tx
          .insert(schema.prestamos)
          .values({
            periodoId,
            socioId,
            monto: item.monto,
            tasaMensual: 5,
            fechaDesembolso: item.fechaDesembolso,
            saldoCapital: Math.max(0, item.monto - capitalPagado),
            nota: NOTA_DEMO,
          })
          .returning({ id: schema.prestamos.id });

        if (item.pagos.length > 0) {
          await tx.insert(schema.prestamoPagos).values(
            item.pagos.map((pago) => ({
              prestamoId: creado.id,
              fecha: pago.fecha,
              interes: pago.interes,
              capital: pago.capital,
              nota: pago.nota,
            })),
          );
        }
      });

      creados += 1;
      pagosCreados += item.pagos.length;
    }

    console.log(
      `  · préstamos ${esAnterior ? "del periodo anterior" : "del periodo activo"}: ${creados} préstamo(s), ${pagosCreados} abono(s) nuevos`,
    );
  }

  /**
   * Siembra bolsillos y movimientos espejo de los registros de negocio para que
   * la conciliación quede en cero. La base inicial cubre los egresos y deja un
   * colchón demo. Es idempotente: si el periodo ya tiene bolsillos, no hace nada.
   */
  async function sembrarBanco(periodoId: string, esAnterior: boolean) {
    const [existente] = await db
      .select({ id: schema.bolsillos.id })
      .from(schema.bolsillos)
      .where(and(eq(schema.bolsillos.periodoId, periodoId), isNull(schema.bolsillos.deletedAt)))
      .limit(1);

    if (existente) {
      console.log(
        `  · banco ${esAnterior ? "del periodo anterior" : "del periodo activo"} ya existe`,
      );
      return;
    }

    const pagosPeriodo = await db
      .select({ monto: schema.pagos.monto, concepto: schema.pagos.concepto })
      .from(schema.pagos)
      .where(and(eq(schema.pagos.periodoId, periodoId), isNull(schema.pagos.deletedAt)));

    let ahorros = 0;
    let polla = 0;

    for (const pago of pagosPeriodo) {
      if (pago.concepto === "ahorro") ahorros += pago.monto;
      if (pago.concepto === "polla") polla += pago.monto;
    }

    const morasPagadas = await db
      .select({ montoFinal: schema.moras.montoFinal })
      .from(schema.moras)
      .innerJoin(schema.cuotas, eq(schema.moras.cuotaId, schema.cuotas.id))
      .where(
        and(
          eq(schema.cuotas.periodoId, periodoId),
          eq(schema.moras.pagada, true),
          isNull(schema.moras.deletedAt),
          isNull(schema.cuotas.deletedAt),
        ),
      );

    const mora = morasPagadas.reduce((total, fila) => total + fila.montoFinal, 0);

    const rifasPeriodo = await db
      .select({
        id: schema.rifas.id,
        valorBoleta: schema.rifas.valorBoleta,
        premio: schema.rifas.premio,
      })
      .from(schema.rifas)
      .where(and(eq(schema.rifas.periodoId, periodoId), isNull(schema.rifas.deletedAt)));

    const idsRifas = rifasPeriodo.map((rifa) => rifa.id);

    const boletasPagadas =
      idsRifas.length > 0
        ? await db
            .select({ rifaId: schema.rifaBoletas.rifaId })
            .from(schema.rifaBoletas)
            .where(
              and(
                inArray(schema.rifaBoletas.rifaId, idsRifas),
                eq(schema.rifaBoletas.pagada, true),
                isNull(schema.rifaBoletas.deletedAt),
              ),
            )
        : [];

    const valorPorRifa = new Map(rifasPeriodo.map((rifa) => [rifa.id, rifa.valorBoleta]));
    const rifasPagadas = boletasPagadas.reduce(
      (total, boleta) => total + (valorPorRifa.get(boleta.rifaId) ?? 0),
      0,
    );
    const premiosRifas = rifasPeriodo.reduce((total, rifa) => total + rifa.premio, 0);

    const sorteos = await db
      .select({ premio: schema.pollaSorteos.premio })
      .from(schema.pollaSorteos)
      .where(
        and(eq(schema.pollaSorteos.periodoId, periodoId), isNull(schema.pollaSorteos.deletedAt)),
      );

    const premiosPolla = sorteos.reduce((total, sorteo) => total + sorteo.premio, 0);

    const prestamosPeriodo = await db
      .select({ id: schema.prestamos.id, monto: schema.prestamos.monto })
      .from(schema.prestamos)
      .where(and(eq(schema.prestamos.periodoId, periodoId), isNull(schema.prestamos.deletedAt)));

    const idsPrestamos = prestamosPeriodo.map((prestamo) => prestamo.id);

    const pagosPrestamo =
      idsPrestamos.length > 0
        ? await db
            .select({
              interes: schema.prestamoPagos.interes,
              capital: schema.prestamoPagos.capital,
            })
            .from(schema.prestamoPagos)
            .where(
              and(
                inArray(schema.prestamoPagos.prestamoId, idsPrestamos),
                isNull(schema.prestamoPagos.deletedAt),
              ),
            )
        : [];

    const intereses = pagosPrestamo.reduce((total, pago) => total + pago.interes, 0);
    const capitalRecuperado = pagosPrestamo.reduce((total, pago) => total + pago.capital, 0);
    const capitalPrestado = prestamosPeriodo.reduce((total, prestamo) => total + prestamo.monto, 0);

    const ingresosNegocio = ahorros + polla + rifasPagadas + mora + intereses + capitalRecuperado;
    const egresosNegocio = premiosPolla + premiosRifas + capitalPrestado;
    const baseInicial = Math.max(0, egresosNegocio - ingresosNegocio) + 1_000_000;
    const gastoDemo = esAnterior ? 180_000 : 120_000;
    const fechaCorte = esAnterior ? "2026-11-30" : "2026-12-15";

    await db.transaction(async (tx) => {
      const [efectivo] = await tx
        .insert(schema.bolsillos)
        .values({
          periodoId,
          nombre: "Efectivo",
          tipo: "efectivo",
          saldo: 0,
          nota: "Dinero en mano (demo)",
        })
        .returning({ id: schema.bolsillos.id });

      const [banco] = await tx
        .insert(schema.bolsillos)
        .values({
          periodoId,
          nombre: "Cuenta Bancolombia",
          tipo: "banco",
          saldo: 0,
          nota: "Cuenta de ahorros (demo)",
        })
        .returning({ id: schema.bolsillos.id });

      const filas: (typeof schema.movimientos.$inferInsert)[] = [];
      let saldoEfectivo = 0;

      function ingreso(monto: number, concepto: string, referencia: string, motivo: string) {
        if (monto <= 0) return;
        filas.push({
          periodoId,
          bolsilloId: efectivo.id,
          tipo: "ingreso",
          monto,
          concepto,
          referencia,
          motivo,
          fecha: fechaCorte,
        });
        saldoEfectivo += monto;
      }

      function egreso(monto: number, concepto: string, referencia: string, motivo: string) {
        if (monto <= 0) return;
        filas.push({
          periodoId,
          bolsilloId: efectivo.id,
          tipo: "egreso",
          monto,
          concepto,
          referencia,
          motivo,
          fecha: fechaCorte,
        });
        saldoEfectivo -= monto;
      }

      ingreso(baseInicial, "otro", "Base inicial", "Dinero con el que arranca la natillera (demo)");
      ingreso(ahorros, "ahorro", "Ahorros del periodo", "Movimiento espejo de los ahorros (demo)");
      ingreso(polla, "polla", "Polla del periodo", "Movimiento espejo de la polla (demo)");
      ingreso(rifasPagadas, "rifa", "Boletas pagadas", "Movimiento espejo de las rifas (demo)");
      ingreso(mora, "mora", "Mora pagada", "Movimiento espejo de la mora (demo)");
      ingreso(intereses, "prestamo", "Intereses", "Intereses cobrados de préstamos (demo)");
      ingreso(
        capitalRecuperado,
        "prestamo",
        "Capital recuperado",
        "Abonos a capital de préstamos (demo)",
      );

      egreso(premiosPolla, "premio", "Premios de polla", "Premios pagados de la polla (demo)");
      egreso(premiosRifas, "premio", "Premios de rifas", "Premios pagados de las rifas (demo)");
      egreso(capitalPrestado, "prestamo", "Préstamos desembolsados", "Capital prestado (demo)");
      egreso(gastoDemo, "gasto", "Gastos de reunión", "Papelería y logística (demo)");

      const transferencia = Math.round((saldoEfectivo * 0.6) / 1000) * 1000;

      if (transferencia > 0) {
        filas.push({
          periodoId,
          bolsilloId: efectivo.id,
          tipo: "transferencia",
          monto: transferencia,
          bolsilloDestinoId: banco.id,
          concepto: "otro",
          referencia: "Traslado a la cuenta",
          motivo: "Parte del dinero se guarda en el banco (demo)",
          fecha: fechaCorte,
        });
        saldoEfectivo -= transferencia;
      }

      await tx.insert(schema.movimientos).values(filas);

      await tx
        .update(schema.bolsillos)
        .set({ saldo: saldoEfectivo, updatedAt: new Date() })
        .where(eq(schema.bolsillos.id, efectivo.id));

      await tx
        .update(schema.bolsillos)
        .set({ saldo: transferencia, updatedAt: new Date() })
        .where(eq(schema.bolsillos.id, banco.id));
    });

    console.log(
      `  · banco ${esAnterior ? "del periodo anterior" : "del periodo activo"}: 2 bolsillo(s), movimientos espejo y base inicial ${baseInicial}`,
    );
  }

  async function crearUsuario(credenciales: Credenciales) {
    const [existente] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.username, credenciales.username))
      .limit(1);

    if (existente) {
      console.log(`  · usuario ${credenciales.username} ya existe (${existente.role})`);
      return existente;
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(credenciales.password);

    await db.insert(schema.user).values({
      id: userId,
      name: credenciales.name,
      email: credenciales.email,
      emailVerified: true,
      username: credenciales.username,
      displayUsername: credenciales.name,
      role: credenciales.role,
      socioId: credenciales.socioId,
      mustChangePassword: false,
    });

    await db.insert(schema.account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });

    console.log(`  · usuario ${credenciales.username} creado (${credenciales.role})`);
    return { id: userId };
  }

  const periodoAnterior = await asegurarPeriodo(2025, "cerrado");
  const periodoActual = await asegurarPeriodo(2026, "activo");

  await asegurarSociosYAsignaciones(periodoAnterior.id);
  await asegurarSociosYAsignaciones(periodoActual.id);

  await sembrarAhorros(periodoAnterior.id, 2025, true);
  await sembrarAhorros(periodoActual.id, 2026, false);

  await sembrarPolla(periodoAnterior.id, 2025, true);
  await sembrarPolla(periodoActual.id, 2026, false);

  await sembrarRifas(periodoAnterior.id, true);
  await sembrarRifas(periodoActual.id, false);

  await sembrarPrestamos(periodoAnterior.id, true);
  await sembrarPrestamos(periodoActual.id, false);

  await sembrarBanco(periodoAnterior.id, true);
  await sembrarBanco(periodoActual.id, false);

  const [primerSocio] = await db
    .select({
      socioId: schema.periodoSocios.socioId,
      nombre: schema.socios.nombre,
    })
    .from(schema.periodoSocios)
    .innerJoin(schema.socios, eq(schema.periodoSocios.socioId, schema.socios.id))
    .where(eq(schema.periodoSocios.periodoId, periodoActual.id))
    .orderBy(schema.periodoSocios.numeroPolla)
    .limit(1);

  console.log("\n👤 Usuarios demo:");
  await crearUsuario({
    username: process.env.SEED_ADMIN_USERNAME ?? "admin",
    password: process.env.SEED_ADMIN_PASSWORD ?? "Admin123!",
    email: "admin@natillera.local",
    name: "Administrador",
    role: "admin",
  });

  await crearUsuario({
    username: process.env.SEED_SOCIO_USERNAME ?? "socio",
    password: process.env.SEED_SOCIO_PASSWORD ?? "Socio123!",
    email: "socio@natillera.local",
    name: primerSocio?.nombre ?? "Socio Demo",
    role: "socio",
    socioId: primerSocio?.socioId,
  });

  console.log("\n✅ Semilla completada.");
  console.log(
    `   Admin: ${process.env.SEED_ADMIN_USERNAME ?? "admin"} / ${process.env.SEED_ADMIN_PASSWORD ?? "Admin123!"}`,
  );
  console.log(
    `   Socio: ${process.env.SEED_SOCIO_USERNAME ?? "socio"} / ${process.env.SEED_SOCIO_PASSWORD ?? "Socio123!"}`,
  );
  console.log(`   Periodo activo: ${periodoActual.nombre}\n`);

  process.exit(0);
}

main().catch((error) => {
  console.error("❌ Error en la semilla:", error);
  process.exit(1);
});
