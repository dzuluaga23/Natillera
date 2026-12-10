"use server";

import { hashPassword } from "better-auth/crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { account, auditoria, session, socios, user } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import {
  type NuevaPasswordInput,
  type NuevoAccesoSocioInput,
  type NuevoAdminInput,
  nuevaPasswordSchema,
  nuevoAccesoSocioSchema,
  nuevoAdminSchema,
} from "@/modules/usuarios/schema";

export type ResultadoUsuario = { ok: true; username?: string } | { ok: false; error: string };

const MAX_ADMINS = 3;

function correoPorDefecto(username: string) {
  return `${username}@natillera.local`;
}

function primerError(issues: { message: string }[] | undefined, respaldo: string) {
  return issues?.[0]?.message ?? respaldo;
}

async function contarAdmins() {
  const [fila] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.role, "admin"), isNull(user.deletedAt)));

  return Number(fila?.total ?? 0);
}

async function usuarioOcupado(username: string) {
  const [fila] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, username))
    .limit(1);

  return Boolean(fila);
}

async function correoOcupado(email: string) {
  const [fila] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);

  return Boolean(fila);
}

export async function crearAdministrador(datos: NuevoAdminInput): Promise<ResultadoUsuario> {
  const sessionActual = await requireAdmin();
  const parsed = nuevoAdminSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const admins = await contarAdmins();

  if (admins >= MAX_ADMINS) {
    return {
      ok: false,
      error: `Ya hay ${MAX_ADMINS} administradores. Quita uno antes de crear otro.`,
    };
  }

  const { nombre, username, password } = parsed.data;
  const email = parsed.data.email || correoPorDefecto(username);

  if (await usuarioOcupado(username)) {
    return { ok: false, error: "Ese usuario ya existe. Elige otro." };
  }

  if (await correoOcupado(email)) {
    return { ok: false, error: "Ese correo ya está registrado. Escribe otro." };
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: nombre,
      email,
      emailVerified: true,
      username,
      displayUsername: nombre,
      role: "admin",
      mustChangePassword: true,
    });

    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });

    await tx.insert(auditoria).values({
      usuarioId: sessionActual.user.id,
      accion: "crear",
      tabla: "user",
      registroId: userId,
      despues: { nombre, username, email, role: "admin", mustChangePassword: true },
    });
  });

  revalidatePath("/admin/administradores");
  revalidatePath("/admin");
  return { ok: true, username };
}

export async function crearAccesoSocio(datos: NuevoAccesoSocioInput): Promise<ResultadoUsuario> {
  const sessionActual = await requireAdmin();
  const parsed = nuevoAccesoSocioSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  const { socioId, username, password } = parsed.data;

  const [socio] = await db
    .select({ id: socios.id, nombre: socios.nombre })
    .from(socios)
    .where(and(eq(socios.id, socioId), isNull(socios.deletedAt)))
    .limit(1);

  if (!socio) {
    return { ok: false, error: "El socio no existe o fue eliminado." };
  }

  const [accesoActual] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.socioId, socioId), isNull(user.deletedAt)))
    .limit(1);

  if (accesoActual) {
    return { ok: false, error: "Ese socio ya tiene un acceso activo." };
  }

  if (await usuarioOcupado(username)) {
    return { ok: false, error: "Ese usuario ya existe. Elige otro." };
  }

  const email = correoPorDefecto(username);

  if (await correoOcupado(email)) {
    return { ok: false, error: "Ese correo ya está registrado. Usa otro usuario." };
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: socio.nombre,
      email,
      emailVerified: true,
      username,
      displayUsername: socio.nombre,
      role: "socio",
      socioId,
      mustChangePassword: true,
    });

    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });

    await tx.insert(auditoria).values({
      usuarioId: sessionActual.user.id,
      accion: "crear",
      tabla: "user",
      registroId: userId,
      despues: { socioId, nombre: socio.nombre, username, role: "socio" },
    });
  });

  revalidatePath("/admin/administradores");
  return { ok: true, username };
}

