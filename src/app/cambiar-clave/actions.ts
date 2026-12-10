"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditoria, user } from "@/db/schema";
import { requireSessionBase } from "@/lib/session";

export type ResultadoClave = { ok: true } | { ok: false; error: string };

/** Marca la contraseña temporal como reemplazada después del cambio en Better Auth. */
export async function marcarClaveCambiada(): Promise<ResultadoClave> {
  const session = await requireSessionBase();

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ mustChangePassword: false, updatedAt: new Date() })
      .where(eq(user.id, session.user.id));

    await tx.insert(auditoria).values({
      usuarioId: session.user.id,
      accion: "actualizar",
      tabla: "user",
      registroId: session.user.id,
      antes: { mustChangePassword: true },
      despues: { mustChangePassword: false },
    });
  });

  revalidatePath("/admin");
  revalidatePath("/mi");
  return { ok: true };
}
