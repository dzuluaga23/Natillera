import { config } from "dotenv";

config({ path: ".env.local" });

import { hashPassword } from "better-auth/crypto";
import { and, eq, isNull } from "drizzle-orm";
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
