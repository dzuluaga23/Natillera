import { hashPassword } from "better-auth/crypto";
import { config } from "dotenv";
import { Client } from "pg";

config({ path: ".env.local" });

const CLAVE_TEMPORAL = "Temp1234!";

function crearCliente() {
  const url = process.env.DATABASE_URL ?? process.env.DIRECT_URL;

  if (!url) {
    throw new Error("Falta DATABASE_URL o DIRECT_URL para las pruebas E2E.");
  }

  return new Client({
    connectionString: url,
    connectionTimeoutMillis: 10_000,
  });
}

/** Crea una cuenta admin temporal para probar el cambio obligatorio de clave. */
export async function crearAdminTemporal(username: string) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    const id = crypto.randomUUID();
    const password = await hashPassword(CLAVE_TEMPORAL);

    await cliente.query(
      `insert into "user"
         (id, name, email, email_verified, username, display_username, role, must_change_password)
       values ($1, $2, $3, true, $4, $5, 'admin', true)`,
      [id, "Admin Temporal E2E", `${username}@test.local`, username, "Admin Temporal E2E"],
    );

    await cliente.query(
      `insert into "account" (id, account_id, provider_id, user_id, password)
       values ($1, $2, 'credential', $3, $4)`,
      [crypto.randomUUID(), id, id, password],
    );
  } finally {
    await cliente.end();
  }
}

/** Borra la cuenta temporal (cascade elimina sesiones y cuentas). */
export async function eliminarAdminTemporal(username: string) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    await cliente.query(`delete from "user" where username = $1`, [username]);
  } finally {
    await cliente.end();
  }
}

export const CLAVE_TEMPORAL_E2E = CLAVE_TEMPORAL;

/** Devuelve el id del periodo demo con el estado indicado. */
export async function idPeriodoE2E(estado: "activo" | "cerrado"): Promise<string> {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    const { rows } = await cliente.query<{ id: string }>(
      `select id from periodos
       where estado = $1 and deleted_at is null
       order by fecha_inicio desc
       limit 1`,
      [estado],
    );

    if (!rows[0]) {
      throw new Error(`No hay un periodo ${estado} para las pruebas E2E.`);
    }

    return rows[0].id;
  } finally {
    await cliente.end();
  }
}

/** Devuelve el id de un socio activo por nombre exacto. */
export async function idSocioPorNombre(nombre: string): Promise<string> {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    const { rows } = await cliente.query<{ id: string }>(
      `select id from socios
       where nombre = $1 and deleted_at is null
       limit 1`,
      [nombre],
    );

    if (!rows[0]) {
      throw new Error(`No existe el socio activo "${nombre}" para las pruebas E2E.`);
    }

    return rows[0].id;
  } finally {
    await cliente.end();
  }
}

/** Borra un socio de prueba (asignaciones y registro) creado por el E2E. */
export async function limpiarSocioE2E(nombre: string) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    await cliente.query(
      `delete from periodo_socios
       where socio_id in (select id from socios where nombre = $1)`,
      [nombre],
    );
    await cliente.query(`delete from socios where nombre = $1`, [nombre]);
  } finally {
    await cliente.end();
  }
}

const PERIODO_ACTIVO = `(
  select id from periodos
  where estado = 'activo' and deleted_at is null
  order by fecha_inicio desc
  limit 1
)`;

/** Borra un sorteo de prueba del periodo activo (dato creado por el E2E). */
export async function limpiarSorteoE2E(mes: number) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    await cliente.query(
      `delete from polla_sorteos where periodo_id = ${PERIODO_ACTIVO} and mes = $1`,
      [mes],
    );
  } finally {
    await cliente.end();
  }
}

/** Borra una rifa de prueba y sus boletas (datos creados por el E2E). */
export async function limpiarRifaE2E(nombre: string) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    await cliente.query(
      `delete from rifa_boletas
       where rifa_id in (select id from rifas where nombre = $1)`,
      [nombre],
    );
    await cliente.query(`delete from rifas where nombre = $1`, [nombre]);
  } finally {
    await cliente.end();
  }
}

/** Borra un préstamo de prueba con sus abonos (datos creados por el E2E). */
export async function limpiarPrestamoE2E(nota: string) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    await cliente.query(
      `delete from prestamo_pagos
       where prestamo_id in (select id from prestamos where nota = $1)`,
      [nota],
    );
    await cliente.query(`delete from prestamos where nota = $1`, [nota]);
  } finally {
    await cliente.end();
  }
}

/**
 * Borra un movimiento de prueba y revierte su efecto en los saldos.
 * Si el movimiento ya fue eliminado desde la UI, solo lo borra.
 */
export async function limpiarMovimientoE2E(referencia: string) {
  const cliente = crearCliente();
  await cliente.connect();

  try {
    await cliente.query("begin");

    const { rows } = await cliente.query<{
      id: string;
      bolsillo_id: string;
      tipo: string;
      monto: string;
      bolsillo_destino_id: string | null;
      deleted_at: string | null;
    }>(
      `select id, bolsillo_id, tipo, monto, bolsillo_destino_id, deleted_at
       from movimientos where referencia = $1`,
      [referencia],
    );

    for (const fila of rows) {
      const monto = Number(fila.monto);

      if (!fila.deleted_at) {
        if (fila.tipo === "ingreso") {
          await cliente.query(`update bolsillos set saldo = saldo - $1 where id = $2`, [
            monto,
            fila.bolsillo_id,
          ]);
        }

        if (fila.tipo === "egreso") {
          await cliente.query(`update bolsillos set saldo = saldo + $1 where id = $2`, [
            monto,
            fila.bolsillo_id,
          ]);
        }

        if (fila.tipo === "transferencia" && fila.bolsillo_destino_id) {
          await cliente.query(`update bolsillos set saldo = saldo + $1 where id = $2`, [
            monto,
            fila.bolsillo_id,
          ]);
          await cliente.query(`update bolsillos set saldo = saldo - $1 where id = $2`, [
            monto,
            fila.bolsillo_destino_id,
          ]);
        }
      }

      await cliente.query(`delete from movimientos where id = $1`, [fila.id]);
    }

    await cliente.query("commit");
  } catch (error) {
    await cliente.query("rollback");
    throw error;
  } finally {
    await cliente.end();
  }
}