export async function restablecerPassword(
  usuarioId: string,
  datos: NuevaPasswordInput,
): Promise<ResultadoUsuario> {
  const sessionActual = await requireAdmin();
  const parsed = nuevaPasswordSchema.safeParse(datos);

  if (!parsed.success) {
    return { ok: false, error: primerError(parsed.error.issues, "Datos inválidos.") };
  }

  if (usuarioId === sessionActual.user.id) {
    return {
      ok: false,
      error: "Para tu propia cuenta usa la opción de cambiar contraseña desde tu sesión.",
    };
  }

  const [usuario] = await db
    .select({ id: user.id, username: user.username, role: user.role })
    .from(user)
    .where(and(eq(user.id, usuarioId), isNull(user.deletedAt)))
    .limit(1);

  if (!usuario) {
    return { ok: false, error: "La cuenta no existe o fue desactivada." };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  const actualizada = await db.transaction(async (tx) => {
    const filas = await tx
      .update(account)
      .set({ password: passwordHash, updatedAt: new Date() })
      .where(and(eq(account.userId, usuarioId), eq(account.providerId, "credential")))
      .returning({ id: account.id });

    if (filas.length === 0) return false;

    await tx
      .update(user)
      .set({ mustChangePassword: true, updatedAt: new Date() })
      .where(eq(user.id, usuarioId));

    // Las sesiones abiertas dejan de ser válidas al cambiar la contraseña.
    await tx.delete(session).where(eq(session.userId, usuarioId));

    await tx.insert(auditoria).values({
      usuarioId: sessionActual.user.id,
      accion: "actualizar",
      tabla: "user",
      registroId: usuarioId,
      antes: { mustChangePassword: false },
      despues: { username: usuario.username, mustChangePassword: true, motivo: "reset admin" },
    });

    return true;
  });

  if (!actualizada) {
    return { ok: false, error: "La cuenta no tiene una contraseña registrada." };
  }

  revalidatePath("/admin/administradores");
  return { ok: true };
}

export async function eliminarAdministrador(usuarioId: string): Promise<ResultadoUsuario> {
  const sessionActual = await requireAdmin();

  if (usuarioId === sessionActual.user.id) {
    return { ok: false, error: "No puedes quitarte a ti mismo; pídeselo a otro administrador." };
  }

  const [usuario] = await db
    .select({ id: user.id, username: user.username, role: user.role })
    .from(user)
    .where(and(eq(user.id, usuarioId), isNull(user.deletedAt)))
    .limit(1);

  if (usuario?.role !== "admin") {
    return { ok: false, error: "Ese administrador no existe o ya fue quitado." };
  }

  const admins = await contarAdmins();

  if (admins <= 1) {
    return { ok: false, error: "Debe quedar al menos un administrador activo." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({
        deletedAt: new Date(),
        deletedBy: sessionActual.user.id,
        updatedAt: new Date(),
      })
      .where(eq(user.id, usuarioId));

    await tx.delete(session).where(eq(session.userId, usuarioId));

    await tx.insert(auditoria).values({
      usuarioId: sessionActual.user.id,
      accion: "eliminar",
      tabla: "user",
      registroId: usuarioId,
      antes: { username: usuario.username, role: "admin" },
    });
  });

  revalidatePath("/admin/administradores");
  revalidatePath("/admin");
  return { ok: true };
}

export async function desactivarAcceso(usuarioId: string): Promise<ResultadoUsuario> {
  const sessionActual = await requireAdmin();

  if (usuarioId === sessionActual.user.id) {
    return { ok: false, error: "No puedes desactivar tu propia cuenta." };
  }

  const [usuario] = await db
    .select({ id: user.id, username: user.username, role: user.role })
    .from(user)
    .where(and(eq(user.id, usuarioId), isNull(user.deletedAt)))
    .limit(1);

  if (usuario?.role !== "socio") {
    return { ok: false, error: "Ese acceso de socio no existe o ya fue desactivado." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({
        deletedAt: new Date(),
        deletedBy: sessionActual.user.id,
        updatedAt: new Date(),
      })
      .where(eq(user.id, usuarioId));

    await tx.delete(session).where(eq(session.userId, usuarioId));

    await tx.insert(auditoria).values({
      usuarioId: sessionActual.user.id,
      accion: "eliminar",
      tabla: "user",
      registroId: usuarioId,
      antes: { username: usuario.username, role: "socio" },
    });
  });

  revalidatePath("/admin/administradores");
  return { ok: true };
}
